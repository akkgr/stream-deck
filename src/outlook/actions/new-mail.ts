import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { escapeAppleScript, runAppleScript, sendAppShortcut } from "../../shared/macos";
import { renderKeySvg, svgToDataUri } from "../../shared/svg";

export type OutlookNewMailSettings = {
  label?: string;
  to?: string;
  cc?: string;
  subject?: string;
};

@action({ UUID: "com.tasos.outlook.new-mail" })
export class OutlookNewMailAction extends SingletonAction<OutlookNewMailSettings> {
  override async onWillAppear(ev: WillAppearEvent<OutlookNewMailSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<OutlookNewMailSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<OutlookNewMailSettings>): Promise<void> {
    const s = ev.payload.settings;
    const to = s.to?.trim() || "";
    const cc = s.cc?.trim() || "";
    const subject = s.subject?.trim() || "";

    try {
      const toLines = to
        ? to
            .split(",")
            .map((addr) => addr.trim())
            .filter(Boolean)
            .map(
              (addr) =>
                `make new recipient at newMsg with properties {email address:{address:"${escapeAppleScript(addr)}"}}`
            )
            .join("\n")
        : "";
      const ccLines = cc
        ? cc
            .split(",")
            .map((addr) => addr.trim())
            .filter(Boolean)
            .map(
              (addr) =>
                `make new cc recipient at newMsg with properties {email address:{address:"${escapeAppleScript(addr)}"}}`
            )
            .join("\n")
        : "";

      const props = subject ? `{subject:"${escapeAppleScript(subject)}"}` : "{}";
      const script = `
        tell application "Microsoft Outlook"
          activate
          set newMsg to make new outgoing message with properties ${props}
          ${toLines}
          ${ccLines}
          open newMsg
        end tell
      `;
      try {
        await runAppleScript(script, 6000);
      } catch {
        // Fallback for builds where AppleScript object creation is disabled: switch to Mail + Cmd+N
        await sendAppShortcut(["Microsoft Outlook"], "1", ["command"]);
        await sendAppShortcut(["Microsoft Outlook"], "n", ["command"], { delaySec: 0.25 });
      }
      await ev.action.showOk();
    } catch (err) {
      streamDeck.logger.error("Outlook New Email failed:", err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<OutlookNewMailSettings>["action"],
    settings: OutlookNewMailSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const svg = renderKeySvg({
      icon: "mail-new",
      label: settings.label?.trim() || "New Mail",
      sublabel: settings.subject?.trim() || settings.to?.trim() || "Outlook",
      accent: "#0078D4"
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
