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

export type SlackFocusSettings = {
  label?: string;
  showBadge?: boolean;
  pollIntervalSec?: number;
};

@action({ UUID: "com.tasos.slack.focus" })
export class SlackFocusAction extends SingletonAction<SlackFocusSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, SlackFocusSettings>();

  override async onWillAppear(ev: WillAppearEvent<SlackFocusSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<SlackFocusSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<SlackFocusSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<SlackFocusSettings>): Promise<void> {
    try {
      await launchOrFocusApp(["Slack"]);
      await this.refresh(ev.action.id, ev.payload.settings);
    } catch (err) {
      streamDeck.logger.error("Failed to focus Slack:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: SlackFocusSettings): void {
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

  private async refresh(id: string, settings: SlackFocusSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const badge = settings.showBadge === false ? null : await getDockBadge(["Slack"]);
    const svg = renderKeySvg({
      icon: "slack",
      label: settings.label?.trim() || "Slack",
      sublabel: badge ? `${badge} unread` : "Focus App",
      accent: "#E01E5A",
      border: badge ? "#E01E5A" : "#1E293B",
      badge
    });
    await setImageIfChanged(inst, svg);
  }
}
