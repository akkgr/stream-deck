import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { renderKeySvg, svgToDataUri } from "../../shared/svg";
import { resolveSlackToken, saveGlobalSlackTokenIfPresent, slackApi } from "../api";

export type SlackStatusSettings = {
  label?: string;
  statusText?: string;
  statusEmoji?: string;
  durationMinutes?: number;
  dndMinutes?: number;
  accentColor?: string;
  slackToken?: string;
};

@action({ UUID: "com.tasos.slack.status" })
export class SlackStatusAction extends SingletonAction<SlackStatusSettings> {
  override async onWillAppear(ev: WillAppearEvent<SlackStatusSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<SlackStatusSettings>): Promise<void> {
    await saveGlobalSlackTokenIfPresent(ev.payload.settings.slackToken);
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<SlackStatusSettings>): Promise<void> {
    const s = ev.payload.settings;
    const token = await resolveSlackToken(s.slackToken);
    if (!token) {
      await this.render(ev.action, s, "Set Token");
      await ev.action.showAlert();
      return;
    }

    const statusText = s.statusText?.trim() ?? "";
    const statusEmoji = s.statusEmoji?.trim() ?? "";
    const durationMinutes = Number(s.durationMinutes) || 0;
    const expiration = durationMinutes > 0 ? Math.floor(Date.now() / 1000) + durationMinutes * 60 : 0;

    try {
      await slackApi("users.profile.set", token, {
        profile: {
          status_text: statusText,
          status_emoji: statusEmoji,
          status_expiration: expiration
        }
      });

      const dndMinutes = Number(s.dndMinutes) || 0;
      if (dndMinutes > 0) {
        await slackApi(`dnd.setSnooze?num_minutes=${Math.round(dndMinutes)}`, token);
      } else if (!statusText && !statusEmoji) {
        await slackApi("dnd.endSnooze", token).catch(() => {});
      }

      await this.render(ev.action, s, statusText ? "Active" : "Cleared", true);
      await ev.action.showOk();
    } catch (err) {
      streamDeck.logger.error("Slack status preset failed:", err);
      await this.render(ev.action, s, "API Error");
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<SlackStatusSettings>["action"],
    settings: SlackStatusSettings,
    sublabelOverride?: string,
    active = false
  ): Promise<void> {
    if (!inst.isKey()) return;
    const accent = settings.accentColor?.trim() || "#E01E5A";
    const svg = renderKeySvg({
      icon: "slack",
      label: settings.label?.trim() || (settings.statusText ? settings.statusText : "Clear Status"),
      sublabel: sublabelOverride ?? (settings.statusText ? "Slack Status" : "Clear Status"),
      accent,
      statusDot: active ? "#10B981" : undefined,
      border: active ? "#10B981" : "#1E293B"
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
