import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { getDockBadge, launchOrFocusApp } from "../../shared/macos";
import { clearCachedImage, renderKeySvg, setImageIfChanged } from "../../shared/svg";

export const TEAMS_APP_CANDIDATES = [
  "Microsoft Teams",
  "Microsoft Teams (work or school)",
  "Microsoft Teams classic"
];

export type TeamsFocusSettings = {
  label?: string;
  showBadge?: boolean;
  pollIntervalSec?: number;
};

@action({ UUID: "com.tasos.teams.focus" })
export class TeamsFocusAction extends SingletonAction<TeamsFocusSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, TeamsFocusSettings>();

  override async onWillAppear(ev: WillAppearEvent<TeamsFocusSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<TeamsFocusSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<TeamsFocusSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<TeamsFocusSettings>): Promise<void> {
    try {
      await launchOrFocusApp(TEAMS_APP_CANDIDATES);
      await this.refresh(ev.action.id, ev.payload.settings);
    } catch (err) {
      streamDeck.logger.error("Failed to focus Microsoft Teams:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: TeamsFocusSettings): void {
    this.stopPolling(id);
    if (settings.showBadge === false) return;
    const intervalSec = Math.max(5, Number(settings.pollIntervalSec) || 10);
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

  private async refresh(id: string, settings: TeamsFocusSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const badge = settings.showBadge === false ? null : await getDockBadge(TEAMS_APP_CANDIDATES);
    const svg = renderKeySvg({
      icon: "teams",
      label: settings.label?.trim() || "Teams",
      sublabel: badge ? `${badge} unread` : "Focus App",
      accent: "#7B83EB",
      border: badge ? "#7B83EB" : "#1E293B",
      badge
    });
    await setImageIfChanged(inst, svg);
  }
}
