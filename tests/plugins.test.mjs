import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { packPlugin } from "../scripts/pack-plugins.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const EXPECTED_PLUGINS = [
  { id: "com.tasos.outlook", expectedActions: 5 },
  { id: "com.tasos.teams", expectedActions: 5 },
  { id: "com.tasos.slack", expectedActions: 5 },
  { id: "com.tasos.gmail", expectedActions: 4 },
  { id: "com.tasos.sysmon", expectedActions: 6 }
];

for (const { id, expectedActions } of EXPECTED_PLUGINS) {
  const sdDir = path.join(root, "plugins", `${id}.sdPlugin`);

  test(`${id}.sdPlugin manifest, bundle, icons, and Property Inspectors are valid`, () => {
    const manifestPath = path.join(sdDir, "manifest.json");
    assert.ok(fs.existsSync(manifestPath), `Missing manifest: ${manifestPath}`);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    assert.equal(manifest.UUID, id);
    assert.equal(manifest.SDKVersion, 2);
    assert.equal(manifest.Actions.length, expectedActions);

    const bundlePath = path.join(sdDir, manifest.CodePath);
    assert.ok(fs.existsSync(bundlePath), `Missing built CodePath: ${bundlePath}`);
    execFileSync("node", ["--check", bundlePath]);

    assert.ok(fs.existsSync(path.join(sdDir, `${manifest.Icon}.svg`)), "Missing plugin icon");
    assert.ok(fs.existsSync(path.join(sdDir, `${manifest.CategoryIcon}.svg`)), "Missing category icon");
    assert.ok(fs.existsSync(path.join(sdDir, "ui", "pi.css")), "Missing ui/pi.css");
    assert.ok(fs.existsSync(path.join(sdDir, "ui", "pi-core.js")), "Missing ui/pi-core.js");

    for (const act of manifest.Actions) {
      assert.ok(act.UUID.startsWith(`${id}.`), `Bad action UUID: ${act.UUID}`);
      assert.ok(fs.existsSync(path.join(sdDir, `${act.Icon}.svg`)), `Missing icon for ${act.UUID}`);
      assert.ok(
        fs.existsSync(path.join(sdDir, act.PropertyInspectorPath)),
        `Missing PI HTML for ${act.UUID}`
      );
    }
  });

  test(`${id}.streamDeckPlugin packages cleanly`, () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-pack-test-"));
    try {
      const archive = packPlugin(id, tmpDir);
      assert.ok(fs.existsSync(archive));
      const listing = execFileSync("unzip", ["-l", archive], { encoding: "utf8" });
      assert.match(listing, new RegExp(`${id}\\.sdPlugin/manifest\\.json`));
      assert.match(listing, new RegExp(`${id}\\.sdPlugin/bin/plugin\\.js`));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
}

test("parseNextMeetingFromIcs parses upcoming Teams meeting, countdown, duration, and join link", async () => {
  const { parseNextMeetingFromIcs } = await import("../.build/shared/meetings.js");
  const { renderNextMeetingSvg } = await import("../.build/shared/svg.js");

  const sampleIcs = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    "SUMMARY:Architecture Review & Sprint Sync",
    "DTSTART:20261205T154500",
    "DTEND:20261205T163000",
    "LOCATION:Microsoft Teams Meeting",
    "DESCRIPTION:Join at https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc123",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "SUMMARY:Cancelled Event",
    "STATUS:CANCELLED",
    "DTSTART:20261205T153500",
    "DTEND:20261205T155000",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const now = new Date(2026, 11, 5, 15, 30, 0);
  const meeting = parseNextMeetingFromIcs(sampleIcs, now, { teamsOnly: true });

  assert.ok(meeting, "Expected to find upcoming Teams meeting");
  assert.equal(meeting.subject, "Architecture Review & Sprint Sync");
  assert.equal(meeting.minutesUntil, 15);
  assert.equal(meeting.durationMinutes, 45);
  assert.equal(meeting.platform, "Teams");
  assert.equal(meeting.joinUrl, "https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc123");

  const svg = renderNextMeetingSvg({ brandName: "Teams", brandAccent: "#7B83EB", meeting });
  assert.match(svg, /IN 15m/);
  assert.match(svg, /15:45/);
  assert.match(svg, /Join · 45m/);
});

test("background pollers guard against auto-launching Calendar, Outlook, or Chrome", () => {
  const meetingsSrc = fs.readFileSync(path.join(root, "src", "shared", "meetings.ts"), "utf8");
  assert.match(meetingsSrc, /if application "Calendar" is not running then return ""/);
  assert.match(meetingsSrc, /if application "Microsoft Outlook" is not running then return ""/);

  const chromeSrc = fs.readFileSync(path.join(root, "src", "gmail", "chrome.ts"), "utf8");
  assert.match(chromeSrc, /if application "Google Chrome" is not running then return ""/);
});

test("sysmon telemetry parsers and native apple-temp binary work properly", async () => {
  const { parseGpuIoregOutput, parseDfOutput, getTemperatureStats } = await import(
    "../.build/sysmon/telemetry.js"
  );
  const { renderMetricCardSvg, renderOverviewSvg } = await import("../.build/sysmon/render.js");

  const gpu = parseGpuIoregOutput(
    '"PerformanceStatistics" = {"Device Utilization %"=42,"Renderer Utilization %"=38,"In use system memory"=2147483648}'
  );
  assert.equal(gpu.available, true);
  assert.equal(gpu.percent, 42);
  assert.equal(gpu.rendererPercent, 38);
  assert.equal(gpu.memoryGb, 2);

  const disk = parseDfOutput(
    "Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s5 482797652 358800000 99200000 79% /System/Volumes/Data\n",
    "/System/Volumes/Data"
  );
  assert.ok(disk);
  assert.equal(disk.percent, 79);
  assert.ok(disk.freeGb > 90 && disk.freeGb < 100);

  const temp = await getTemperatureStats();
  assert.equal(temp.available, true);
  assert.ok(temp.cpuC !== null && temp.cpuC > 10 && temp.cpuC < 120);

  const cardSvg = renderMetricCardSvg({
    title: "CPU",
    valueText: "34%",
    sublabel: "Load 1.8",
    percent: 34,
    color: "#38BDF8",
    history: [20, 28, 34]
  });
  assert.match(cardSvg, /34%/);

  const overviewSvg = renderOverviewSvg({
    cpuPercent: 34,
    gpuPercent: 42,
    ramPercent: 61,
    tempC: 48,
    unit: "C"
  });
  assert.match(overviewSvg, /48°C/);
});

test("setImageIfChanged skips identical SVG frames and resends after change or clear", async () => {
  const { setImageIfChanged, clearCachedImage } = await import("../.build/shared/svg.js");
  let sentCount = 0;
  const fakeAction = {
    id: "test-key-1",
    isKey: () => true,
    setImage: async () => {
      sentCount += 1;
    }
  };

  assert.equal(await setImageIfChanged(fakeAction, "<svg>A</svg>"), true);
  assert.equal(await setImageIfChanged(fakeAction, "<svg>A</svg>"), false);
  assert.equal(sentCount, 1);

  assert.equal(await setImageIfChanged(fakeAction, "<svg>B</svg>"), true);
  assert.equal(sentCount, 2);

  clearCachedImage("test-key-1");
  assert.equal(await setImageIfChanged(fakeAction, "<svg>B</svg>"), true);
  assert.equal(sentCount, 3);
});
