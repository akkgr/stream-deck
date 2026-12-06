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
import { getCpuStats } from "../telemetry";

export type CpuSettings = {
  pollIntervalSec?: number;
  showSparkline?: boolean;
};

@action({ UUID: "com.tasos.sysmon.cpu" })
export class CpuAction extends SingletonAction<CpuSettings> {
  private timer: NodeJS.Timeout | null = null;
  private readonly history: number[] = [];
  private showSparkline = true;

  override async onWillAppear(ev: WillAppearEvent<CpuSettings>): Promise<void> {
    this.showSparkline = ev.payload.settings.showSparkline !== false;
    await this.pollAndRenderAll();
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
  }

  override async onWillDisappear(ev: WillDisappearEvent<CpuSettings>): Promise<void> {
    clearCachedImage(ev.action.id);
    if (this.actions.length === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<CpuSettings>): Promise<void> {
    this.showSparkline = ev.payload.settings.showSparkline !== false;
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
    await this.pollAndRenderAll();
  }

  override async onKeyDown(ev: KeyDownEvent<CpuSettings>): Promise<void> {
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
    const stats = getCpuStats();
    this.history.push(stats.percent);
    if (this.history.length > 14) this.history.shift();

    const svg = renderMetricCardSvg({
      title: "CPU",
      topRight: `${stats.cores}c`,
      valueText: `${stats.percent}%`,
      sublabel: `Load ${stats.load1.toFixed(1)}`,
      percent: stats.percent,
      color: levelColor(stats.percent, 55, 80, "#38BDF8"),
      history: this.showSparkline ? this.history : undefined
    });
    for (const inst of this.actions) {
      await setImageIfChanged(inst, svg);
    }
  }
}
