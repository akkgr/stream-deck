import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { escapeAppleScript, openUrl, runAppleScript, sendAppShortcut } from "../../shared/macos";
import { type CalendarSource, fetchNextMeetingWithStatus, type MeetingInfo } from "../../shared/meetings";
import { clearCachedImage, renderKeySvg, renderNextMeetingSvg, setImageIfChanged } from "../../shared/svg";

export type OutlookNextMeetingSettings = {
  source?: CalendarSource;
  icsUrl?: string;
  calendarName?: string;
  lookaheadDays?: number;
  pollIntervalSec?: number;
  joinUrlOnPress?: boolean;
  showNotificationOnPress?: boolean;
};

function formatTimeRange(m: MeetingInfo): string {
  const fmt = (d: Date) =>
    `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${fmt(m.start)} – ${fmt(m.end)} (${m.durationMinutes}m)`;
}

@action({ UUID: "com.tasos.outlook.next-meeting" })
export class OutlookNextMeetingAction extends SingletonAction<OutlookNextMeetingSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, OutlookNextMeetingSettings>();
  private readonly lastMeeting = new Map<string, MeetingInfo | null>();
  private readonly accessDenied = new Map<string, boolean>();

  override async onWillAppear(ev: WillAppearEvent<OutlookNextMeetingSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<OutlookNextMeetingSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    this.lastMeeting.delete(ev.action.id);
    this.accessDenied.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<OutlookNextMeetingSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<OutlookNextMeetingSettings>): Promise<void> {
    const s = ev.payload.settings;
    const meeting = this.lastMeeting.get(ev.action.id);
    try {
      if (!meeting && this.accessDenied.get(ev.action.id)) {
        await openUrl("x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars");
        return;
      }

      if (meeting && s.showNotificationOnPress !== false) {
        const subtitle = `${formatTimeRange(meeting)}${meeting.location ? ` · ${meeting.location}` : ""}`;
        await runAppleScript(
          `display notification "${escapeAppleScript(subtitle)}" with title "${escapeAppleScript(meeting.subject)}"`,
          3000
        ).catch(() => {});
      }

      if (s.joinUrlOnPress !== false && meeting?.joinUrl) {
        await openUrl(meeting.joinUrl);
      } else {
        await sendAppShortcut(["Microsoft Outlook"], "2", ["command"]);
      }
      void this.refresh(ev.action.id, s);
    } catch (err) {
      streamDeck.logger.error("Outlook Next Meeting press failed:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: OutlookNextMeetingSettings): void {
    this.stopPolling(id);
    const intervalSec = Math.max(15, Number(settings.pollIntervalSec) || 30);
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

  private async refresh(id: string, settings: OutlookNextMeetingSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const lookaheadDays = Math.max(1, Math.min(30, Number(settings.lookaheadDays) || 7));
    const result = await fetchNextMeetingWithStatus({
      source: settings.source ?? "auto",
      icsUrl: settings.icsUrl,
      calendarName: settings.calendarName,
      teamsOnly: false,
      lookaheadHours: lookaheadDays * 24
    });
    this.lastMeeting.set(id, result.meeting);
    this.accessDenied.set(id, Boolean(result.calendarAccessDenied));

    if (!result.meeting && result.calendarAccessDenied) {
      const svg = renderKeySvg({
        icon: "calendar",
        label: "Allow Cal",
        sublabel: "Tap for Settings",
        accent: "#F59E0B",
        border: "#F59E0B"
      });
      await setImageIfChanged(inst, svg);
      return;
    }

    const svg = renderNextMeetingSvg({
      brandName: "Outlook",
      brandAccent: "#0078D4",
      meeting: result.meeting
    });
    await setImageIfChanged(inst, svg);
  }
}
