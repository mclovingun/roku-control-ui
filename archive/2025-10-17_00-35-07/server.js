// Add to the same server you already have
// (only the /api/apps and new /api/icon/:id routes changed/added)

import express from "express";
import cors from "cors";
import { XMLParser } from "fast-xml-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// New route to serve the System Info page
app.get("/info", (_req, res) => {
  res.sendFile(path.join(__dirname, "info.html"));
});

// 🔧 Roku TV IP + base
const ROKU_IP = "192.168.4.80";
const BASE = `http://${ROKU_IP}:8060`;
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });


// --- In-app controls ----------------------------------------------------

// Validate against common Roku keys (extend as you like)
const ALLOWED_KEYS = new Set([
  "Home", "Back", "Info", "Up", "Down", "Left", "Right", "Select",
  "Play", "Pause", "PlayPause", "Rev", "Fwd", "InstantReplay",
  "ChannelUp", "ChannelDown",
  "VolumeUp", "VolumeDown", "VolumeMute", // you already have volume, fine to duplicate
]);

// Generic keypress: { key: "Up" | "Select" | ... }
app.post("/api/keypress", async (req, res) => {
  try {
    const key = String(req.body?.key || "");
    if (!ALLOWED_KEYS.has(key)) return res.status(400).json({ error: `Invalid key: ${key}` });
    await rpost(`/keypress/${encodeURIComponent(key)}`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

// Active app info (XML -> JSON)
app.get("/api/active-app", async (_req, res) => {
  try {
    const xml = await rget("/query/active-app");
    res.json(parser.parse(xml)); // e.g. { 'active-app': { app: { id, ... } } }
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

// Text entry: sends characters to the focused text field in an app
// { text: "search terms" }
app.post("/api/text", async (req, res) => {
  try {
    const text = String(req.body?.text ?? "");
    for (const ch of text) {
      // ECP: /keypress/Lit_<char>
      const enc = encodeURIComponent(ch);
      await rpost(`/keypress/Lit_${enc}`);
      // tiny delay helps with some TVs
      await new Promise(r => setTimeout(r, 10));
    }
    res.json({ ok: true, sent: text.length });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});









async function rget(p) { const r = await fetch(`${BASE}${p}`); if (!r.ok) throw new Error(`${r.status}`); return r.text(); }
async function rpost(p) { const r = await fetch(`${BASE}${p}`, { method: "POST" }); if (!r.ok) throw new Error(`${r.status}`); return r.text(); }

// Device info unchanged
app.get("/api/device-info", async (_req, res) => {
  try { const xml = await rget("/query/device-info"); res.json(parser.parse(xml)); }
  catch (e) { res.status(500).json({ error: String(e) }); }
});

// ✅ Improved: normalize apps to a simple array and add icon URL
app.get("/api/apps", async (_req, res) => {
  try {
    const xml = await rget("/query/apps");
    const json = parser.parse(xml);
    const raw = json?.apps?.app;
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const apps = list.map(a => ({
      id: String(a.id),
      name: a["#text"] || a.text || a.name || "(unnamed)",
      type: a.type || "appl",
      version: a.version || "",
      // frontend can use this directly
      icon: `/api/icon/${a.id}`,
    }));
    res.json({ apps });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});


// ✅ Works on Node 18+
// Put this near your other routes
app.get("/api/icon/:id", async (req, res) => {
  try {
    const id = encodeURIComponent(req.params.id);
    const upstream = await fetch(`${BASE}/query/icon/${id}`);
    if (!upstream.ok) {
      return res.status(upstream.status).end();
    }

    const ct = upstream.headers.get("content-type") || "image/png";
    const ab = await upstream.arrayBuffer();            // <-- buffer the image
    const buf = Buffer.from(ab);

    res.setHeader("Content-Type", ct);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(buf);
  } catch (e) {
    console.error("icon proxy error:", e);
    res.status(500).json({ error: String(e) });
  }
});




// // ✅ New: proxy icon to avoid CORS (Roku serves PNGs here)
// app.get("/api/icon/:id", async (req, res) => {
//   try {
//     const id = encodeURIComponent(req.params.id);
//     const upstream = await fetch(`${BASE}/query/icon/${id}`);
//     if (!upstream.ok) return res.status(upstream.status).end();
//     res.setHeader("Content-Type", upstream.headers.get("content-type") || "image/png");
//     res.setHeader("Cache-Control", "public, max-age=3600");
//     upstream.body.pipe(res);
//   } catch (e) {
//     res.status(500).json({ error: String(e) });
//   }
// });

// Power / Input / Launch unchanged
app.post("/api/power", async (req, res) => {
  try { await rpost(`/keypress/${req.body.on ? "PowerOn" : "PowerOff"}`); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: String(e) }); }
});
app.post("/api/input", async (req, res) => {
  try {
    if (!req.body.key) return res.status(400).json({ error: "key required" });
    await rpost(`/keypress/${req.body.key}`); res.json({ ok: true });
  }
  catch (e) { res.status(500).json({ error: String(e) }); }
});
app.post("/api/launch", async (req, res) => {
  try {
    if (!req.body.appId) return res.status(400).json({ error: "appId required" });
    await rpost(`/launch/${req.body.appId}`); res.json({ ok: true });
  }
  catch (e) { res.status(500).json({ error: String(e) }); }
});

// Home (go to Roku home screen)
app.post("/api/home", async (_req, res) => {
  try {
    await rpost("/keypress/Home");
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// Volume controls: { action: "VolumeUp" | "VolumeDown" | "VolumeMute" }
app.post("/api/volume", async (req, res) => {
  try {
    const action = req.body?.action || "VolumeUp";
    if (!["VolumeUp", "VolumeDown", "VolumeMute"].includes(action)) {
      return res.status(400).json({ error: "Invalid action" });
    }
    await rpost(`/keypress/${action}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// Serve UI
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));

const PORT = process.env.PORT || 3302;
app.listen(PORT, () => console.log(`Roku controller http://localhost:${PORT} → ${ROKU_IP}`));

