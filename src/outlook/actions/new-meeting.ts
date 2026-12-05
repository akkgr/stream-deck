import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { escapeAppleScript, runAppleScript, sendAppShortcut } from "../../shared/macos";
import { renderKeySvg, svgToDataUri } from "../../shared/svg";

export type OutlookNewMeetingSettings = {
  label?: string;
  subject?: string;
  durationMinutes?: number;
};

@action({ UUID: "com.tasos.outlook.new-meeting" })
export class OutlookNewMeetingAction extends SingletonAction<OutlookNewMeetingSettings> {
  override async onWillAppear(ev: WillAppearEvent<OutlookNewMeetingSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<OutlookNewMeetingSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<OutlookNewMeetingSettings>): Promise<void> {
    const subject = ev.payload.settings.subject?.trim() || "";
    const duration = Math.max(15, Number(ev.payload.settings.durationMinutes) || 30);

    try {
      const script = `
        tell application "Microsoft Outlook"
          activate
          set startDate to current date
          set endDate to startDate + (${duration} * minutes)
          set newEvt to make new calendar event with properties {subject:"${escapeAppleScript(subject)}", start time:startDate, end time:endDate}
          open newEvt
        end tell
      `;
      try {
        await runAppleScript(script, 6000);
      } catch {
        // Fallback: switch to Calendar view (Cmd+2) then New Event (Cmd+N)
        await sendAppShortcut(["Microsoft Outlook"], "2", ["command"]);
        await sendAppShortcut(["Microsoft Outlook"], "n", ["command"], { delaySec: 0.28 });
      }
      await ev.action.showOk();
    } catch (err) {
      streamDeck.logger.error("Outlook New Meeting failed:", err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<OutlookNewMeetingSettings>["action"],
    settings: OutlookNewMeetingSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const svg = renderKeySvg({
      icon: "calendar-new",
      label: settings.label?.trim() || "New Meeting",
      sublabel: settings.subject?.trim() || "Outlook",
      accent: "#0EA5E9"
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
