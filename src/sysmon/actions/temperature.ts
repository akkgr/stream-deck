import streamDeck, {
  action,
  type DidReceiveSettingsEvent,
  type KeyDownEvent,
  SingletonAction,
  type WillAppearEvent,
  type WillDisappearEvent
} from "@elgato/streamdeck";
import { clearCachedImage, renderMetricCardSvg, setImageIfChanged, tempColor } from "../render";
import { getTemperatureStats } from "../telemetry";

export type TempSensorMode = "cpu" | "max" | "gpu" | "battery";

export type TemperatureSettings = {
  sensor?: TempSensorMode;
  unit?: "C" | "F";
  pollIntervalSec?: number;
};

const SENSOR_TITLES: Record<TempSensorMode, string> = {
  cpu: "CPU TEMP",
  max: "PEAK DIE",
  gpu: "GPU TEMP",
  battery: "BATTERY"
};

@action({ UUID: "com.tasos.sysmon.temperature" })
export class TemperatureAction extends SingletonAction<TemperatureSettings> {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly settingsById = new Map<string, TemperatureSettings>();

  override async onWillAppear(ev: WillAppearEvent<TemperatureSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onWillDisappear(ev: WillDisappearEvent<TemperatureSettings>): Promise<void> {
    this.stopPolling(ev.action.id);
    this.settingsById.delete(ev.action.id);
    clearCachedImage(ev.action.id);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<TemperatureSettings>): Promise<void> {
    this.settingsById.set(ev.action.id, ev.payload.settings);
    await this.refresh(ev.action.id, ev.payload.settings);
    this.startPolling(ev.action.id, ev.payload.settings);
  }

  override async onKeyDown(ev: KeyDownEvent<TemperatureSettings>): Promise<void> {
    // Tapping toggles between °C and °F immediately and persists the preference
    const currentUnit = ev.payload.settings.unit === "F" ? "F" : "C";
    const nextUnit: "C" | "F" = currentUnit === "C" ? "F" : "C";
    const nextSettings: TemperatureSettings = {
      ...ev.payload.settings,
      unit: nextUnit
    };
    this.settingsById.set(ev.action.id, nextSettings);
    await ev.action.setSettings(nextSettings);
    await this.refresh(ev.action.id, nextSettings);
  }

  private startPolling(id: string, settings: TemperatureSettings): void {
    this.stopPolling(id);
    const intervalSec = Math.max(2, Number(settings.pollIntervalSec) || 3);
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

  private async refresh(id: string, settings: TemperatureSettings): Promise<void> {
    const inst = this.actions.find((a) => a.id === id);
    if (!inst || !inst.isKey()) return;

    const stats = await getTemperatureStats();
    const sensor: TempSensorMode = settings.sensor ?? "cpu";
    const unit = settings.unit === "F" ? "F" : "C";

    const rawC =
      sensor === "max"
        ? stats.maxC
        : sensor === "gpu"
          ? stats.gpuC
          : sensor === "battery"
            ? stats.batteryC
            : stats.cpuC;

    if (!stats.available || rawC === null) {
      await setImageIfChanged(
        inst,
        renderMetricCardSvg({
          title: SENSOR_TITLES[sensor] ?? "TEMP",
          valueText: "N/A",
          sublabel: "No sensor",
          percent: 0,
          color: "#64748B"
        })
      );
      return;
    }

    const displayVal = unit === "F" ? Math.round((rawC * 9) / 5 + 32) : Math.round(rawC);
    const peakVal =
      stats.maxC !== null
        ? unit === "F"
          ? `${Math.round((stats.maxC * 9) / 5 + 32)}°F`
          : `${Math.round(stats.maxC)}°C`
        : "";
    const barPct = Math.max(0, Math.min(100, Math.round(((rawC - 20) / 80) * 100)));

    const svg = renderMetricCardSvg({
      title: SENSOR_TITLES[sensor] ?? "TEMP",
      topRight: peakVal && sensor !== "max" ? `Max ${peakVal}` : `${stats.sensorCount}s`,
      valueText: `${displayVal}°${unit}`,
      sublabel: rawC >= 83 ? "Hot — throttling?" : rawC >= 68 ? "Warm" : "Normal",
      percent: barPct,
      color: tempColor(rawC)
    });
    await setImageIfChanged(inst, svg);
  }
}
