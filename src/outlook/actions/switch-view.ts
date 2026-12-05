import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent
} from "@elgato/streamdeck";
import { sendAppShortcut } from "../../shared/macos";
import { type CommsIcon, renderKeySvg, svgToDataUri } from "../../shared/svg";

export type OutlookViewKind = "mail" | "calendar" | "people" | "tasks";

export type OutlookSwitchViewSettings = {
  view?: OutlookViewKind;
  label?: string;
};

const VIEW_META: Record<OutlookViewKind, { key: string; label: string; icon: CommsIcon; accent: string }> = {
  mail: { key: "1", label: "Mail", icon: "outlook", accent: "#0078D4" },
  calendar: { key: "2", label: "Calendar", icon: "calendar", accent: "#0EA5E9" },
  people: { key: "3", label: "Contacts", icon: "people", accent: "#38BDF8" },
  tasks: { key: "4", label: "To Do", icon: "tasks", accent: "#2563EB" }
};

@action({ UUID: "com.tasos.outlook.switch-view" })
export class OutlookSwitchViewAction extends SingletonAction<OutlookSwitchViewSettings> {
  override async onWillAppear(ev: WillAppearEvent<OutlookSwitchViewSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<OutlookSwitchViewSettings>): Promise<void> {
    await this.render(ev.action, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<OutlookSwitchViewSettings>): Promise<void> {
    const view: OutlookViewKind = ev.payload.settings.view ?? "calendar";
    const meta = VIEW_META[view] ?? VIEW_META.calendar;
    try {
      await sendAppShortcut(["Microsoft Outlook"], meta.key, ["command"]);
    } catch (err) {
      streamDeck.logger.error(`Outlook switch view "${view}" failed:`, err);
      await ev.action.showAlert();
    }
  }

  private async render(
    inst: WillAppearEvent<OutlookSwitchViewSettings>["action"],
    settings: OutlookSwitchViewSettings
  ): Promise<void> {
    if (!inst.isKey()) return;
    const view: OutlookViewKind = settings.view ?? "calendar";
    const meta = VIEW_META[view] ?? VIEW_META.calendar;
    const svg = renderKeySvg({
      icon: meta.icon,
      label: settings.label?.trim() || meta.label,
      sublabel: "Outlook",
      accent: meta.accent
    });
    await inst.setImage(svgToDataUri(svg));
  }
}
