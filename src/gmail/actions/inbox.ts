import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { clearCachedImage, renderKeySvg, setImageIfChanged } from "../../shared/svg";
import { focusOrOpenChromeTab, getGmailUnreadFromAtom, getGmailUnreadFromChrome } from "../chrome";

export type GmailInboxSettings = {
  label?: string;
  accountIndex?: number;
  showBadge?: boolean;
  pollIntervalSec?: number;
  email?: string;
  appPassword?: string;
};

@action({ UUID: "com.tasos.gmail.inbox" })
export class GmailInboxAction extends SingletonAction<GmailInboxSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, GmailInboxSettings>();

  override async onWillAppear(ev: WillAppearEvent<GmailInboxSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<GmailInboxSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<GmailInboxSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<GmailInboxSettings>): Promise<void> {
    const idx = Math.max(0, Number(ev.payload.settings.accountIndex) || 0);
    const url = `https://mail.google.com/mail/u/${idx}/#inbox`;
    const matchPattern = `mail.google.com/mail/u/${idx}`;
    try {
      await focusOrOpenChromeTab(url, matchPattern);
      await this.refresh(ev.action.id, ev.payload.settings);
    } catch (err) {
      streamDeck.logger.error("Failed to open/focus Gmail in Chrome:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: GmailInboxSettings): void {
    this.stopPolling(id);
    if (settings.showBadge === false) return;
    const intervalSec = Math.max(4, Number(settings.pollIntervalSec) || 6);
    const timer = setInterval(() => {
      const latest = this.settingsById.get(id);
      if (latest) void this.refresh(id, latest);
    }, intervalSec * 1000);
    this.timers.set(id, timer);
  }

  private stopPolling(id: string): void {
    const existing = this.timers.get(id);
    if (existing) {
      clearInterval(existing);
      this.timers.delete(id);
    }
  }

  private async refresh(id: string, settings: GmailInboxSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const idx = Math.max(0, Number(settings.accountIndex) || 0);
    let badge: string | null = null;

    if (settings.showBadge !== false) {
      if (settings.email?.trim() && settings.appPassword?.trim()) {
        try {
          badge = await getGmailUnreadFromAtom(settings.email.trim(), settings.appPassword.trim());
        } catch (err) {
          streamDeck.logger.warn("Gmail Atom poll failed, falling back to Chrome tab title:", err);
          badge = await getGmailUnreadFromChrome(idx);
        }
      } else {
        badge = await getGmailUnreadFromChrome(idx);
      }
    }

    const svg = renderKeySvg({
      icon: "outlook",
      label: settings.label?.trim() || "Gmail",
      sublabel: badge ? `${badge} unread` : idx > 0 ? `Account #${idx}` : "Chrome",
      accent: "#EA4335",
      border: badge ? "#EA4335" : "#1E293B",
      badge
    });
    await setImageIfChanged(inst, svg);
  }
}
