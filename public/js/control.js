
const API = ""; // same origin

async function jget(p) { const r = await fetch(`${API}/api${p}`); if (!r.ok) throw new Error(await r.text()); return r.json(); }
async function jpost(p, b) { const r = await fetch(`${API}/api${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }); if (!r.ok) throw new Error(await r.text()); return r.json(); }

// Power/home/volume
document.getElementById("pwrOn").onclick = () => jpost("/power", { on: true });
document.getElementById("pwrOff").onclick = () => jpost("/power", { on: false });
document.getElementById("homeBtn").onclick = () => jpost("/home", {});
document.getElementById("volUp").onclick = () => jpost("/volume", { action: "VolumeUp" });
document.getElementById("volDown").onclick = () => jpost("/volume", { action: "VolumeDown" });
document.getElementById("volMute").onclick = () => jpost("/volume", { action: "VolumeMute" });

// Remote keys
document.querySelectorAll(".key[data-key]").forEach(btn => {
  btn.onclick = () => jpost("/keypress", { key: btn.getAttribute("data-key") }).catch(e => alert(e.message));
});

// Text entry
document.getElementById("sendText").onclick = async () => {
  const val = document.getElementById("textInput").value || "";
  if (!val.trim()) return;
  try { await jpost("/text", { text: val }); } catch (e) { alert(e.message); }
};

// Inputs
document.getElementById("setInput").onclick = () => {
  const key = document.getElementById("inputKey").value;
  jpost("/input", { key }).catch(e => alert(e.message));
};

// Active app
async function loadActiveApp() {
  try {
    const data = await jget("/active-app");
    const app = data && (data["active-app"]?.app || {});
    const name = app["#text"] || app.text || app.name || "(Home)";
    document.getElementById("activeApp").textContent = `Active app: ${name} (${app.id ?? "n/a"})`;
  } catch { document.getElementById("activeApp").textContent = "Active app: (unavailable)"; }
}

// Apps + filter
let ALL_APPS = [];
function renderApps(list) {
  const grid = document.getElementById("appsGrid");
  const status = document.getElementById("appsStatus");
  grid.innerHTML = "";
  list.sort((a, b) => a.name.localeCompare(b.name)).forEach(app => {
    const el = document.createElement("button");
    el.className = "app";
    el.title = `${app.name} (${app.id})`;
    el.innerHTML = `<img loading="lazy" src="${app.icon}" alt="${app.name} icon"
      onerror="this.onerror=null; this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2264%22 height=%2264%22><rect width=%2264%22 height=%2264%22 fill=%22%231f2937%22/><text x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 fill=%22%23e5e7eb%22 font-size=%2210%22>App</text></svg>'" />
      <span>${app.name}</span>`;
    el.onclick = async () => {
      el.disabled = true;
      try { await jpost("/launch", { appId: app.id }); }
      catch (e) { alert("Launch failed: " + e.message); }
      finally { el.disabled = false; }
    };
    grid.appendChild(el);
  });
  status.textContent = `${list.length} app(s)`;
}

function applyFilter() {
  const q = (document.getElementById("appFilter").value || "").trim().toLowerCase();
  renderApps(q ? ALL_APPS.filter(a => a.name.toLowerCase().includes(q)) : ALL_APPS);
}

document.getElementById("appFilter").addEventListener("input", () => {
  clearTimeout(window.__filter_t);
  window.__filter_t = setTimeout(applyFilter, 120);
});
document.getElementById("clearFilter").onclick = () => {
  document.getElementById("appFilter").value = "";
  applyFilter();
};

async function loadApps() {
  try {
    const { apps } = await jget("/apps");
    ALL_APPS = apps || [];
    applyFilter();
  } catch {
    document.getElementById("appsGrid").innerHTML = "<div class='muted'>Failed to load apps.</div>";
  }
}

document.getElementById("refresh").onclick = () => { loadActiveApp(); loadApps(); };

// Initial
loadActiveApp();
loadApps();
