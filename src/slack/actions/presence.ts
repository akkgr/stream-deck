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

export type SlackPresenceSettings = {
  pollIntervalSec?: number;
  slackToken?: string;
};

type PresenceResponse = {
  ok?: boolean;
  error?: string;
  presence?: "active" | "away";
};

@action({ UUID: "com.tasos.slack.presence" })
export class SlackPresenceAction extends SingletonAction<SlackPresenceSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, SlackPresenceSettings>();
  private readonly presenceById = new Map<string, "active" | "away">();

  override async onWillAppear(ev: WillAppearEvent<SlackPresenceSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<SlackPresenceSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    this.presenceById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<SlackPresenceSettings>): Promise<void> {
    await saveGlobalSlackTokenIfPresent(ev.payload.settings.slackToken);
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<SlackPresenceSettings>): Promise<void> {
    const s = ev.payload.settings;
    const token = await resolveSlackToken(s.slackToken);
    if (!token) {
      await ev.action.showAlert();
      return;
    }

    try {
      const current = this.presenceById.get(ev.action.id) ?? "active";
      const next = current === "active" ? "away" : "auto";
      await slackApi(`users.setPresence?presence=${next}`, token);
      await this.refresh(ev.action.id, s);
    } catch (err) {
      streamDeck.logger.error("Slack presence toggle failed:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: SlackPresenceSettings): void {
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

  private async refresh(id: string, settings: SlackPresenceSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const token = await resolveSlackToken(settings.slackToken);
    if (!token) {
      await setImageIfChanged(
        inst,
        renderKeySvg({
          icon: "presence",
          label: "Presence",
          sublabel: "Set Token",
          accent: "#64748B",
          dimIcon: true
        })
      );
      return;
    }

    try {
      const info = await slackApi<PresenceResponse>("users.getPresence", token);
      const isActive = info.presence === "active";
      this.presenceById.set(id, isActive ? "active" : "away");

      const svg = renderKeySvg({
        icon: "presence",
        label: isActive ? "Active" : "Away",
        sublabel: "Slack",
        accent: isActive ? "#2EB67D" : "#94A3B8",
        bg: isActive ? "#07211A" : "#0F172A",
        border: isActive ? "#2EB67D" : "#1E293B",
        statusDot: isActive ? "#2EB67D" : "#64748B",
        dimIcon: !isActive
      });
      await setImageIfChanged(inst, svg);
    } catch (err) {
      streamDeck.logger.warn("Slack users.getPresence failed:", err);
    }
  }
}
