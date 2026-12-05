import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { renderKeySvg, svgToDataUri } from "../../shared/svg";
import { focusOrOpenChromeTab } from "../chrome";

export type GmailCalendarSettings = {
  label?: string;
  accountIndex?: number;
};

@action({ UUID: "com.tasos.gmail.calendar" })
export class GmailCalendarAction extends SingletonAction<GmailCalendarSettings> {
  override async onWillAppear(ev: WillAppearEvent<GmailCalendarSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<GmailCalendarSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<GmailCalendarSettings>): Promise<void> {
    const idx = Math.max(0, Number(ev.payload.settings.accountIndex) || 0);
    const url = `https://calendar.google.com/calendar/u/${idx}/r`;
    const matchPattern = `calendar.google.com/calendar/u/${idx}`;
    try {
      await focusOrOpenChromeTab(url, matchPattern);
    } catch (err) {
      streamDeck.logger.error("Google Calendar open/focus failed:", err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<GmailCalendarSettings>["action"],
    settings: GmailCalendarSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const idx = Math.max(0, Number(settings.accountIndex) || 0);
    const svg = renderKeySvg({
      icon: "calendar",
      label: settings.label?.trim() || "Google Cal",
      sublabel: idx > 0 ? `Account #${idx}` : "Chrome",
      accent: "#4285F4"
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
