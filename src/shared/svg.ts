export type CommsIcon =
  | "outlook"
  | "mail-new"
  | "calendar"
  | "calendar-new"
  | "clock"
  | "people"
  | "tasks"
  | "teams"
  | "mic-on"
  | "mic-off"
  | "camera"
  | "hand"
  | "blur"
  | "phone-on"
  | "phone-off"
  | "chat"
  | "bell"
  | "status"
  | "slack"
  | "moon"
  | "presence"
  | "huddle"
  | "hash"
  | "search"
  | "check"
  | "error";

export interface KeyRenderOptions {
  icon: CommsIcon;
  label: string;
  sublabel?: string;
  accent?: string;
  bg?: string;
  border?: string;
  badge?: string | null;
  badgeColor?: string;
  statusDot?: string;
  dimIcon?: boolean;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1))}…`;
}

export function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

const lastRenderedSvgByAction = new Map<string, string>();

/**
 * Skips base64 encoding and WebSocket/USB frame transmission when a key's
 * rendered SVG is identical to the previous frame.
 */
export async function setImageIfChanged(
  actionInstance: { id: string; isKey(): boolean; setImage?: (image?: string) => Promise<void> },
  svg: string
): Promise<boolean> {
  if (!actionInstance.isKey() || typeof actionInstance.setImage !== "function") return false;
  if (lastRenderedSvgByAction.get(actionInstance.id) === svg) {
    return false;
  }
  lastRenderedSvgByAction.set(actionInstance.id, svg);
  await actionInstance.setImage(svgToDataUri(svg));
  return true;
}

export function clearCachedImage(actionId: string): void {
  lastRenderedSvgByAction.delete(actionId);
}

function getGlyph(icon: CommsIcon, color: string): string {
  const s = `stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  switch (icon) {
    case "outlook":
      return `
        <rect x="38" y="36" width="68" height="46" rx="9" fill="${color}" opacity="0.18" stroke="${color}" stroke-width="4.5"/>
        <path d="M40 42l32 22 32-22" ${s}/>
      `;
    case "mail-new":
      return `
        <rect x="36" y="38" width="60" height="44" rx="8" fill="${color}" opacity="0.18" stroke="${color}" stroke-width="4.5"/>
        <path d="M38 43l28 20 28-20" ${s}/>
        <circle cx="100" cy="40" r="12" fill="${color}"/>
        <path d="M100 34v12M94 40h12" stroke="#0F172A" stroke-width="3.5" stroke-linecap="round"/>
      `;
    case "calendar":
      return `
        <rect x="42" y="38" width="60" height="46" rx="9" fill="${color}" opacity="0.18" stroke="${color}" stroke-width="4.5"/>
        <path d="M42 53h60M56 30v14M88 30v14" ${s}/>
        <circle cx="60" cy="66" r="3.5" fill="${color}"/>
        <circle cx="72" cy="66" r="3.5" fill="${color}"/>
        <circle cx="84" cy="66" r="3.5" fill="${color}"/>
      `;
    case "calendar-new":
      return `
        <rect x="38" y="38" width="56" height="46" rx="9" fill="${color}" opacity="0.18" stroke="${color}" stroke-width="4.5"/>
        <path d="M38 53h56M52 30v14M80 30v14" ${s}/>
        <circle cx="100" cy="40" r="12" fill="${color}"/>
        <path d="M100 34v12M94 40h12" stroke="#0F172A" stroke-width="3.5" stroke-linecap="round"/>
      `;
    case "clock":
      return `
        <circle cx="72" cy="58" r="24" fill="${color}" opacity="0.18" stroke="${color}" stroke-width="4.5"/>
        <path d="M72 44v15l10 7" ${s}/>
      `;
    case "people":
      return `
        <circle cx="62" cy="46" r="10" fill="${color}" opacity="0.22" stroke="${color}" stroke-width="4.5"/>
        <path d="M44 78c0-10 8-16 18-16s18 6 18 16" ${s}/>
        <circle cx="88" cy="48" r="7" ${s}/>
        <path d="M84 62c8 0 14 5 14 14" ${s}/>
      `;
    case "tasks":
      return `
        <path d="M44 46l6 6 12-12M70 46h28M44 68l6 6 12-12M70 68h28" ${s}/>
      `;
    case "teams":
      return `
        <rect x="44" y="34" width="46" height="44" rx="10" fill="${color}" opacity="0.22" stroke="${color}" stroke-width="4.5"/>
        <path d="M56 48h22M67 48v22" ${s}/>
        <circle cx="98" cy="40" r="8" fill="${color}"/>
        <path d="M90 54h12a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-6" ${s}/>
      `;
    case "mic-on":
      return `
        <rect x="61" y="32" width="22" height="34" rx="11" fill="${color}" opacity="0.24" stroke="${color}" stroke-width="4.5"/>
        <path d="M51 56a21 21 0 0 0 42 0M72 77v10M60 87h24" ${s}/>
      `;
    case "mic-off":
      return `
        <rect x="61" y="32" width="22" height="34" rx="11" fill="${color}" opacity="0.24" stroke="${color}" stroke-width="4.5"/>
        <path d="M51 56a21 21 0 0 0 42 0M72 77v10M60 87h24" ${s}/>
        <path d="M44 34l56 52" stroke="#EF4444" stroke-width="6.5" stroke-linecap="round"/>
      `;
    case "camera":
      return `
        <rect x="38" y="42" width="46" height="34" rx="8" fill="${color}" opacity="0.2" stroke="${color}" stroke-width="4.5"/>
        <polygon points="84,52 106,42 106,76 84,66" fill="${color}" opacity="0.2" stroke="${color}" stroke-width="4.5" stroke-linejoin="round"/>
      `;
    case "hand":
      return `
        <path d="M58 60V38a4 4 0 0 1 8 0v14M66 52V33a4 4 0 0 1 8 0v19M74 52V36a4 4 0 0 1 8 0v18M82 54V44a4 4 0 0 1 8 0v22c0 12-8 20-20 20h-4c-10 0-16-6-18-14l-5-13a4 4 0 0 1 7-4l8 9" ${s}/>
      `;
    case "blur":
      return `
        <circle cx="72" cy="52" r="13" fill="${color}" opacity="0.24" stroke="${color}" stroke-width="4.5"/>
        <path d="M48 82c4-11 13-16 24-16s20 5 24 16" ${s}/>
        <circle cx="44" cy="40" r="3" fill="${color}"/>
        <circle cx="100" cy="40" r="3" fill="${color}"/>
        <circle cx="40" cy="58" r="3" fill="${color}"/>
        <circle cx="104" cy="58" r="3" fill="${color}"/>
      `;
    case "phone-on":
      return `
        <path d="M52 38l10 10-6 8c5 8 11 14 19 19l8-6 10 10-6 8c-16 2-37-19-35-35z" fill="${color}" opacity="0.24" stroke="${color}" stroke-width="4.5" stroke-linejoin="round"/>
      `;
    case "phone-off":
      return `
        <path d="M42 62c16-14 44-14 60 0l-6 12-14-6v-6c-6-2-14-2-20 0v6l-14 6-6-12z" fill="${color}" opacity="0.25" stroke="${color}" stroke-width="4.5" stroke-linejoin="round"/>
      `;
    case "chat":
      return `
        <path d="M42 40h60a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H64l-16 10V80h-6a6 6 0 0 1-6-6V46a6 6 0 0 1 6-6z" fill="${color}" opacity="0.18" stroke="${color}" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M54 56h36M54 67h22" ${s}/>
      `;
    case "bell":
      return `
        <path d="M54 68V54a18 18 0 0 1 36 0v14l6 8H48l6-8z" fill="${color}" opacity="0.2" stroke="${color}" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M66 82a6 6 0 0 0 12 0" ${s}/>
      `;
    case "status":
      return `
        <circle cx="72" cy="58" r="22" fill="${color}" opacity="0.22" stroke="${color}" stroke-width="4.5"/>
        <circle cx="72" cy="58" r="8" fill="${color}"/>
      `;
    case "slack":
      return `
        <g ${s}>
          <path d="M64 34v18M80 34v18M64 66v18M80 66v18"/>
          <path d="M46 52h52M46 66h52"/>
        </g>
        <circle cx="53" cy="43" r="4.5" fill="#E01E5A"/>
        <circle cx="91" cy="43" r="4.5" fill="#36C5F0"/>
        <circle cx="91" cy="75" r="4.5" fill="#2EB67D"/>
        <circle cx="53" cy="75" r="4.5" fill="#ECB22E"/>
      `;
    case "moon":
      return `
        <path d="M86 68a24 24 0 1 1-24-34 19 19 0 0 0 24 34z" fill="${color}" opacity="0.24" stroke="${color}" stroke-width="4.5" stroke-linejoin="round"/>
      `;
    case "presence":
      return `
        <circle cx="72" cy="58" r="20" fill="${color}" opacity="0.22" stroke="${color}" stroke-width="5"/>
        <circle cx="72" cy="58" r="9" fill="${color}"/>
      `;
    case "huddle":
      return `
        <path d="M48 64v-6a24 24 0 0 1 48 0v6" ${s}/>
        <rect x="42" y="60" width="12" height="20" rx="5" fill="${color}" opacity="0.25" stroke="${color}" stroke-width="4.5"/>
        <rect x="90" y="60" width="12" height="20" rx="5" fill="${color}" opacity="0.25" stroke="${color}" stroke-width="4.5"/>
      `;
    case "hash":
      return `
        <path d="M62 36L54 80M90 36L82 80M44 50h56M40 68h56" ${s}/>
      `;
    case "search":
      return `
        <circle cx="66" cy="54" r="18" fill="${color}" opacity="0.18" stroke="${color}" stroke-width="4.5"/>
        <path d="M80 68l16 16" ${s}/>
      `;
    case "check":
      return `
        <circle cx="72" cy="58" r="24" fill="${color}" opacity="0.2" stroke="${color}" stroke-width="4.5"/>
        <path d="M60 58l9 9 16-18" ${s}/>
      `;
    case "error":
      return `
        <polygon points="72,34 100,80 44,80" fill="${color}" opacity="0.2" stroke="${color}" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M72 50v14" ${s}/>
        <circle cx="72" cy="72" r="2.8" fill="${color}"/>
      `;
  }
}

export function renderKeySvg(opts: KeyRenderOptions): string {
  const accent = opts.accent ?? "#38BDF8";
  const bg = opts.bg ?? "#0F172A";
  const border = opts.border ?? "#1E293B";
  const iconColor = opts.dimIcon ? "#64748B" : accent;
  const label = escapeXml(truncate(opts.label, 14));
  const sublabel = opts.sublabel ? escapeXml(truncate(opts.sublabel, 16)) : "";

  const badgeText = opts.badge ? escapeXml(truncate(opts.badge, 4)) : "";
  const badgeColor = opts.badgeColor ?? "#EF4444";
  const badgeWidth = Math.max(30, badgeText.length * 13 + 14);
  const badgeSvg = badgeText
    ? `
      <rect x="${134 - badgeWidth}" y="10" width="${badgeWidth}" height="28" rx="14" fill="${badgeColor}" stroke="${bg}" stroke-width="3"/>
      <text x="${134 - badgeWidth / 2}" y="29" text-anchor="middle" font-family="SF Pro Display, -apple-system, Helvetica, Arial, sans-serif" font-size="16" font-weight="800" fill="#FFFFFF">${badgeText}</text>
    `
    : "";

  const dotSvg = opts.statusDot
    ? `<circle cx="22" cy="22" r="7" fill="${opts.statusDot}" stroke="${bg}" stroke-width="2.5"/>`
    : "";

  const sublabelSvg = sublabel
    ? `<text x="72" y="134" text-anchor="middle" font-family="SF Pro Text, -apple-system, Helvetica, Arial, sans-serif" font-size="13" font-weight="600" fill="#94A3B8">${sublabel}</text>`
    : "";

  const labelY = sublabel ? 116 : 124;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="#090D16"/>
    </linearGradient>
  </defs>
  <rect x="3" y="3" width="138" height="138" rx="22" fill="url(#bgGrad)" stroke="${border}" stroke-width="4"/>
  <g transform="translate(0, -4)">
    ${getGlyph(opts.icon, iconColor)}
  </g>
  ${dotSvg}
  ${badgeSvg}
  <text x="72" y="${labelY}" text-anchor="middle" font-family="SF Pro Display, -apple-system, Helvetica, Arial, sans-serif" font-size="17" font-weight="700" fill="#F8FAFC">${label}</text>
  ${sublabelSvg}
</svg>`;
}

function wrapTwoLines(text: string, maxCharsPerLine: number): [string, string] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["Meeting", ""];

  let line1 = "";
  let line2 = "";
  for (const w of words) {
    if (!line1) {
      line1 = w.length > maxCharsPerLine ? `${w.slice(0, maxCharsPerLine - 1)}…` : w;
    } else if (line1.length + 1 + w.length <= maxCharsPerLine && !line2) {
      line1 += ` ${w}`;
    } else if (!line2) {
      line2 = w.length > maxCharsPerLine ? `${w.slice(0, maxCharsPerLine - 1)}…` : w;
    } else if (line2.length + 1 + w.length <= maxCharsPerLine) {
      line2 += ` ${w}`;
    } else {
      line2 = truncate(`${line2} ${w}`, maxCharsPerLine);
      break;
    }
  }
  return [line1, line2];
}

function formatClockTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export interface NextMeetingCardOptions {
  brandName: "Outlook" | "Teams";
  brandAccent: string;
  meeting: {
    subject: string;
    start: Date;
    minutesUntil: number;
    durationMinutes: number;
    isLive: boolean;
    platform: string;
    location: string;
    joinUrl: string | null;
  } | null;
}

function formatUpcomingBadge(start: Date, minutesUntil: number, isLive: boolean): string {
  if (isLive) return "LIVE NOW";
  if (minutesUntil < 60) return `IN ${Math.max(1, minutesUntil)}m`;

  const now = new Date();
  const isSameDay =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate();

  if (isSameDay) {
    const h = Math.floor(minutesUntil / 60);
    const m = minutesUntil % 60;
    return `IN ${h}h${m ? `${m}m` : ""}`;
  }

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    start.getFullYear() === tomorrow.getFullYear() &&
    start.getMonth() === tomorrow.getMonth() &&
    start.getDate() === tomorrow.getDate();

  if (isTomorrow) return "TOMORROW";

  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  return `${days[start.getDay()]} ${start.getDate()}`;
}

export function renderNextMeetingSvg(opts: NextMeetingCardOptions): string {
  if (!opts.meeting) {
    return renderKeySvg({
      icon: "clock",
      label: "No Meetings",
      sublabel: `${opts.brandName} Clear`,
      accent: opts.brandAccent,
      dimIcon: true
    });
  }

  const m = opts.meeting;
  const urgent = !m.isLive && m.minutesUntil <= 5;
  const soon = !m.isLive && m.minutesUntil <= 15;

  const badgeText = formatUpcomingBadge(m.start, m.minutesUntil, m.isLive);

  const pillBg = m.isLive ? "#10B981" : urgent ? "#EF4444" : soon ? "#F59E0B" : opts.brandAccent;
  const cardBg = m.isLive ? "#062118" : urgent ? "#260B10" : soon ? "#241907" : "#0F172A";
  const border = m.isLive ? "#10B981" : urgent ? "#EF4444" : soon ? "#F59E0B" : opts.brandAccent;

  const [line1, line2] = wrapTwoLines(m.subject, 14);
  const startTime = formatClockTime(m.start);
  const durLabel =
    m.durationMinutes >= 60
      ? `${Math.floor(m.durationMinutes / 60)}h${m.durationMinutes % 60 ? `${m.durationMinutes % 60}m` : ""}`
      : `${m.durationMinutes}m`;

  const footerLeft = m.platform !== "Meeting" && m.platform !== "In-Person"
    ? m.platform
    : m.location
      ? truncate(m.location, 10)
      : opts.brandName;
  const footerRight = m.joinUrl ? `${durLabel} · Join` : durLabel;

  const pillW = Math.min(82, Math.max(54, badgeText.length * 8.5 + 14));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <linearGradient id="mbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${cardBg}"/>
      <stop offset="100%" stop-color="#090D16"/>
    </linearGradient>
  </defs>
  <rect x="3" y="3" width="138" height="138" rx="22" fill="url(#mbg)" stroke="${border}" stroke-width="4"/>

  <rect x="14" y="14" width="${pillW}" height="24" rx="12" fill="${pillBg}"/>
  <text x="${14 + pillW / 2}" y="30" text-anchor="middle" font-family="SF Pro Display, -apple-system, sans-serif" font-size="12" font-weight="800" fill="#090D16">${escapeXml(badgeText)}</text>
  <text x="130" y="30" text-anchor="end" font-family="SF Mono, Menlo, monospace" font-size="14" font-weight="700" fill="#CBD5E1">${startTime}</text>

  <text x="16" y="${line2 ? 68 : 79}" font-family="SF Pro Display, -apple-system, sans-serif" font-size="18" font-weight="800" fill="#F8FAFC">${escapeXml(line1)}</text>
  ${line2 ? `<text x="16" y="91" font-family="SF Pro Display, -apple-system, sans-serif" font-size="17" font-weight="700" fill="#CBD5E1">${escapeXml(line2)}</text>` : ""}

  <line x1="16" y1="106" x2="128" y2="106" stroke="#1E293B" stroke-width="2"/>
  <text x="16" y="126" font-family="SF Pro Text, -apple-system, sans-serif" font-size="12" font-weight="700" fill="${m.joinUrl ? "#34D399" : "#94A3B8"}">${escapeXml(truncate(footerLeft, 11))}</text>
  <text x="128" y="126" text-anchor="end" font-family="SF Pro Text, -apple-system, sans-serif" font-size="12" font-weight="700" fill="${m.joinUrl ? "#F8FAFC" : "#94A3B8"}">${escapeXml(footerRight)}</text>
</svg>`;
}
