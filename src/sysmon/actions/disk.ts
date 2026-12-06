import path from "node:path";
import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { launchOrFocusApp, openUrl } from "../../shared/macos";
import { clearCachedImage, levelColor, renderMetricCardSvg, setImageIfChanged } from "../render";
import { getDiskStats } from "../telemetry";

export type DiskSettings = {
  mountPath?: string;
  label?: string;
  onPress?: "disk-utility" | "finder";
  pollIntervalSec?: number;
};

@action({ UUID: "com.tasos.sysmon.disk" })
export class DiskAction extends SingletonAction<DiskSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, DiskSettings>();

  override async onWillAppear(ev: WillAppearEvent<DiskSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<DiskSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<DiskSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<DiskSettings>): Promise<void> {
    const s = ev.payload.settings;
    try {
      if (s.onPress === "finder") {
        const target = s.mountPath?.trim() || "/";
        await openUrl(target);
      } else {
        await launchOrFocusApp(["Disk Utility"]);
      }
      await this.refresh(ev.action.id, s);
    } catch (err) {
      streamDeck.logger.error("Disk action press failed:", err);
      await ev.action.showAlert();
    }
  }

  private startPolling(id: string, settings: DiskSettings): void {
    this.stopPolling(id);
    const intervalSec = Math.max(10, Number(settings.pollIntervalSec) || 30);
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

  private async refresh(id: string, settings: DiskSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const stats = await getDiskStats(settings.mountPath);
    const title =
      settings.label?.trim() ||
      (settings.mountPath?.trim() ? path.basename(settings.mountPath.trim()) || "DISK" : "DISK");

    const svg = renderMetricCardSvg({
      title: title.toUpperCase().slice(0, 8),
      topRight: `${Math.round(stats.totalGb)}G`,
      valueText: `${stats.percent}%`,
      sublabel: `${Math.round(stats.freeGb)} GB free`,
      percent: stats.percent,
      color: levelColor(stats.percent, 75, 90, "#0EA5E9")
    });
    await setImageIfChanged(inst, svg);
  }
}
