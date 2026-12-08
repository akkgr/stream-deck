import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { getDockBadge, launchOrFocusApp, runAppleScript } from "../../shared/macos";
import { clearCachedImage, renderKeySvg, setImageIfChanged } from "../../shared/svg";

export type OutlookFocusSettings = {
  label?: string;
  showBadge?: boolean;
  pollIntervalSec?: number;
};

async function getOutlookUnreadCount(): Promise<string | null> {
  // 1. Check Dock StatusLabel first (works reliably on New Outlook for Mac without AppleScript limits)
  const dockBadge = await getDockBadge(["Microsoft Outlook"]);
  if (dockBadge) {
    const parsed = Number.parseInt(dockBadge, 10);
    if (Number.isFinite(parsed)) {
      return parsed > 99 ? "99+" : String(parsed);
    }
    return dockBadge;
  }

  // 2. Fallback: sum unread counts across all Outlook Inbox folders via AppleScript (Legacy Outlook)
  try {
    const script = `
      if application "Microsoft Outlook" is running then
        tell application "Microsoft Outlook"
          set totalUnread to 0
          try
            repeat with f in (every mail folder whose name is "Inbox")
              set totalUnread to totalUnread + (unread count of f)
            end repeat
          end try
          if totalUnread is 0 then
            try
              set totalUnread to unread count of inbox
            end try
          end if
          return totalUnread as text
        end tell
      end if
      return ""
    `;
    const countStr = await runAppleScript(script, 2500);
    const n = Number.parseInt(countStr, 10);
    if (Number.isFinite(n) && n > 0) {
      return n > 99 ? "99+" : String(n);
    }
  } catch {
    // Ignore AppleScript errors in New Outlook.
  }
  return null;
}

@action({ UUID: "com.tasos.outlook.focus" })
export class OutlookFocusAction extends SingletonAction<OutlookFocusSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, OutlookFocusSettings>();

  override async onWillAppear(ev: WillAppearEvent<OutlookFocusSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<OutlookFocusSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<OutlookFocusSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<OutlookFocusSettings>): Promise<void> {
    try {
      await launchOrFocusApp(["Microsoft Outlook"]);
      await this.refresh(ev.action.id, ev.payload.settings);
    } catch (err) {
      streamDeck.logger.error("Failed to focus Microsoft Outlook:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: OutlookFocusSettings): void {
    this.stopPolling(id);
    if (settings.showBadge === false) return;
    const intervalSec = Math.max(3, Number(settings.pollIntervalSec) || 5);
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

  private async refresh(id: string, settings: OutlookFocusSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const badge = settings.showBadge === false ? null : await getOutlookUnreadCount();
    const svg = renderKeySvg({
      icon: "outlook",
      label: settings.label?.trim() || "Outlook",
      sublabel: badge ? `${badge} unread` : "Inbox",
      accent: "#38BDF8",
      border: badge ? "#38BDF8" : "#273449",
      badge
    });
    await setImageIfChanged(inst, svg);
  }
}
