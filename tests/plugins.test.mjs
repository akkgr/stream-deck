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
  { id: "com.tasos.gmail", expectedActions: 4 }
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
  assert.match(svg, /45m · Join/);
});
