import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { type CommsIcon, renderKeySvg, svgToDataUri } from "../../shared/svg";
import { focusOrOpenChromeTab } from "../chrome";

export type GmailViewKind = "unread" | "starred" | "sent" | "drafts" | "snoozed" | "search";

export type GmailJumpSettings = {
  view?: GmailViewKind;
  query?: string;
  label?: string;
  accountIndex?: number;
};

const VIEW_META: Record<GmailViewKind, { hash: string; label: string; icon: CommsIcon; accent: string }> = {
  unread: { hash: "#search/is%3Aunread", label: "Unread", icon: "bell", accent: "#EA4335" },
  starred: { hash: "#starred", label: "Starred", icon: "status", accent: "#FBBC04" },
  sent: { hash: "#sent", label: "Sent", icon: "outlook", accent: "#34A853" },
  drafts: { hash: "#drafts", label: "Drafts", icon: "mail-new", accent: "#4285F4" },
  snoozed: { hash: "#snoozed", label: "Snoozed", icon: "clock", accent: "#F97316" },
  search: { hash: "#search/", label: "Search", icon: "search", accent: "#4285F4" }
};

@action({ UUID: "com.tasos.gmail.jump" })
export class GmailJumpAction extends SingletonAction<GmailJumpSettings> {
  override async onWillAppear(ev: WillAppearEvent<GmailJumpSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<GmailJumpSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<GmailJumpSettings>): Promise<void> {
    const s = ev.payload.settings;
    const idx = Math.max(0, Number(s.accountIndex) || 0);
    const view: GmailViewKind = s.view ?? "unread";
    const meta = VIEW_META[view] ?? VIEW_META.unread;

    const hash =
      view === "search" && s.query?.trim()
        ? `#search/${encodeURIComponent(s.query.trim())}`
        : meta.hash;

    const url = `https://mail.google.com/mail/u/${idx}/${hash}`;
    const matchPattern = `mail.google.com/mail/u/${idx}`;
    try {
      await focusOrOpenChromeTab(url, matchPattern, { navigateExisting: true });
    } catch (err) {
      streamDeck.logger.error(`Gmail jump "${view}" failed:`, err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<GmailJumpSettings>["action"],
    settings: GmailJumpSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const view: GmailViewKind = settings.view ?? "unread";
    const meta = VIEW_META[view] ?? VIEW_META.unread;
    const svg = renderKeySvg({
      icon: meta.icon,
      label: settings.label?.trim() || meta.label,
      sublabel: view === "search" && settings.query?.trim() ? settings.query.trim() : "Gmail",
      accent: meta.accent
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
