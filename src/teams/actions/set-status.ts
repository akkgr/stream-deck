import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { escapeAppleScript, findInstalledApp, getFrontmostAppName, runAppleScript } from "../../shared/macos";
import { renderKeySvg, svgToDataUri } from "../../shared/svg";
import { TEAMS_APP_CANDIDATES } from "./focus";

export type TeamsStatusKind = "available" | "busy" | "dnd" | "brb" | "away";

export type TeamsSetStatusSettings = {
  status?: TeamsStatusKind;
  label?: string;
  returnToPreviousApp?: boolean;
};

const STATUS_META: Record<TeamsStatusKind, { slashCmd: string; label: string; color: string }> = {
  available: { slashCmd: "/available", label: "Available", color: "#10B981" },
  busy: { slashCmd: "/busy", label: "Busy", color: "#EF4444" },
  dnd: { slashCmd: "/dnd", label: "Do Not Disturb", color: "#DC2626" },
  brb: { slashCmd: "/brb", label: "Be Right Back", color: "#F59E0B" },
  away: { slashCmd: "/away", label: "Away", color: "#EAB308" }
};

@action({ UUID: "com.tasos.teams.set-status" })
export class TeamsSetStatusAction extends SingletonAction<TeamsSetStatusSettings> {
  override async onWillAppear(ev: WillAppearEvent<TeamsSetStatusSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<TeamsSetStatusSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<TeamsSetStatusSettings>): Promise<void> {
    const status: TeamsStatusKind = ev.payload.settings.status ?? "dnd";
    const meta = STATUS_META[status] ?? STATUS_META.dnd;
    const returnBack = ev.payload.settings.returnToPreviousApp !== false;

    try {
      const previousApp = returnBack ? await getFrontmostAppName() : null;
      const teamsApp = findInstalledApp(TEAMS_APP_CANDIDATES) ?? TEAMS_APP_CANDIDATES[0];

      const script = `
        tell application "${escapeAppleScript(teamsApp)}" to activate
        delay 0.2
        tell application "System Events"
          keystroke "e" using {command down}
          delay 0.15
          keystroke "${meta.slashCmd}"
          delay 0.25
          key code 36
        end tell
      `;
      await runAppleScript(script, 6000);

      if (previousApp && !previousApp.toLowerCase().includes("teams")) {
        await runAppleScript(
          `delay 0.15\ntell application "${escapeAppleScript(previousApp)}" to activate`,
          3000
        ).catch(() => {});
      }
      await ev.action.showOk();
    } catch (err) {
      streamDeck.logger.error(`Teams status "${status}" failed:`, err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<TeamsSetStatusSettings>["action"],
    settings: TeamsSetStatusSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const status: TeamsStatusKind = settings.status ?? "dnd";
    const meta = STATUS_META[status] ?? STATUS_META.dnd;
    const svg = renderKeySvg({
      icon: "status",
      label: settings.label?.trim() || meta.label,
      sublabel: "Teams Status",
      accent: meta.color,
      statusDot: meta.color
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
