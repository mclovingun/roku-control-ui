
const API = ""; let RAW = null;
async function jget(p) { const r = await fetch(`/api${p}`); if (!r.ok) throw new Error(await r.text()); return r.json(); }
const pick = (o, path, d = '') => path.split('.').reduce((a, k) => (a && a[k] != null ? a[k] : null), o) ?? d;
function escapeHTML(s) { return s.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }

function flatten(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else out.push([key, Array.isArray(v) ? v.join(", ") : String(v)]);
  }
  return out;
}

function renderKpis(info) {
  const root = info?.["device-info"] || info;
  const el = document.getElementById("kpis"); el.innerHTML = "";
  const tiles = [
    { label: "Friendly Name", value: pick(root, "friendly-device-name") || pick(root, "user-device-name") || "—" },
    { label: "Model", value: `${pick(root, "model-name", "—")}  ${pick(root, "model-number", "")}`.trim() },
    { label: "Serial", value: pick(root, "serial-number", "—") },
    { label: "Software", value: `${pick(root, "software-version", "—")} (Build ${pick(root, "software-build", "—")})` },
    { label: "Network", value: `${pick(root, "network-type", "—")} • ${pick(root, "wifi-mac", "") || pick(root, "ethernet-mac", "")}`.trim() },
    { label: "Resolution", value: pick(root, "ui-resolution", "—") || pick(root, "display-mode", "—") },
  ];
  for (const t of tiles) {
    const div = document.createElement("div");
    div.className = "kpi";
    div.innerHTML = `<div class="label">${t.label}</div><div class="value">${t.value || "—"}</div>`;
    el.appendChild(div);
  }
  const caps = [];
  if (pick(root, "supports-eth")) caps.push("Ethernet");
  if (pick(root, "supports-wifi-extender")) caps.push("Wi-Fi Extender");
  if (pick(root, "supports-airplay")) caps.push("AirPlay");
  if (pick(root, "supports-wac")) caps.push("Apple WAC");
  if (pick(root, "supports-hdr")) caps.push("HDR");
  if (pick(root, "supports-dolby-vision")) caps.push("Dolby Vision");
  const b = document.getElementById("badges"); b.innerHTML = "";
  caps.forEach(c => { const chip = document.createElement("span"); chip.className = "badge"; chip.textContent = c; b.appendChild(chip); });
}

function renderTable(info, query = "") {
  const rows = document.getElementById("rows");
  const kv = flatten(info?.["device-info"] || info);
  const q = query.trim().toLowerCase();
  const filtered = q ? kv.filter(([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q)) : kv;

  rows.innerHTML = "";
  filtered.forEach(([k, v]) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td class="key">${escapeHTML(k)}</td><td class="val">${escapeHTML(v)}</td>`;
    rows.appendChild(tr);
  });

  document.getElementById("count").textContent = `${filtered.length} of ${kv.length} field(s)`;
}

async function loadInfo() {
  const pre = document.getElementById("json"); pre.textContent = "Loading…";
  try {
    RAW = await jget("/device-info");
    renderKpis(RAW);
    renderTable(RAW, document.getElementById("q").value || "");
    pre.textContent = JSON.stringify(RAW, null, 2);
  } catch (e) { pre.textContent = "Failed to load system info: " + e.message; }
}

document.getElementById("refresh").onclick = loadInfo;

document.getElementById("copy").onclick = async () => {
  if (!RAW) return;
  try {
    await navigator.clipboard.writeText(JSON.stringify(RAW, null, 2));
    const b = document.getElementById("copy"); const t = b.textContent; b.textContent = "Copied!"; b.disabled = true;
    setTimeout(() => { b.textContent = t; b.disabled = false; }, 900);
  } catch { }
};

document.getElementById("download").onclick = () => {
  if (!RAW) return;
  const blob = new Blob([JSON.stringify(RAW, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "roku-device-info.json";
  a.click();
  URL.revokeObjectURL(a.href);
};

document.getElementById("q").addEventListener("input", () => {
  clearTimeout(window.__t);
  window.__t = setTimeout(() => renderTable(RAW || {}, document.getElementById("q").value || ""), 120);
});

loadInfo();
