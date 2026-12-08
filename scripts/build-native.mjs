import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const CALENDAR_INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>apple-calendar</string>
  <key>CFBundleIdentifier</key>
  <string>com.tasos.streamdeck.calendar-helper</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>StreamDeck Calendar Helper</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.1</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSBackgroundOnly</key>
  <false/>
  <key>LSUIElement</key>
  <true/>
  <key>NSCalendarsFullAccessUsageDescription</key>
  <string>Reads upcoming meetings from your synced macOS calendars to display live countdowns on Stream Deck.</string>
  <key>NSCalendarsUsageDescription</key>
  <string>Reads upcoming meetings from your synced macOS calendars to display live countdowns on Stream Deck.</string>
</dict>
</plist>
`;

function compileBinary(sourceRel, frameworks, outputPath) {
  const source = path.join(root, sourceRel);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const fwArgs = frameworks.flatMap((fw) => ["-framework", fw]);
  execFileSync(
    "/usr/bin/clang",
    ["-fobjc-arc", "-Wall", "-Wextra", "-O2", ...fwArgs, "-o", outputPath, source],
    { stdio: "inherit" }
  );
  fs.chmodSync(outputPath, 0o755);
}

function buildCalendarAppBundle(bundleDest) {
  fs.rmSync(bundleDest, { recursive: true, force: true });
  const macosDir = path.join(bundleDest, "Contents", "MacOS");
  fs.mkdirSync(macosDir, { recursive: true });

  fs.writeFileSync(path.join(bundleDest, "Contents", "Info.plist"), CALENDAR_INFO_PLIST, "utf8");
  const binPath = path.join(macosDir, "apple-calendar");
  compileBinary("native/apple-calendar.m", ["Foundation", "EventKit"], binPath);

  execFileSync("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", bundleDest], {
    stdio: "pipe"
  });
  console.log(`Built & signed calendar helper app: ${bundleDest}`);
}

// 1. System Monitor native IOKit helper
const appleTempOut = path.join(root, "plugins", "com.tasos.sysmon.sdPlugin", "bin", "apple-temp");
compileBinary("native/apple-temp.m", ["Foundation", "IOKit"], appleTempOut);
console.log(`Compiled native helper: ${appleTempOut}`);

// 2. Outlook & Teams EventKit .app helper bundles (LSUIElement=true, signed with NSCalendarsFullAccessUsageDescription)
for (const sdPlugin of ["com.tasos.outlook.sdPlugin", "com.tasos.teams.sdPlugin"]) {
  const legacyBin = path.join(root, "plugins", sdPlugin, "bin", "apple-calendar");
  if (fs.existsSync(legacyBin)) fs.rmSync(legacyBin, { force: true });
  const appDest = path.join(root, "plugins", sdPlugin, "bin", "AppleCalendarHelper.app");
  buildCalendarAppBundle(appDest);
}
