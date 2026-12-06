import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const PI_CSS = `:root {
  --bg: #1e1e1e;
  --surface: #2b2b2b;
  --border: #3d3d3d;
  --text: #e5e7eb;
  --muted: #9ca3af;
  --accent: #38bdf8;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  padding: 10px 14px 18px;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
  font-size: 12px;
  line-height: 1.45;
}

.pi-group { display: flex; flex-direction: column; gap: 8px; }

.pi-row {
  display: grid;
  grid-template-columns: 104px 1fr;
  align-items: center;
  gap: 8px;
}

.pi-label {
  color: var(--muted);
  text-align: right;
  font-weight: 500;
  user-select: none;
}

input[type="text"],
input[type="password"],
input[type="number"],
select {
  width: 100%;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 5px 8px;
  font-size: 12px;
  font-family: inherit;
  outline: none;
}

input:focus, select:focus { border-color: var(--accent); }

.pi-check { display: flex; align-items: center; gap: 6px; cursor: pointer; }

.pi-hint { margin: 4px 0 0 112px; color: var(--muted); font-size: 11px; }

.pi-divider { border: none; border-top: 1px solid var(--border); margin: 6px 0; }
`;

const PI_CORE_JS = `(() => {
  let ws = null;
  let uuid = "";
  let currentSettings = {};

  function applySettingsToDom(settings) {
    currentSettings = { ...(settings || {}) };
    document.querySelectorAll("[data-setting]").forEach((el) => {
      const key = el.getAttribute("data-setting");
      if (!key) return;
      const val = currentSettings[key];
      if (el.type === "checkbox") {
        const defaultChecked = el.getAttribute("data-default") === "true";
        el.checked = val === undefined ? defaultChecked : Boolean(val);
      } else if (val !== undefined && val !== null) {
        el.value = String(val);
      }
    });
  }

  function pushSettings() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ event: "setSettings", context: uuid, payload: currentSettings }));
  }

  function bindInputs() {
    document.querySelectorAll("[data-setting]").forEach((el) => {
      const key = el.getAttribute("data-setting");
      if (!key) return;
      const handler = () => {
        if (el.type === "checkbox") {
          currentSettings[key] = el.checked;
        } else if (el.type === "number") {
          const parsed = Number(el.value);
          currentSettings[key] = Number.isFinite(parsed) ? parsed : undefined;
        } else {
          currentSettings[key] = el.value;
        }
        pushSettings();
      };
      el.addEventListener("change", handler);
      if (el.tagName === "INPUT" && el.type !== "checkbox") {
        el.addEventListener("input", handler);
      }
    });
  }

  window.connectElgatoStreamDeckSocket = function (inPort, inUUID, inRegisterEvent, _inInfo, inActionInfo) {
    uuid = inUUID;
    let actionInfo = {};
    try { actionInfo = JSON.parse(inActionInfo); } catch { actionInfo = {}; }
    applySettingsToDom(actionInfo?.payload?.settings || {});

    ws = new WebSocket(\`ws://127.0.0.1:\${inPort}\`);
    ws.onopen = () => {
      ws.send(JSON.stringify({ event: inRegisterEvent, uuid }));
      ws.send(JSON.stringify({ event: "getSettings", context: uuid }));
    };
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.event === "didReceiveSettings") {
          applySettingsToDom(msg.payload?.settings || {});
        }
      } catch { /* ignore */ }
    };
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindInputs);
  } else {
    bindInputs();
  }
})();
`;

function makeActionIcon(accent, glyphSvg, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#111827"/>
      <stop offset="100%" stop-color="#090D16"/>
    </linearGradient>
  </defs>
  <rect x="3" y="3" width="138" height="138" rx="22" fill="url(#bg)" stroke="#1E293B" stroke-width="4"/>
  <g stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none">
    ${glyphSvg}
  </g>
  <text x="72" y="124" text-anchor="middle" font-family="SF Pro Display, -apple-system, sans-serif" font-size="16" font-weight="700" fill="#F8FAFC">${label}</text>
</svg>
`;
}

function makePluginIcon(gradStart, gradEnd, glyph) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${gradStart}"/>
      <stop offset="100%" stop-color="${gradEnd}"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="48" fill="url(#pbg)"/>
  ${glyph}
</svg>
`;
}

function makeCategoryIcon(glyph) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
  <g fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    ${glyph}
  </g>
</svg>
`;
}

const pluginAssets = {
  "com.tasos.outlook.sdPlugin": {
    pluginIcon: makePluginIcon(
      "#0A2540",
      "#0078D4",
      `<rect x="52" y="70" width="152" height="116" rx="18" fill="#090D16" fill-opacity="0.35" stroke="#FFFFFF" stroke-width="10"/>
       <path d="M56 82l72 52 72-52" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`
    ),
    categoryIcon: makeCategoryIcon(`<rect x="3" y="6" width="22" height="16" rx="3"/><path d="M4 8l10 7 10-7"/>`),
    actions: {
      focus: makeActionIcon("#0078D4", `<rect x="38" y="36" width="68" height="46" rx="9"/><path d="M40 42l32 22 32-22"/>`, "Outlook"),
      "new-mail": makeActionIcon("#0078D4", `<rect x="36" y="38" width="60" height="44" rx="8"/><path d="M38 43l28 20 28-20"/><circle cx="100" cy="40" r="12" fill="#0078D4" stroke="none"/><path d="M100 34v12M94 40h12" stroke="#0F172A" stroke-width="3.5"/>`, "New Mail"),
      "switch-view": makeActionIcon("#0EA5E9", `<rect x="42" y="38" width="60" height="46" rx="9"/><path d="M42 53h60M56 30v14M88 30v14"/>`, "View"),
      "new-meeting": makeActionIcon("#0EA5E9", `<rect x="38" y="38" width="56" height="46" rx="9"/><path d="M38 53h56M52 30v14M80 30v14"/><circle cx="100" cy="40" r="12" fill="#0EA5E9" stroke="none"/><path d="M100 34v12M94 40h12" stroke="#0F172A" stroke-width="3.5"/>`, "New Event"),
      "next-meeting": makeActionIcon("#38BDF8", `<circle cx="72" cy="58" r="24"/><path d="M72 44v15l10 7"/>`, "Next Meet")
    }
  },
  "com.tasos.teams.sdPlugin": {
    pluginIcon: makePluginIcon(
      "#1E1B4B",
      "#5B5FC7",
      `<rect x="64" y="68" width="96" height="106" rx="20" fill="#090D16" fill-opacity="0.35" stroke="#FFFFFF" stroke-width="10"/>
       <path d="M90 100h44M112 100v46" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round"/>
       <circle cx="184" cy="86" r="18" fill="#FFFFFF"/>
       <path d="M168 118h20a14 14 0 0 1 14 14v24a14 14 0 0 1-14 14h-12" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>`
    ),
    categoryIcon: makeCategoryIcon(`<rect x="4" y="6" width="14" height="15" rx="3"/><path d="M8 11h6M11 11v6"/><circle cx="22" cy="9" r="2.2" fill="#FFFFFF" stroke="none"/><path d="M19 14h3a2 2 0 0 1 2 2v4"/>`),
    actions: {
      focus: makeActionIcon("#7B83EB", `<rect x="44" y="34" width="46" height="44" rx="10"/><path d="M56 48h22M67 48v22"/><circle cx="98" cy="40" r="8" fill="#7B83EB" stroke="none"/>`, "Teams"),
      "call-control": makeActionIcon("#7B83EB", `<rect x="61" y="32" width="22" height="34" rx="11"/><path d="M51 56a21 21 0 0 0 42 0M72 77v10M60 87h24"/>`, "Call Ctrl"),
      navigate: makeActionIcon("#818CF8", `<path d="M42 40h60a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H64l-16 10V80h-6a6 6 0 0 1-6-6V46a6 6 0 0 1 6-6z"/>`, "Section"),
      "set-status": makeActionIcon("#10B981", `<circle cx="72" cy="58" r="22"/><circle cx="72" cy="58" r="8" fill="#10B981" stroke="none"/>`, "Status"),
      "next-meeting": makeActionIcon("#7B83EB", `<circle cx="72" cy="58" r="24"/><path d="M72 44v15l10 7"/>`, "Next Meet")
    }
  },
  "com.tasos.slack.sdPlugin": {
    pluginIcon: makePluginIcon(
      "#2D0A2E",
      "#611F69",
      `<g fill="none" stroke="#FFFFFF" stroke-width="12" stroke-linecap="round">
         <path d="M108 66v44M148 66v44M108 146v44M148 146v44M66 108h124M66 148h124"/>
       </g>
       <circle cx="84" cy="84" r="12" fill="#E01E5A"/>
       <circle cx="172" cy="84" r="12" fill="#36C5F0"/>
       <circle cx="172" cy="172" r="12" fill="#2EB67D"/>
       <circle cx="84" cy="172" r="12" fill="#ECB22E"/>`
    ),
    categoryIcon: makeCategoryIcon(`<path d="M11 4v6M17 4v6M11 18v6M17 18v6M4 11h20M4 17h20"/>`),
    actions: {
      focus: makeActionIcon("#E01E5A", `<path d="M64 34v18M80 34v18M64 66v18M80 66v18M46 52h52M46 66h52"/>`, "Slack"),
      status: makeActionIcon("#ECB22E", `<circle cx="72" cy="58" r="22"/><circle cx="72" cy="58" r="8" fill="#ECB22E" stroke="none"/>`, "Status"),
      dnd: makeActionIcon("#A855F7", `<path d="M86 68a24 24 0 1 1-24-34 19 19 0 0 0 24 34z"/>`, "Slack DND"),
      presence: makeActionIcon("#2EB67D", `<circle cx="72" cy="58" r="20"/><circle cx="72" cy="58" r="9" fill="#2EB67D" stroke="none"/>`, "Presence"),
      open: makeActionIcon("#36C5F0", `<path d="M62 36L54 80M90 36L82 80M44 50h56M40 68h56"/>`, "Quick Open")
    }
  },
  "com.tasos.gmail.sdPlugin": {
    pluginIcon: makePluginIcon(
      "#3B0A0A",
      "#EA4335",
      `<rect x="52" y="70" width="152" height="116" rx="18" fill="#090D16" fill-opacity="0.35" stroke="#FFFFFF" stroke-width="10"/>
       <path d="M56 80l72 54 72-54" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`
    ),
    categoryIcon: makeCategoryIcon(`<rect x="3" y="6" width="22" height="16" rx="3"/><path d="M4 8l10 7 10-7"/>`),
    actions: {
      inbox: makeActionIcon("#EA4335", `<rect x="38" y="36" width="68" height="46" rx="9"/><path d="M40 42l32 22 32-22"/>`, "Gmail"),
      compose: makeActionIcon("#EA4335", `<rect x="36" y="38" width="60" height="44" rx="8"/><path d="M38 43l28 20 28-20"/><circle cx="100" cy="40" r="12" fill="#EA4335" stroke="none"/><path d="M100 34v12M94 40h12" stroke="#0F172A" stroke-width="3.5"/>`, "Compose"),
      jump: makeActionIcon("#FBBC04", `<circle cx="66" cy="54" r="18"/><path d="M80 68l16 16"/>`, "Search"),
      calendar: makeActionIcon("#4285F4", `<rect x="42" y="38" width="60" height="46" rx="9"/><path d="M42 53h60M56 30v14M88 30v14"/>`, "Google Cal")
    }
  },
  "com.tasos.sysmon.sdPlugin": {
    pluginIcon: makePluginIcon(
      "#09131F",
      "#0EA5E9",
      `<rect x="66" y="66" width="124" height="124" rx="22" fill="#090D16" fill-opacity="0.45" stroke="#38BDF8" stroke-width="10"/>
       <rect x="98" y="98" width="60" height="60" rx="10" fill="#38BDF8"/>
       <path d="M96 42v24M128 42v24M160 42v24M96 190v24M128 190v24M160 190v24M42 96h24M42 128h24M42 160h24M190 96h24M190 128h24M190 160h24" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>`
    ),
    categoryIcon: makeCategoryIcon(`<rect x="7" y="7" width="14" height="14" rx="2.5"/><path d="M11 3v4M17 3v4M11 21v4M17 21v4M3 11h4M3 17h4M21 11h4M21 17h4"/>`),
    actions: {
      cpu: makeActionIcon("#38BDF8", `<rect x="50" y="36" width="44" height="44" rx="8"/><rect x="62" y="48" width="20" height="20" rx="3" fill="#38BDF8"/><path d="M60 28v8M72 28v8M84 28v8M60 80v8M72 80v8M84 80v8M42 48h8M42 58h8M42 68h8M94 48h8M94 58h8M94 68h8"/>`, "CPU"),
      gpu: makeActionIcon("#A855F7", `<rect x="38" y="40" width="68" height="38" rx="8"/><circle cx="58" cy="59" r="9"/><circle cx="86" cy="59" r="9"/>`, "GPU"),
      memory: makeActionIcon("#10B981", `<rect x="36" y="44" width="72" height="30" rx="6"/><path d="M48 74v10M60 74v10M72 74v10M84 74v10M96 74v10M48 54h10M67 54h10M86 54h10"/>`, "Memory"),
      disk: makeActionIcon("#0EA5E9", `<rect x="40" y="38" width="64" height="44" rx="8"/><path d="M40 66h64"/><circle cx="88" cy="74" r="3" fill="#0EA5E9" stroke="none"/>`, "Disk"),
      temperature: makeActionIcon("#F59E0B", `<path d="M72 30v42"/><circle cx="72" cy="78" r="11" fill="#F59E0B" stroke="none"/><path d="M65 38a7 7 0 0 1 14 0v30a13 13 0 1 1-14 0z"/>`, "Temp"),
      overview: makeActionIcon("#38BDF8", `<path d="M42 44h60M42 58h44M42 72h52M42 86h34"/>`, "Overview")
    }
  }
};

let totalFiles = 0;

for (const [sdPluginName, cfg] of Object.entries(pluginAssets)) {
  const base = path.join(root, "plugins", sdPluginName);
  const pluginImgDir = path.join(base, "imgs", "plugin");
  const actionImgDir = path.join(base, "imgs", "actions");
  const uiDir = path.join(base, "ui");

  fs.mkdirSync(pluginImgDir, { recursive: true });
  fs.mkdirSync(actionImgDir, { recursive: true });
  fs.mkdirSync(uiDir, { recursive: true });

  fs.writeFileSync(path.join(pluginImgDir, "plugin-icon.svg"), cfg.pluginIcon, "utf8");
  fs.writeFileSync(path.join(pluginImgDir, "category-icon.svg"), cfg.categoryIcon, "utf8");
  fs.writeFileSync(path.join(uiDir, "pi.css"), PI_CSS, "utf8");
  fs.writeFileSync(path.join(uiDir, "pi-core.js"), PI_CORE_JS, "utf8");
  totalFiles += 4;

  for (const [name, svg] of Object.entries(cfg.actions)) {
    fs.writeFileSync(path.join(actionImgDir, `${name}.svg`), svg, "utf8");
    totalFiles += 1;
  }
}

console.log(`Generated ${totalFiles} assets and PI support files across 3 plugins.`);
