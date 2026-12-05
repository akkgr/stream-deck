import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { openUrl, sendAppShortcut } from "../../shared/macos";
import { type CommsIcon, renderKeySvg, svgToDataUri } from "../../shared/svg";

export type SlackOpenMode = "unreads" | "quick-switcher" | "huddle" | "deep-link";

export type SlackOpenSettings = {
  mode?: SlackOpenMode;
  label?: string;
  deepLink?: string;
};

const MODE_META: Record<SlackOpenMode, { label: string; sublabel: string; icon: CommsIcon; accent: string }> = {
  unreads: { label: "All Unreads", sublabel: "Slack", icon: "bell", accent: "#E01E5A" },
  "quick-switcher": { label: "Quick Jump", sublabel: "Cmd+K", icon: "search", accent: "#36C5F0" },
  huddle: { label: "Huddle", sublabel: "Toggle", icon: "huddle", accent: "#2EB67D" },
  "deep-link": { label: "Channel", sublabel: "Slack Link", icon: "hash", accent: "#ECB22E" }
};

@action({ UUID: "com.tasos.slack.open" })
export class SlackOpenAction extends SingletonAction<SlackOpenSettings> {
  override async onWillAppear(ev: WillAppearEvent<SlackOpenSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<SlackOpenSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<SlackOpenSettings>): Promise<void> {
    const mode: SlackOpenMode = ev.payload.settings.mode ?? "unreads";
    try {
      switch (mode) {
        case "unreads":
          await sendAppShortcut(["Slack"], "a", ["command", "shift"]);
          break;
        case "quick-switcher":
          await sendAppShortcut(["Slack"], "k", ["command"]);
          break;
        case "huddle":
          await sendAppShortcut(["Slack"], "h", ["command", "shift"]);
          break;
        case "deep-link": {
          const link = ev.payload.settings.deepLink?.trim();
          if (!link) throw new Error("No Slack deep link configured");
          await openUrl(link);
          break;
        }
      }
    } catch (err) {
      streamDeck.logger.error(`Slack quick action "${mode}" failed:`, err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<SlackOpenSettings>["action"],
    settings: SlackOpenSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const mode: SlackOpenMode = settings.mode ?? "unreads";
    const meta = MODE_META[mode] ?? MODE_META.unreads;
    const svg = renderKeySvg({
      icon: meta.icon,
      label: settings.label?.trim() || meta.label,
      sublabel: meta.sublabel,
      accent: meta.accent
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
