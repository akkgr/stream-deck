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
  const x0 = 14;
  const width = 116;
  const yTop = 86;
  const height = 26;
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
    <path d="${areaPath}" fill="${color}" opacity="0.22"/>
    <path d="${linePath}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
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
  const barWidth = Math.max(6, Math.round((Math.max(0, Math.min(100, opts.percent)) / 100) * 116));
  const spark = opts.history && opts.history.length >= 2 ? buildSparklinePaths(opts.history, opts.color) : "";

  const border = opts.color === "#EF4444" ? "#EF4444" : opts.color === "#F59E0B" ? "#B45309" : "#273449";
  const bg = opts.color === "#EF4444" ? "#260B10" : "#0B1220";
  const valueFontSize = opts.valueText.length >= 5 ? 36 : 44;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect x="3" y="3" width="138" height="138" rx="22" fill="${bg}" stroke="${border}" stroke-width="4"/>

  ${
    opts.topRight
      ? `<text x="15" y="29" font-family="SF Pro Display, -apple-system, sans-serif" font-size="16" font-weight="800" fill="#CBD5E1">${escapeXml(opts.title)}</text>
         <text x="129" y="29" text-anchor="end" font-family="SF Mono, Menlo, monospace" font-size="14" font-weight="700" fill="#94A3B8">${escapeXml(opts.topRight)}</text>`
      : `<text x="72" y="29" text-anchor="middle" font-family="SF Pro Display, -apple-system, sans-serif" font-size="17" font-weight="800" fill="#CBD5E1" letter-spacing="0.8">${escapeXml(opts.title)}</text>`
  }

  <text x="72" y="75" text-anchor="middle" font-family="SF Pro Display, -apple-system, sans-serif" font-size="${valueFontSize}" font-weight="900" fill="${opts.color}">${escapeXml(opts.valueText)}</text>

  ${
    spark
      ? spark
      : `
        <rect x="14" y="90" width="116" height="16" rx="8" fill="#1E293B"/>
        <rect x="14" y="90" width="${barWidth}" height="16" rx="8" fill="${opts.color}"/>
      `
  }

  <text x="72" y="132" text-anchor="middle" font-family="SF Pro Text, -apple-system, sans-serif" font-size="15" font-weight="700" fill="#E2E8F0">${escapeXml(opts.sublabel)}</text>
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
      color: levelColor(stats.gpuPercent ?? 0, 55, 80, "#C084FC")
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
      const y = 27 + i * 29;
      const w = Math.max(4, Math.round((r.pct / 100) * 114));
      return `
        <text x="15" y="${y}" font-family="SF Pro Display, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#CBD5E1">${r.label}</text>
        <text x="129" y="${y}" text-anchor="end" font-family="SF Mono, Menlo, monospace" font-size="15" font-weight="800" fill="${r.color}">${r.value}</text>
        <rect x="15" y="${y + 5}" width="114" height="7" rx="3.5" fill="#1E293B"/>
        <rect x="15" y="${y + 5}" width="${w}" height="7" rx="3.5" fill="${r.color}"/>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect x="3" y="3" width="138" height="138" rx="22" fill="#0B1220" stroke="#273449" stroke-width="4"/>
  ${rowSvgs}
</svg>`;
}

export { clearCachedImage, setImageIfChanged, svgToDataUri };
