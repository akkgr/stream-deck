import { clearCachedImage, setImageIfChanged, svgToDataUri } from "../shared/svg.js";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function levelColor(percent: number, warn = 60, crit = 85, cool = "#38BDF8"): string {
  if (percent >= crit) return "#EF4444";
  if (percent >= warn) return "#F59E0B";
  return cool;
}

export function tempColor(celsius: number): string {
  if (celsius >= 83) return "#EF4444";
  if (celsius >= 68) return "#F59E0B";
  if (celsius >= 50) return "#10B981";
  return "#38BDF8";
}

function buildSparklinePaths(samples: number[], color: string): string {
  if (samples.length < 2) return "";
  const x0 = 16;
  const width = 112;
  const yTop = 82;
  const height = 34;
  const step = width / (samples.length - 1);

  const pts = samples.map((v, idx) => {
    const clamped = Math.max(0, Math.min(100, v));
    const x = Math.round((x0 + idx * step) * 10) / 10;
    const y = Math.round((yTop + height - (clamped / 100) * height) * 10) / 10;
    return `${x},${y}`;
  });

  const linePath = `M ${pts.join(" L ")}`;
  const areaPath = `${linePath} L ${x0 + width},${yTop + height} L ${x0},${yTop + height} Z`;

  return `
    <path d="${areaPath}" fill="${color}" opacity="0.18"/>
    <path d="${linePath}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  `;
}

export interface MetricCardOptions {
  title: string;
  valueText: string;
  sublabel: string;
  percent: number;
  color: string;
  history?: number[];
  topRight?: string;
}

export function renderMetricCardSvg(opts: MetricCardOptions): string {
  const barWidth = Math.max(4, Math.round((Math.max(0, Math.min(100, opts.percent)) / 100) * 112));
  const spark = opts.history && opts.history.length >= 2 ? buildSparklinePaths(opts.history, opts.color) : "";

  const border = opts.color === "#EF4444" ? "#EF4444" : opts.color === "#F59E0B" ? "#92400E" : "#1E293B";
  const bg = opts.color === "#EF4444" ? "#260B10" : "#0F172A";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <linearGradient id="cardBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="#090D16"/>
    </linearGradient>
  </defs>
  <rect x="3" y="3" width="138" height="138" rx="22" fill="url(#cardBg)" stroke="${border}" stroke-width="4"/>

  <text x="16" y="28" font-family="SF Pro Display, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#94A3B8" letter-spacing="0.6">${escapeXml(opts.title)}</text>
  ${opts.topRight ? `<text x="128" y="28" text-anchor="end" font-family="SF Mono, Menlo, monospace" font-size="12" font-weight="700" fill="#64748B">${escapeXml(opts.topRight)}</text>` : ""}

  <text x="16" y="66" font-family="SF Mono, Menlo, monospace" font-size="34" font-weight="800" fill="${opts.color}">${escapeXml(opts.valueText)}</text>

  ${
    spark
      ? spark
      : `
        <rect x="16" y="88" width="112" height="16" rx="8" fill="#1E293B"/>
        <rect x="16" y="88" width="${barWidth}" height="16" rx="8" fill="${opts.color}"/>
      `
  }

  <text x="72" y="132" text-anchor="middle" font-family="SF Pro Text, -apple-system, sans-serif" font-size="13" font-weight="600" fill="#CBD5E1">${escapeXml(opts.sublabel)}</text>
</svg>`;
}

export function renderOverviewSvg(stats: {
  cpuPercent: number;
  gpuPercent: number | null;
  ramPercent: number;
  tempC: number | null;
  unit: "C" | "F";
}): string {
  const rows: Array<{ label: string; value: string; pct: number; color: string }> = [
    {
      label: "CPU",
      value: `${stats.cpuPercent}%`,
      pct: stats.cpuPercent,
      color: levelColor(stats.cpuPercent, 55, 80, "#38BDF8")
    },
    {
      label: "GPU",
      value: stats.gpuPercent !== null ? `${stats.gpuPercent}%` : "N/A",
      pct: stats.gpuPercent ?? 0,
      color: levelColor(stats.gpuPercent ?? 0, 55, 80, "#A855F7")
    },
    {
      label: "RAM",
      value: `${stats.ramPercent}%`,
      pct: stats.ramPercent,
      color: levelColor(stats.ramPercent, 65, 85, "#10B981")
    },
    {
      label: "TMP",
      value:
        stats.tempC !== null
          ? stats.unit === "F"
            ? `${Math.round((stats.tempC * 9) / 5 + 32)}°F`
            : `${Math.round(stats.tempC)}°C`
          : "N/A",
      pct: stats.tempC !== null ? Math.min(100, Math.max(0, Math.round(((stats.tempC - 20) / 80) * 100))) : 0,
      color: stats.tempC !== null ? tempColor(stats.tempC) : "#64748B"
    }
  ];

  const rowSvgs = rows
    .map((r, i) => {
      const y = 26 + i * 29;
      const w = Math.max(3, Math.round((r.pct / 100) * 112));
      return `
        <text x="16" y="${y}" font-family="SF Pro Display, -apple-system, sans-serif" font-size="12" font-weight="800" fill="#94A3B8">${r.label}</text>
        <text x="128" y="${y}" text-anchor="end" font-family="SF Mono, Menlo, monospace" font-size="13" font-weight="800" fill="${r.color}">${r.value}</text>
        <rect x="16" y="${y + 5}" width="112" height="7" rx="3.5" fill="#1E293B"/>
        <rect x="16" y="${y + 5}" width="${w}" height="7" rx="3.5" fill="${r.color}"/>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect x="3" y="3" width="138" height="138" rx="22" fill="#0F172A" stroke="#1E293B" stroke-width="4"/>
  ${rowSvgs}
</svg>`;
}

export { clearCachedImage, setImageIfChanged, svgToDataUri };
