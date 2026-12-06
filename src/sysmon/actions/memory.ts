import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { launchOrFocusApp } from "../../shared/macos";
import { clearCachedImage, levelColor, renderMetricCardSvg, setImageIfChanged } from "../render";
import { getMemoryStats } from "../telemetry";

export type MemorySettings = {
  pollIntervalSec?: number;
  showSparkline?: boolean;
};

@action({ UUID: "com.tasos.sysmon.memory" })
export class MemoryAction extends SingletonAction<MemorySettings> {
  private timer: NodeJS.Timeout | null = null;
  private readonly history: number[] = [];
  private showSparkline = false;

  override async onWillAppear(ev: WillAppearEvent<MemorySettings>): Promise<void> {
    this.showSparkline = Boolean(ev.payload.settings.showSparkline);
    await this.pollAndRenderAll();
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
  }

  override async onWillDisappear(ev: WillDisappearEvent<MemorySettings>): Promise<void> {
    clearCachedImage(ev.action.id);
    if (this.actions.length === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<MemorySettings>): Promise<void> {
    this.showSparkline = Boolean(ev.payload.settings.showSparkline);
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
    await this.pollAndRenderAll();
  }

  override async onKeyDown(ev: KeyDownEvent<MemorySettings>): Promise<void> {
    try {
      await launchOrFocusApp(["Activity Monitor"]);
    } catch (err) {
      streamDeck.logger.error("Failed to open Activity Monitor:", err);
      await ev.action.showAlert();
    }
  }

  private ensurePolling(intervalSec?: number): void {
    const ms = Math.max(2, Number(intervalSec) || 3) * 1000;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => void this.pollAndRenderAll(), ms);
  }

  private async pollAndRenderAll(): Promise<void> {
    const stats = await getMemoryStats();
    this.history.push(stats.percent);
    if (this.history.length > 14) this.history.shift();

    const svg = renderMetricCardSvg({
      title: "MEMORY",
      topRight: `${stats.freeGb}G free`,
      valueText: `${stats.percent}%`,
      sublabel: `${stats.usedGb} / ${Math.round(stats.totalGb)} GB`,
      percent: stats.percent,
      color: levelColor(stats.percent, 65, 85, "#10B981"),
      history: this.showSparkline ? this.history : undefined
    });
    for (const inst of this.actions) {
      await setImageIfChanged(inst, svg);
    }
  }
}
