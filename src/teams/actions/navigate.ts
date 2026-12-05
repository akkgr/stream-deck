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

export type TeamsSection = "activity" | "chat" | "teams" | "calendar" | "calls" | "new-chat";

export type TeamsNavigateSettings = {
  section?: TeamsSection;
  label?: string;
};

const SECTION_META: Record<
  TeamsSection,
  { key: string; modifiers: string[]; label: string; icon: CommsIcon; accent: string }
> = {
  activity: { key: "1", modifiers: ["command"], label: "Activity", icon: "bell", accent: "#7B83EB" },
  chat: { key: "2", modifiers: ["command"], label: "Chat", icon: "chat", accent: "#7B83EB" },
  teams: { key: "3", modifiers: ["command"], label: "Teams", icon: "teams", accent: "#6366F1" },
  calendar: { key: "4", modifiers: ["command"], label: "Calendar", icon: "calendar", accent: "#818CF8" },
  calls: { key: "5", modifiers: ["command"], label: "Calls", icon: "phone-on", accent: "#10B981" },
  "new-chat": { key: "n", modifiers: ["command"], label: "New Chat", icon: "chat", accent: "#38BDF8" }
};

@action({ UUID: "com.tasos.teams.navigate" })
export class TeamsNavigateAction extends SingletonAction<TeamsNavigateSettings> {
  override async onWillAppear(ev: WillAppearEvent<TeamsNavigateSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<TeamsNavigateSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<TeamsNavigateSettings>): Promise<void> {
    const section: TeamsSection = ev.payload.settings.section ?? "chat";
    const meta = SECTION_META[section] ?? SECTION_META.chat;
    try {
      await sendAppShortcut(TEAMS_APP_CANDIDATES, meta.key, meta.modifiers, {
        returnToPreviousApp: false
      });
    } catch (err) {
      streamDeck.logger.error(`Teams navigate "${section}" failed:`, err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<TeamsNavigateSettings>["action"],
    settings: TeamsNavigateSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const section: TeamsSection = settings.section ?? "chat";
    const meta = SECTION_META[section] ?? SECTION_META.chat;
    const svg = renderKeySvg({
      icon: meta.icon,
      label: settings.label?.trim() || meta.label,
      sublabel: "Teams",
      accent: meta.accent
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
