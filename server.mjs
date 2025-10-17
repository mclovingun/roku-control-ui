
import express from "express";
import cors from "cors";
import { XMLParser } from "fast-xml-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3302;

// 🔧 Roku TV IP
const ROKU_IP = process.env.ROKU_IP || "192.168.4.80";
const BASE = `http://${ROKU_IP}:8060`;

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---- Helpers ------------------------------------------------------------
async function rget(p) { const r = await fetch(`${BASE}${p}`); if (!r.ok) throw new Error(`${r.status}`); return r.text(); }
async function rpost(p) { const r = await fetch(`${BASE}${p}`, { method: "POST" }); if (!r.ok) throw new Error(`${r.status}`); return r.text(); }

// ---- API: device info, apps, icons -------------------------------------
app.get("/api/device-info", async (_req, res) => {
  try { const xml = await rget("/query/device-info"); res.json(parser.parse(xml)); }
  catch (e) { res.status(500).json({ error: String(e) }); }
});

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
      icon: `/api/icon/${a.id}`,
    }));
    res.json({ apps });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

// Proxy Roku icon → PNG
app.get("/api/icon/:id", async (req, res) => {
  try {
    const id = encodeURIComponent(req.params.id);
    const upstream = await fetch(`${BASE}/query/icon/${id}`);
    if (!upstream.ok) return res.status(upstream.status).end();
    const ab = await upstream.arrayBuffer();
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "image/png");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(Buffer.from(ab));
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

// ---- API: controls ------------------------------------------------------
app.post("/api/power", async (req, res) => {
  try { await rpost(`/keypress/${req.body.on ? "PowerOn" : "PowerOff"}`); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: String(e) }); }
});

app.post("/api/input", async (req, res) => {
  try {
    const key = req.body?.key;
    if (!key) return res.status(400).json({ error: "key required" });
    await rpost(`/keypress/${key}`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.post("/api/launch", async (req, res) => {
  try {
    const appId = req.body?.appId;
    if (!appId) return res.status(400).json({ error: "appId required" });
    await rpost(`/launch/${appId}`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.post("/api/home", async (_req, res) => {
  try { await rpost("/keypress/Home"); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: String(e) }); }
});

app.post("/api/volume", async (req, res) => {
  try {
    const action = req.body?.action || "VolumeUp";
    if (!["VolumeUp", "VolumeDown", "VolumeMute"].includes(action)) return res.status(400).json({ error: "Invalid action" });
    await rpost(`/keypress/${action}`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

const ALLOWED_KEYS = new Set(["Home", "Back", "Info", "Up", "Down", "Left", "Right", "Select", "Play", "Pause", "PlayPause", "Rev", "Fwd", "InstantReplay", "ChannelUp", "ChannelDown", "VolumeUp", "VolumeDown", "VolumeMute"]);
app.post("/api/keypress", async (req, res) => {
  try {
    const key = String(req.body?.key || "");
    if (!ALLOWED_KEYS.has(key)) return res.status(400).json({ error: `Invalid key: ${key}` });
    await rpost(`/keypress/${encodeURIComponent(key)}`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.get("/api/active-app", async (_req, res) => {
  try { const xml = await rget("/query/active-app"); res.json(parser.parse(xml)); }
  catch (e) { res.status(500).json({ error: String(e) }); }
});

app.post("/api/text", async (req, res) => {
  try {
    const text = String(req.body?.text ?? "");
    for (const ch of text) {
      await rpost(`/keypress/Lit_${encodeURIComponent(ch)}`);
      await new Promise(r => setTimeout(r, 10));
    }
    res.json({ ok: true, sent: text.length });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

// ---- Pages --------------------------------------------------------------
app.get("/info", (_req, res) => res.sendFile(path.join(__dirname, "public", "info.html")));

app.listen(PORT, () => console.log(`Roku controller http://localhost:${PORT} → ${ROKU_IP}`));
