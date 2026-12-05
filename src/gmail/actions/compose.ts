import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { renderKeySvg, svgToDataUri } from "../../shared/svg";
import { focusOrOpenChromeTab } from "../chrome";

export type GmailComposeSettings = {
  label?: string;
  accountIndex?: number;
  to?: string;
  cc?: string;
  subject?: string;
};

@action({ UUID: "com.tasos.gmail.compose" })
export class GmailComposeAction extends SingletonAction<GmailComposeSettings> {
  override async onWillAppear(ev: WillAppearEvent<GmailComposeSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<GmailComposeSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<GmailComposeSettings>): Promise<void> {
    const s = ev.payload.settings;
    const idx = Math.max(0, Number(s.accountIndex) || 0);
    const params = new URLSearchParams({ view: "cm", fs: "1" });
    if (s.to?.trim()) params.set("to", s.to.trim());
    if (s.cc?.trim()) params.set("cc", s.cc.trim());
    if (s.subject?.trim()) params.set("su", s.subject.trim());

    const url = `https://mail.google.com/mail/u/${idx}/?${params.toString()}`;
    try {
      await focusOrOpenChromeTab(url, "mail.google.com", { alwaysNewTab: true });
    } catch (err) {
      streamDeck.logger.error("Gmail Compose failed:", err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<GmailComposeSettings>["action"],
    settings: GmailComposeSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const svg = renderKeySvg({
      icon: "mail-new",
      label: settings.label?.trim() || "New Gmail",
      sublabel: settings.subject?.trim() || settings.to?.trim() || "Compose",
      accent: "#EA4335"
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
