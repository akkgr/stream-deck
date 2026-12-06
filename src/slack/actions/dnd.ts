import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { clearCachedImage, renderKeySvg, setImageIfChanged } from "../../shared/svg";
import { resolveSlackToken, saveGlobalSlackTokenIfPresent, slackApi } from "../api";

export type SlackDndSettings = {
  snoozeMinutes?: number;
  pollIntervalSec?: number;
  slackToken?: string;
};

type DndInfoResponse = {
  ok?: boolean;
  error?: string;
  snooze_enabled?: boolean;
  snooze_remaining?: number;
};

@action({ UUID: "com.tasos.slack.dnd" })
export class SlackDndAction extends SingletonAction<SlackDndSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, SlackDndSettings>();
  private readonly snoozedById = new Map<string, boolean>();

  override async onWillAppear(ev: WillAppearEvent<SlackDndSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<SlackDndSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    this.snoozedById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<SlackDndSettings>): Promise<void> {
    await saveGlobalSlackTokenIfPresent(ev.payload.settings.slackToken);
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<SlackDndSettings>): Promise<void> {
    const s = ev.payload.settings;
    const token = await resolveSlackToken(s.slackToken);
    if (!token) {
      await ev.action.showAlert();
      return;
    }

    try {
      const currentlySnoozed = this.snoozedById.get(ev.action.id) ?? false;
      if (currentlySnoozed) {
        await slackApi("dnd.endSnooze", token);
      } else {
        const mins = Math.max(5, Number(s.snoozeMinutes) || 60);
        await slackApi(`dnd.setSnooze?num_minutes=${Math.round(mins)}`, token);
      }
      await this.refresh(ev.action.id, s);
    } catch (err) {
      streamDeck.logger.error("Slack DND toggle failed:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: SlackDndSettings): void {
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

  private async refresh(id: string, settings: SlackDndSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const token = await resolveSlackToken(settings.slackToken);
    if (!token) {
      await setImageIfChanged(
        inst,
        renderKeySvg({
          icon: "moon",
          label: "Slack DND",
          sublabel: "Set Token",
          accent: "#64748B",
          dimIcon: true
        })
      );
      return;
    }

    try {
      const info = await slackApi<DndInfoResponse>("dnd.info", token);
      const snoozed = Boolean(info.snooze_enabled);
      this.snoozedById.set(id, snoozed);
      const remMin = info.snooze_remaining ? Math.max(1, Math.ceil(info.snooze_remaining / 60)) : 0;

      const svg = renderKeySvg({
        icon: "moon",
        label: snoozed ? "DND ON" : "DND OFF",
        sublabel: snoozed ? `${remMin}m left` : "Notifs active",
        accent: snoozed ? "#A855F7" : "#64748B",
        bg: snoozed ? "#1E1033" : "#0F172A",
        border: snoozed ? "#A855F7" : "#1E293B",
        statusDot: snoozed ? "#A855F7" : "#10B981",
        dimIcon: !snoozed
      });
      await setImageIfChanged(inst, svg);
    } catch (err) {
      streamDeck.logger.warn("Slack dnd.info failed:", err);
    }
  }
}
