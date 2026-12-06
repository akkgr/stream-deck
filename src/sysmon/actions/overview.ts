import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { launchOrFocusApp } from "../../shared/macos";
import { clearCachedImage, renderOverviewSvg, setImageIfChanged } from "../render";
import { getCpuStats, getGpuStats, getMemoryStats, getTemperatureStats } from "../telemetry";

export type OverviewSettings = {
  unit?: "C" | "F";
  pollIntervalSec?: number;
};

@action({ UUID: "com.tasos.sysmon.overview" })
export class OverviewAction extends SingletonAction<OverviewSettings> {
  private timer: NodeJS.Timeout | null = null;
  private unit: "C" | "F" = "C";

  override async onWillAppear(ev: WillAppearEvent<OverviewSettings>): Promise<void> {
    this.unit = ev.payload.settings.unit === "F" ? "F" : "C";
    await this.pollAndRenderAll();
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
  }

  override async onWillDisappear(ev: WillDisappearEvent<OverviewSettings>): Promise<void> {
    clearCachedImage(ev.action.id);
    if (this.actions.length === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<OverviewSettings>): Promise<void> {
    this.unit = ev.payload.settings.unit === "F" ? "F" : "C";
    this.ensurePolling(ev.payload.settings.pollIntervalSec);
    await this.pollAndRenderAll();
  }

  override async onKeyDown(ev: KeyDownEvent<OverviewSettings>): Promise<void> {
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
    const cpu = getCpuStats();
    const [gpu, mem, temp] = await Promise.all([
      getGpuStats(),
      getMemoryStats(),
      getTemperatureStats()
    ]);

    const svg = renderOverviewSvg({
      cpuPercent: cpu.percent,
      gpuPercent: gpu.available ? gpu.percent : null,
      ramPercent: mem.percent,
      tempC: temp.available ? temp.cpuC : null,
      unit: this.unit
    });
    for (const inst of this.actions) {
      await setImageIfChanged(inst, svg);
    }
  }
}
