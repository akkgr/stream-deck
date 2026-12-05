import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { sendAppShortcut } from "../../shared/macos";
import { type CommsIcon, renderKeySvg, svgToDataUri } from "../../shared/svg";
import { TEAMS_APP_CANDIDATES } from "./focus";

export type TeamsCallCommand = "mute" | "camera" | "raise-hand" | "blur" | "accept-call" | "leave";

export type TeamsCallControlSettings = {
  command?: TeamsCallCommand;
  label?: string;
  returnToPreviousApp?: boolean;
};

const CALL_META: Record<
  TeamsCallCommand,
  { key: string; modifiers: string[]; defaultLabel: string; icon: CommsIcon; accent: string; border: string }
> = {
  mute: {
    key: "m",
    modifiers: ["command", "shift"],
    defaultLabel: "Mute Mic",
    icon: "mic-off",
    accent: "#7B83EB",
    border: "#312E81"
  },
  camera: {
    key: "o",
    modifiers: ["command", "shift"],
    defaultLabel: "Camera",
    icon: "camera",
    accent: "#7B83EB",
    border: "#312E81"
  },
  "raise-hand": {
    key: "k",
    modifiers: ["command", "shift"],
    defaultLabel: "Raise Hand",
    icon: "hand",
    accent: "#F59E0B",
    border: "#78350F"
  },
  blur: {
    key: "p",
    modifiers: ["command", "shift"],
    defaultLabel: "Blur BG",
    icon: "blur",
    accent: "#38BDF8",
    border: "#1E3A8A"
  },
  "accept-call": {
    key: "s",
    modifiers: ["command", "shift"],
    defaultLabel: "Accept",
    icon: "phone-on",
    accent: "#10B981",
    border: "#065F46"
  },
  leave: {
    key: "h",
    modifiers: ["command", "shift"],
    defaultLabel: "Leave Call",
    icon: "phone-off",
    accent: "#EF4444",
    border: "#7F1D1D"
  }
};

@action({ UUID: "com.tasos.teams.call-control" })
export class TeamsCallControlAction extends SingletonAction<TeamsCallControlSettings> {
  override async onWillAppear(ev: WillAppearEvent<TeamsCallControlSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<TeamsCallControlSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<TeamsCallControlSettings>): Promise<void> {
    const cmd: TeamsCallCommand = ev.payload.settings.command ?? "mute";
    const meta = CALL_META[cmd] ?? CALL_META.mute;
    const returnBack = cmd === "leave" ? false : ev.payload.settings.returnToPreviousApp !== false;

    try {
      await sendAppShortcut(TEAMS_APP_CANDIDATES, meta.key, meta.modifiers, {
        returnToPreviousApp: returnBack
      });
      await ev.action.showOk();
    } catch (err) {
      streamDeck.logger.error(`Teams call control "${cmd}" failed:`, err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<TeamsCallControlSettings>["action"],
    settings: TeamsCallControlSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const cmd: TeamsCallCommand = settings.command ?? "mute";
    const meta = CALL_META[cmd] ?? CALL_META.mute;
    const svg = renderKeySvg({
      icon: meta.icon,
      label: settings.label?.trim() || meta.defaultLabel,
      sublabel: "Teams",
      accent: meta.accent,
      border: meta.border
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
