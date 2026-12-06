import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface CpuStats {
  percent: number;
  load1: number;
  cores: number;
}

export interface GpuStats {
  available: boolean;
  percent: number;
  rendererPercent: number;
  memoryGb: number | null;
}

export interface MemoryStats {
  percent: number;
  usedGb: number;
  totalGb: number;
  freeGb: number;
}

export interface DiskStats {
  mount: string;
  percent: number;
  usedGb: number;
  freeGb: number;
  totalGb: number;
}

export interface TempStats {
  available: boolean;
  cpuC: number | null;
  gpuC: number | null;
  maxC: number | null;
  avgC: number | null;
  batteryC: number | null;
  sensorCount: number;
}

interface NativeHelperOutput {
  cpuC?: number;
  gpuC?: number;
  maxC?: number;
  avgC?: number;
  batteryC?: number;
  sensorCount?: number;
  gpu?: {
    devicePct?: number;
    rendererPct?: number;
    tilerPct?: number;
    memBytes?: number;
  };
}

interface CacheEntry<T> {
  value?: T;
  expiresAt: number;
  inFlight?: Promise<T>;
}

const asyncCache = new Map<string, CacheEntry<unknown>>();

/**
 * Deduplicates concurrent calls and reuses recent telemetry samples within ttlMs.
 */
async function cachedAsync<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const entry = asyncCache.get(key) as CacheEntry<T> | undefined;
  if (entry) {
    if (entry.value !== undefined && now < entry.expiresAt) {
      return entry.value;
    }
    if (entry.inFlight) {
      return entry.inFlight;
    }
  }

  const promise = loader()
    .then((value) => {
      asyncCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .catch((err) => {
      asyncCache.delete(key);
      throw err;
    });

  asyncCache.set(key, { value: entry?.value, expiresAt: entry?.expiresAt ?? 0, inFlight: promise });
  return promise;
}

export function clearTelemetryCache(): void {
  asyncCache.clear();
  cachedCpu = null;
}

let prevCpuSample: { idle: number; total: number } | null = null;
let cachedCpu: { value: CpuStats; expiresAt: number } | null = null;

function sampleCpuTotals(): { idle: number; total: number } {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    const t = cpu.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total };
}

export function getCpuStats(): CpuStats {
  const now = Date.now();
  if (cachedCpu && now < cachedCpu.expiresAt) {
    return cachedCpu.value;
  }

  const cur = sampleCpuTotals();
  let percent = 0;
  if (prevCpuSample) {
    const totalDiff = cur.total - prevCpuSample.total;
    const idleDiff = cur.idle - prevCpuSample.idle;
    if (totalDiff > 0) {
      percent = Math.round(((totalDiff - idleDiff) / totalDiff) * 100);
    }
  }
  prevCpuSample = cur;

  const value: CpuStats = {
    percent: Math.max(0, Math.min(100, percent)),
    load1: Math.round(os.loadavg()[0] * 10) / 10,
    cores: os.cpus().length
  };
  cachedCpu = { value, expiresAt: now + 900 };
  return value;
}

function resolveAppleTempBinary(): string | null {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(currentDir, "apple-temp"),
    path.resolve(currentDir, "../../plugins/com.tasos.sysmon.sdPlugin/bin/apple-temp")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

async function readNativeTelemetry(): Promise<NativeHelperOutput | null> {
  return cachedAsync("native-iokit", 1500, async () => {
    const bin = resolveAppleTempBinary();
    if (!bin) return null;
    try {
      const { stdout } = await execFileAsync(bin, [], { timeout: 2500 });
      return JSON.parse(stdout) as NativeHelperOutput;
    } catch {
      return null;
    }
  });
}

export function parseGpuIoregOutput(stdout: string): GpuStats {
  const deviceMatch = stdout.match(/"Device Utilization %"\s*=\s*(\d+)/);
  const rendererMatch = stdout.match(/"Renderer Utilization %"\s*=\s*(\d+)/);
  const tilerMatch = stdout.match(/"Tiler Utilization %"\s*=\s*(\d+)/);
  const memMatch = stdout.match(/"In use system memory"\s*=\s*(\d+)/);

  if (!deviceMatch && !rendererMatch && !tilerMatch) {
    return { available: false, percent: 0, rendererPercent: 0, memoryGb: null };
  }

  const devicePct = deviceMatch ? Number.parseInt(deviceMatch[1], 10) : 0;
  const rendererPct = rendererMatch ? Number.parseInt(rendererMatch[1], 10) : devicePct;
  const tilerPct = tilerMatch ? Number.parseInt(tilerMatch[1], 10) : 0;
  const memBytes = memMatch ? Number.parseInt(memMatch[1], 10) : null;

  return {
    available: true,
    percent: Math.max(0, Math.min(100, deviceMatch ? devicePct : Math.max(rendererPct, tilerPct))),
    rendererPercent: Math.max(0, Math.min(100, rendererPct)),
    memoryGb: memBytes !== null && Number.isFinite(memBytes) ? Math.round((memBytes / 1024 ** 3) * 10) / 10 : null
  };
}

export async function getGpuStats(): Promise<GpuStats> {
  return cachedAsync("gpu", 1500, async () => {
    // 1. Fast path: reuse combined native IOKit call (zero extra subprocess!)
    const nativeData = await readNativeTelemetry();
    const g = nativeData?.gpu;
    if (g && (g.devicePct !== undefined || g.rendererPct !== undefined || g.tilerPct !== undefined)) {
      const dev = g.devicePct ?? Math.max(g.rendererPct ?? 0, g.tilerPct ?? 0);
      const ren = g.rendererPct ?? dev;
      const memGb =
        typeof g.memBytes === "number" && Number.isFinite(g.memBytes)
          ? Math.round((g.memBytes / 1024 ** 3) * 10) / 10
          : null;
      return {
        available: true,
        percent: Math.max(0, Math.min(100, Math.round(dev))),
        rendererPercent: Math.max(0, Math.min(100, Math.round(ren))),
        memoryGb: memGb
      };
    }

    // 2. Fallback: ioreg CLI
    try {
      const { stdout } = await execFileAsync(
        "/usr/sbin/ioreg",
        ["-r", "-c", "IOAccelerator", "-w", "0"],
        { timeout: 3000, maxBuffer: 1024 * 1024 * 4 }
      );
      return parseGpuIoregOutput(stdout);
    } catch {
      return { available: false, percent: 0, rendererPercent: 0, memoryGb: null };
    }
  });
}

export async function getMemoryStats(): Promise<MemoryStats> {
  return cachedAsync("memory", 1500, async () => {
    const totalBytes = os.totalmem();
    let usedBytes = totalBytes - os.freemem();

    try {
      const { stdout } = await execFileAsync("/usr/bin/vm_stat", [], { timeout: 2500 });
      const pageSizeMatch = stdout.match(/page size of (\d+) bytes/i);
      const pageSize = pageSizeMatch ? Number.parseInt(pageSizeMatch[1], 10) : 16384;
      const getPages = (label: string): number => {
        const m = stdout.match(new RegExp(`${label}:\\s+(\\d+)\\.`, "i"));
        return m ? Number.parseInt(m[1], 10) : 0;
      };
      const active = getPages("Pages active");
      const wired = getPages("Pages wired down");
      const compressed = getPages("Pages occupied by compressor");
      const computed = (active + wired + compressed) * pageSize;
      if (computed > 0 && computed <= totalBytes) {
        usedBytes = computed;
      }
    } catch {
      // Fallback to os.freemem()
    }

    const totalGb = Math.round((totalBytes / 1024 ** 3) * 10) / 10;
    const usedGb = Math.round((usedBytes / 1024 ** 3) * 10) / 10;
    const freeGb = Math.max(0, Math.round((totalGb - usedGb) * 10) / 10);
    const percent = Math.max(0, Math.min(100, Math.round((usedBytes / totalBytes) * 100)));

    return { percent, usedGb, totalGb, freeGb };
  });
}

export function parseDfOutput(stdout: string, mount: string): DiskStats | null {
  const lines = stdout.trim().split("\n");
  if (lines.length < 2) return null;
  const parts = lines[lines.length - 1].trim().split(/\s+/);
  if (parts.length < 5) return null;

  const totalKb = Number.parseInt(parts[1], 10);
  const availKb = Number.parseInt(parts[3], 10);
  if (!Number.isFinite(totalKb) || !Number.isFinite(availKb) || totalKb <= 0) {
    return null;
  }

  const usedKb = Math.max(0, totalKb - availKb);
  const totalGb = Math.round((totalKb / (1024 * 1024)) * 10) / 10;
  const usedGb = Math.round((usedKb / (1024 * 1024)) * 10) / 10;
  const freeGb = Math.round((availKb / (1024 * 1024)) * 10) / 10;
  const percent = Math.max(0, Math.min(100, Math.round((usedKb / totalKb) * 100)));

  return { mount, percent, usedGb, freeGb, totalGb };
}

export async function getDiskStats(customMount?: string): Promise<DiskStats> {
  const requested = customMount?.trim();
  const targetMount =
    requested && fs.existsSync(requested)
      ? requested
      : fs.existsSync("/System/Volumes/Data")
        ? "/System/Volumes/Data"
        : "/";

  return cachedAsync(`disk:${targetMount}`, 5000, async () => {
    try {
      const { stdout } = await execFileAsync("/bin/df", ["-k", targetMount], { timeout: 2500 });
      const parsed = parseDfOutput(stdout, targetMount);
      if (parsed) return parsed;
    } catch {
      // Fall through to zero stats
    }
    return { mount: targetMount, percent: 0, usedGb: 0, freeGb: 0, totalGb: 0 };
  });
}

export async function getTemperatureStats(): Promise<TempStats> {
  return cachedAsync("temp", 1500, async () => {
    const data = await readNativeTelemetry();
    if (data && (data.sensorCount ?? 0) > 0) {
      const round1 = (v: number | undefined): number | null =>
        typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;
      return {
        available: true,
        cpuC: round1(data.cpuC),
        gpuC: round1(data.gpuC ?? data.avgC),
        maxC: round1(data.maxC),
        avgC: round1(data.avgC),
        batteryC: round1(data.batteryC),
        sensorCount: data.sensorCount ?? 0
      };
    }

    // Fallback: AppleSmartBattery temperature via ioreg (centi-Celsius)
    try {
      const { stdout } = await execFileAsync(
        "/usr/sbin/ioreg",
        ["-r", "-c", "AppleSmartBattery", "-w", "0"],
        { timeout: 2500 }
      );
      const m = stdout.match(/"Temperature"\s*=\s*(\d+)/);
      if (m) {
        const c = Math.round((Number.parseInt(m[1], 10) / 100) * 10) / 10;
        if (c > 5 && c < 110) {
          return { available: true, cpuC: c, gpuC: c, maxC: c, avgC: c, batteryC: c, sensorCount: 1 };
        }
      }
    } catch {
      // Ignore
    }

    return { available: false, cpuC: null, gpuC: null, maxC: null, avgC: null, batteryC: null, sensorCount: 0 };
  });
}
