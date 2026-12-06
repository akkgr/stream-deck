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
import { getGpuStats } from "../telemetry";

export type GpuSettings = {
  pollIntervalSec?: number;
  showSparkline?: boolean;
};

@action({ UUID: "com.tasos.sysmon.gpu" })
export class GpuAction extends SingletonAction<GpuSettings> {
  private timer: NodeJS.Timeout | null = null;
  private readonly history: number[] = [];
  private showSparkline = true;

  override async onWillAppear(ev: WillAppearEvent<GpuSettings>): Promise<void> {
    this.showSparkline = ev.payload.settings.showSparkline !== false;
    await this.pollAndRenderAll();
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
  }

  override async onWillDisappear(ev: WillDisappearEvent<GpuSettings>): Promise<void> {
    clearCachedImage(ev.action.id);
    if (this.actions.length === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<GpuSettings>): Promise<void> {
    this.showSparkline = ev.payload.settings.showSparkline !== false;
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
    await this.pollAndRenderAll();
  }

  override async onKeyDown(ev: KeyDownEvent<GpuSettings>): Promise<void> {
    try {
      await launchOrFocusApp(["Activity Monitor"]);
    } catch (err) {
      streamDeck.logger.error("Failed to open Activity Monitor:", err);
      await ev.action.showAlert();
    }
  }

  private ensurePolling(intervalSec?: number): void {
    const ms = Math.max(1, Number(intervalSec) || 2) * 1000;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => void this.pollAndRenderAll(), ms);
  }

  private async pollAndRenderAll(): Promise<void> {
    const stats = await getGpuStats();
    if (stats.available) {
      this.history.push(stats.percent);
      if (this.history.length > 14) this.history.shift();
    }

    const svg = renderMetricCardSvg({
      title: "GPU",
      topRight: stats.available && stats.rendererPercent > 0 ? `R ${stats.rendererPercent}%` : undefined,
      valueText: stats.available ? `${stats.percent}%` : "N/A",
      sublabel:
        stats.memoryGb !== null
          ? `VRAM ${stats.memoryGb} GB`
          : stats.available
            ? "Apple GPU"
            : "Unavailable",
      percent: stats.percent,
      color: stats.available ? levelColor(stats.percent, 55, 80, "#A855F7") : "#64748B",
      history: this.showSparkline && stats.available ? this.history : undefined
    });
    for (const inst of this.actions) {
      await setImageIfChanged(inst, svg);
    }
  }
}
