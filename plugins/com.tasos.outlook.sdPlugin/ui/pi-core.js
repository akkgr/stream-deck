(() => {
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

    ws = new WebSocket(`ws://127.0.0.1:${inPort}`);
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
