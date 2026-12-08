import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { escapeAppleScript, runAppleScript } from "./macos.js";

const execFileAsync = promisify(execFile);

export type CalendarSource = "auto" | "ics" | "outlook" | "apple-calendar";

export interface MeetingInfo {
  subject: string;
  start: Date;
  end: Date;
  minutesUntil: number;
  durationMinutes: number;
  isLive: boolean;
  location: string;
  platform: "Teams" | "Zoom" | "Meet" | "Webex" | "In-Person" | "Meeting";
  joinUrl: string | null;
  source: Exclude<CalendarSource, "auto">;
}

export interface FetchMeetingOptions {
  source?: CalendarSource;
  icsUrl?: string;
  calendarName?: string;
  teamsOnly?: boolean;
  lookaheadHours?: number;
}

export function extractMeetingUrl(text: string): {
  url: string | null;
  platform: MeetingInfo["platform"];
} {
  const teams = text.match(
    /https?:\/\/(?:teams\.microsoft\.com\/l\/meetup-join|teams\.live\.com\/meet)\/[^\s<>"')\\]+/i
  );
  if (teams) return { url: teams[0], platform: "Teams" };

  const zoom = text.match(/https?:\/\/[\w.-]*zoom\.us\/j\/[^\s<>"')\\]+/i);
  if (zoom) return { url: zoom[0], platform: "Zoom" };

  const meet = text.match(/https?:\/\/meet\.google\.com\/[a-z0-9-]+/i);
  if (meet) return { url: meet[0], platform: "Meet" };

  const webex = text.match(/https?:\/\/[\w.-]*webex\.com\/[^\s<>"')\\]+/i);
  if (webex) return { url: webex[0], platform: "Webex" };

  return { url: null, platform: "Meeting" };
}

function unfoldIcsLines(raw: string): string[] {
  return raw.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function unescapeIcsText(val: string): string {
  return val
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseIcsDate(rawValue: string): { date: Date; isAllDay: boolean } | null {
  const val = rawValue.trim();
  // All-day YYYYMMDD
  if (/^\d{8}$/.test(val)) {
    const y = Number(val.slice(0, 4));
    const m = Number(val.slice(4, 6)) - 1;
    const d = Number(val.slice(6, 8));
    return { date: new Date(y, m, d, 0, 0, 0), isAllDay: true };
  }
  // DateTime YYYYMMDDTHHMMSS(Z)?
  const match = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!match) return null;
  const [, y, mo, d, h, mi, s, isUtc] = match;
  const date = isUtc
    ? new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)))
    : new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
  return { date, isAllDay: false };
}

function expandSimpleRecurrence(
  start: Date,
  end: Date,
  rrule: string,
  windowStart: Date,
  windowEnd: Date
): Array<{ start: Date; end: Date }> {
  const durationMs = Math.max(15 * 60_000, end.getTime() - start.getTime());
  if (!rrule) {
    return [{ start, end }];
  }

  const parts = Object.fromEntries(
    rrule
      .split(";")
      .map((kv) => kv.split("="))
      .filter((pair) => pair.length === 2)
      .map(([k, v]) => [k.toUpperCase(), v.toUpperCase()])
  );

  const freq = parts.FREQ;
  const interval = Math.max(1, Number.parseInt(parts.INTERVAL || "1", 10) || 1);
  const untilParsed = parts.UNTIL ? parseIcsDate(parts.UNTIL)?.date : null;
  if (untilParsed && untilParsed < windowStart) return [];

  const dayMap: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  const results: Array<{ start: Date; end: Date }> = [];

  if (freq === "DAILY" || freq === "WEEKLY") {
    const byDays = parts.BYDAY
      ? parts.BYDAY.split(",")
          .map((d) => dayMap[d.slice(-2)])
          .filter((n) => n !== undefined)
      : [start.getDay()];

    // Check candidate days within window (today + lookahead)
    const cursor = new Date(windowStart.getTime() - 24 * 3600_000);
    cursor.setHours(start.getHours(), start.getMinutes(), start.getSeconds(), 0);
    const limit = new Date(windowEnd.getTime() + 24 * 3600_000);

    while (cursor <= limit) {
      if (cursor >= start && (!untilParsed || cursor <= untilParsed)) {
        const daysDiff = Math.round((cursor.getTime() - start.getTime()) / (24 * 3600_000));
        const matches =
          freq === "DAILY"
            ? daysDiff >= 0 && daysDiff % interval === 0
            : byDays.includes(cursor.getDay()) &&
              Math.floor(daysDiff / 7) >= 0 &&
              Math.floor(daysDiff / 7) % interval === 0;
        if (matches) {
          const occStart = new Date(cursor.getTime());
          const occEnd = new Date(cursor.getTime() + durationMs);
          if (occEnd >= windowStart && occStart <= windowEnd) {
            results.push({ start: occStart, end: occEnd });
          }
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return results;
  }

  return [{ start, end }];
}

export function parseNextMeetingFromIcs(
  icsText: string,
  now = new Date(),
  options: { teamsOnly?: boolean; lookaheadHours?: number } = {}
): MeetingInfo | null {
  const lookaheadHours = options.lookaheadHours ?? 168;
  const windowStart = new Date(now.getTime() - 10 * 60_000);
  const windowEnd = new Date(now.getTime() + lookaheadHours * 3600_000);

  const lines = unfoldIcsLines(icsText);
  const events: Array<Record<string, string>> = [];
  let current: Record<string, string> | null = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      current = {};
    } else if (line === "END:VEVENT" && current) {
      events.push(current);
      current = null;
    } else if (current) {
      const colonIdx = line.indexOf(":");
      if (colonIdx > 0) {
        const keyPart = line.slice(0, colonIdx).split(";")[0].toUpperCase();
        const valPart = line.slice(colonIdx + 1);
        if (!current[keyPart]) {
          current[keyPart] = valPart;
        }
      }
    }
  }

  const candidates: MeetingInfo[] = [];

  for (const ev of events) {
    if ((ev.STATUS || "").toUpperCase() === "CANCELLED") continue;
    const startParsed = ev.DTSTART ? parseIcsDate(ev.DTSTART) : null;
    if (!startParsed || startParsed.isAllDay) continue;

    const endParsed = ev.DTEND ? parseIcsDate(ev.DTEND) : null;
    const baseEnd = endParsed?.date ?? new Date(startParsed.date.getTime() + 30 * 60_000);

    const occurrences = expandSimpleRecurrence(
      startParsed.date,
      baseEnd,
      ev.RRULE || "",
      windowStart,
      windowEnd
    );

    const subject = unescapeIcsText(ev.SUMMARY || "Meeting");
    const location = unescapeIcsText(ev.LOCATION || "");
    const description = unescapeIcsText(ev.DESCRIPTION || "");
    const { url, platform } = extractMeetingUrl(`${location} ${description}`);
    const inferredPlatform: MeetingInfo["platform"] =
      url !== null
        ? platform
        : /teams/i.test(location)
          ? "Teams"
          : location
            ? "In-Person"
            : "Meeting";

    if (options.teamsOnly && inferredPlatform !== "Teams") continue;

    for (const occ of occurrences) {
      if (occ.end < now || occ.start > windowEnd) continue;
      const minutesUntil = Math.round((occ.start.getTime() - now.getTime()) / 60_000);
      const durationMinutes = Math.max(5, Math.round((occ.end.getTime() - occ.start.getTime()) / 60_000));
      const isLive = occ.start <= now && occ.end > now;

      candidates.push({
        subject,
        start: occ.start,
        end: occ.end,
        minutesUntil,
        durationMinutes,
        isLive,
        location,
        platform: inferredPlatform,
        joinUrl: url,
        source: "ics"
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.start.getTime() - b.start.getTime());
  return candidates[0];
}

function buildMeetingFromRaw(
  startMs: number,
  endMs: number,
  subject: string,
  location: string,
  body: string,
  source: "outlook" | "apple-calendar",
  now: Date
): MeetingInfo {
  const start = new Date(startMs);
  const end = new Date(endMs > startMs ? endMs : startMs + 30 * 60_000);
  const minutesUntil = Math.round((start.getTime() - now.getTime()) / 60_000);
  const durationMinutes = Math.max(5, Math.round((end.getTime() - start.getTime()) / 60_000));
  const isLive = start <= now && end > now;
  const { url, platform } = extractMeetingUrl(`${location} ${body}`);
  const inferredPlatform: MeetingInfo["platform"] =
    url !== null
      ? platform
      : /teams/i.test(location)
        ? "Teams"
        : location
          ? "In-Person"
          : "Meeting";

  return {
    subject: subject.trim() || "Meeting",
    start,
    end,
    minutesUntil,
    durationMinutes,
    isLive,
    location: location.trim(),
    platform: inferredPlatform,
    joinUrl: url,
    source
  };
}

async function fetchFromOutlookAppleScript(
  now: Date,
  options: { teamsOnly?: boolean; lookaheadHours?: number }
): Promise<MeetingInfo | null> {
  const hours = options.lookaheadHours ?? 168;
  const script = `
    if application "Microsoft Outlook" is not running then return ""
    tell application "Microsoft Outlook"
      set nowDate to current date
      set endWindow to nowDate + (${hours} * hours)
      set rows to {}
      repeat with e in (every calendar event whose end time > nowDate and start time <= endWindow)
        if not (is all day event of e) then
          set sSec to ((start time of e) - nowDate)
          set eSec to ((end time of e) - nowDate)
          set subj to subject of e
          set loc to ""
          try
            set loc to location of e
          end try
          set bodyText to ""
          try
            set bodyText to plain text content of e
          end try
          set end of rows to ((round sSec) as text) & "|||" & ((round eSec) as text) & "|||" & subj & "|||" & loc & "|||" & bodyText
        end if
      end repeat
      set AppleScript's text item delimiters to "###EVT###"
      return rows as text
    end tell
  `;

  try {
    const raw = await runAppleScript(script, 5000);
    if (!raw) return null;
    const nowMs = now.getTime();
    const list: MeetingInfo[] = [];

    for (const chunk of raw.split("###EVT###")) {
      if (!chunk.trim()) continue;
      const [sStr, eStr, subject = "", location = "", body = ""] = chunk.split("|||");
      const sOff = Number.parseInt(sStr, 10);
      const eOff = Number.parseInt(eStr, 10);
      if (!Number.isFinite(sOff) || !Number.isFinite(eOff)) continue;
      const m = buildMeetingFromRaw(
        nowMs + sOff * 1000,
        nowMs + eOff * 1000,
        subject,
        location,
        body,
        "outlook",
        now
      );
      if (options.teamsOnly && m.platform !== "Teams") continue;
      list.push(m);
    }

    if (list.length === 0) return null;
    list.sort((a, b) => a.start.getTime() - b.start.getTime());
    return list[0];
  } catch {
    return null;
  }
}

export interface FetchMeetingResult {
  meeting: MeetingInfo | null;
  calendarAccessDenied?: boolean;
}

function resolveCalendarHelperApp(): string | null {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(currentDir, "AppleCalendarHelper.app"),
    path.resolve(currentDir, "../../plugins/com.tasos.outlook.sdPlugin/bin/AppleCalendarHelper.app")
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, "Contents", "MacOS", "apple-calendar"))) return c;
  }
  return null;
}

type EventKitPayload = {
  authorized?: boolean;
  events?: Array<{
    subject?: string;
    startMs?: number;
    endMs?: number;
    location?: string;
    notes?: string;
    url?: string;
  }>;
};

let eventKitCache: { key: string; payload: EventKitPayload; expiresAt: number } | null = null;
let eventKitInFlight: Promise<EventKitPayload | null> | null = null;

async function runEventKitHelper(hours: number, calendarName?: string): Promise<EventKitPayload | null> {
  const appPath = resolveCalendarHelperApp();
  if (!appPath) return null;

  const cacheKey = `${hours}:${calendarName || ""}`;
  if (eventKitCache && eventKitCache.key === cacheKey && Date.now() < eventKitCache.expiresAt) {
    return eventKitCache.payload;
  }
  if (eventKitInFlight) return eventKitInFlight;

  const run = async (): Promise<EventKitPayload | null> => {
    const args = ["--hours", String(hours)];
    if (calendarName?.trim()) {
      args.push("--calendar", calendarName.trim());
    }

    // Launch via `/usr/bin/open -g -W -a` so LaunchServices gives AppleCalendarHelper.app
    // its own TCC identity (triggers macOS Allow prompt once, zero Dock icon, zero focus steal).
    const tmpOut = path.join(os.tmpdir(), `sd-cal-${crypto.randomUUID()}.json`);
    try {
      await execFileAsync(
        "/usr/bin/open",
        ["-g", "-W", "-n", "-a", appPath, "--args", ...args, "--out", tmpOut],
        { timeout: 35_000 }
      );
      // If the helper exits faster than `open -W` attaches, wait briefly for atomic file write
      for (let i = 0; i < 12 && !fs.existsSync(tmpOut); i += 1) {
        await new Promise((r) => setTimeout(r, 25));
      }
      if (!fs.existsSync(tmpOut)) return null;
      const raw = fs.readFileSync(tmpOut, "utf8");
      const parsed = JSON.parse(raw) as EventKitPayload;
      eventKitCache = { key: cacheKey, payload: parsed, expiresAt: Date.now() + 20_000 };
      return parsed;
    } catch {
      return null;
    } finally {
      try {
        if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
      } catch {
        // Ignore cleanup failure
      }
    }
  };

  eventKitInFlight = run().finally(() => {
    eventKitInFlight = null;
  });
  return eventKitInFlight;
}

async function fetchFromEventKitHelper(
  now: Date,
  options: { calendarName?: string; teamsOnly?: boolean; lookaheadHours?: number }
): Promise<FetchMeetingResult> {
  const hours = options.lookaheadHours ?? 168;
  const parsed = await runEventKitHelper(hours, options.calendarName);
  if (!parsed) return { meeting: null };
  if (parsed.authorized === false) {
    return { meeting: null, calendarAccessDenied: true };
  }
  if (!Array.isArray(parsed.events) || parsed.events.length === 0) {
    return { meeting: null };
  }

  const list: MeetingInfo[] = [];
  for (const ev of parsed.events) {
    if (typeof ev.startMs !== "number" || typeof ev.endMs !== "number") continue;
    const m = buildMeetingFromRaw(
      ev.startMs,
      ev.endMs,
      ev.subject || "Meeting",
      ev.location || "",
      `${ev.notes || ""} ${ev.url || ""}`,
      "apple-calendar",
      now
    );
    if (options.teamsOnly && m.platform !== "Teams") continue;
    list.push(m);
  }

  if (list.length === 0) return { meeting: null };
  list.sort((a, b) => a.start.getTime() - b.start.getTime());
  return { meeting: list[0] };
}

async function fetchFromAppleCalendar(
  now: Date,
  options: { calendarName?: string; teamsOnly?: boolean; lookaheadHours?: number }
): Promise<FetchMeetingResult> {
  // 1. Prefer native signed EventKit helper app (reads macOS synced calendars silently without opening Calendar.app)
  const ek = await fetchFromEventKitHelper(now, options);
  if (ek.meeting) return ek;

  // 2. Fallback to AppleScript only if Calendar.app is already running
  const hours = options.lookaheadHours ?? 168;
  const calFilter = options.calendarName?.trim();
  const calSelection = calFilter
    ? `(every calendar whose name is "${escapeAppleScript(calFilter)}")`
    : "every calendar";

  const script = `
    if application "Calendar" is not running then return ""
    tell application "Calendar"
      set nowDate to current date
      set endWindow to nowDate + (${hours} * hours)
      set rows to {}
      repeat with c in ${calSelection}
        try
          repeat with e in (every event of c whose end date > nowDate and start date <= endWindow)
            if not (allday event of e) then
              set sSec to ((start date of e) - nowDate)
              set eSec to ((end date of e) - nowDate)
              set subj to summary of e
              set loc to ""
              try
                set loc to location of e
                if loc is missing value then set loc to ""
              end try
              set descText to ""
              try
                set descText to description of e
                if descText is missing value then set descText to ""
              end try
              set urlText to ""
              try
                set urlText to url of e
                if urlText is missing value then set urlText to ""
              end try
              set end of rows to ((round sSec) as text) & "|||" & ((round eSec) as text) & "|||" & subj & "|||" & loc & "|||" & descText & " " & urlText
            end if
          end repeat
        end try
      end repeat
      set AppleScript's text item delimiters to "###EVT###"
      return rows as text
    end tell
  `;

  try {
    const raw = await runAppleScript(script, 6500);
    if (!raw) return ek;
    const nowMs = now.getTime();
    const list: MeetingInfo[] = [];

    for (const chunk of raw.split("###EVT###")) {
      if (!chunk.trim()) continue;
      const [sStr, eStr, subject = "", location = "", body = ""] = chunk.split("|||");
      const sOff = Number.parseInt(sStr, 10);
      const eOff = Number.parseInt(eStr, 10);
      if (!Number.isFinite(sOff) || !Number.isFinite(eOff)) continue;
      const m = buildMeetingFromRaw(
        nowMs + sOff * 1000,
        nowMs + eOff * 1000,
        subject,
        location,
        body,
        "apple-calendar",
        now
      );
      if (options.teamsOnly && m.platform !== "Teams") continue;
      list.push(m);
    }

    if (list.length === 0) return ek;
    list.sort((a, b) => a.start.getTime() - b.start.getTime());
    return { meeting: list[0] };
  } catch {
    return ek;
  }
}

const icsHttpCache = new Map<string, { text: string; expiresAt: number }>();
const icsInFlight = new Map<string, Promise<string | null>>();

async function fetchIcsTextCached(url: string, ttlMs = 45_000): Promise<string | null> {
  const now = Date.now();
  const cached = icsHttpCache.get(url);
  if (cached && now < cached.expiresAt) {
    return cached.text;
  }
  const existing = icsInFlight.get(url);
  if (existing) return existing;

  const req = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const text = await res.text();
      icsHttpCache.set(url, { text, expiresAt: Date.now() + ttlMs });
      return text;
    })
    .catch(() => null)
    .finally(() => {
      icsInFlight.delete(url);
    });

  icsInFlight.set(url, req);
  return req;
}

export async function fetchNextMeetingWithStatus(
  options: FetchMeetingOptions = {}
): Promise<FetchMeetingResult> {
  const now = new Date();
  const source: CalendarSource = options.source ?? "auto";
  const icsUrl = options.icsUrl?.trim();

  const tryIcs = async (): Promise<MeetingInfo | null> => {
    if (!icsUrl) return null;
    const text = await fetchIcsTextCached(icsUrl);
    if (!text) return null;
    return parseNextMeetingFromIcs(text, now, options);
  };

  if (source === "ics") return { meeting: await tryIcs() };
  if (source === "outlook") return { meeting: await fetchFromOutlookAppleScript(now, options) };
  if (source === "apple-calendar") return fetchFromAppleCalendar(now, options);

  // "auto": ICS URL (if configured) -> Outlook AppleScript -> macOS Calendar (EventKit)
  if (icsUrl) {
    const fromIcs = await tryIcs();
    if (fromIcs) return { meeting: fromIcs };
  }

  const fromOutlook = await fetchFromOutlookAppleScript(now, options);
  if (fromOutlook) return { meeting: fromOutlook };

  return fetchFromAppleCalendar(now, options);
}

export async function fetchNextMeeting(options: FetchMeetingOptions = {}): Promise<MeetingInfo | null> {
  const res = await fetchNextMeetingWithStatus(options);
  return res.meeting;
}
