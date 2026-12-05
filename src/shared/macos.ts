import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function escapeAppleScript(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export async function runAppleScript(script: string, timeoutMs = 8000): Promise<string> {
  const { stdout } = await execFileAsync("/usr/bin/osascript", ["-e", script], {
    timeout: timeoutMs
  });
  return stdout.trim();
}

export async function openUrl(url: string): Promise<void> {
  await execFileAsync("/usr/bin/open", [url], { timeout: 6000 });
}

export function findInstalledApp(candidates: string[]): string | null {
  const roots = [
    "/Applications",
    "/System/Applications",
    "/System/Applications/Utilities",
    path.join(os.homedir(), "Applications")
  ];

  for (const raw of candidates) {
    const name = raw.trim();
    if (!name) continue;
    const bundleName = name.endsWith(".app") ? name : `${name}.app`;
    for (const root of roots) {
      if (fs.existsSync(path.join(root, bundleName))) {
        return name.replace(/\.app$/i, "");
      }
    }
  }
  return null;
}

export async function launchOrFocusApp(candidates: string[]): Promise<string> {
  const chosen = findInstalledApp(candidates) ?? candidates[0];
  if (!chosen) throw new Error("No application specified");
  try {
    await execFileAsync("/usr/bin/open", ["-a", chosen], { timeout: 8000 });
    await runAppleScript(`tell application "${escapeAppleScript(chosen)}" to activate`, 4000).catch(() => {});
  } catch {
    await runAppleScript(`tell application "${escapeAppleScript(chosen)}" to activate`, 5000);
  }
  return chosen;
}

export async function getFrontmostAppName(): Promise<string | null> {
  try {
    const out = await runAppleScript(
      'tell application "System Events" to get name of first application process whose frontmost is true',
      2500
    );
    return out || null;
  } catch {
    return null;
  }
}

async function getStatusLabelViaLsAppInfo(appName: string): Promise<string | null> {
  try {
    let target = appName;
    try {
      const { stdout: asnOut } = await execFileAsync(
        "/usr/bin/lsappinfo",
        ["find", `LSDisplayName=${appName}`],
        { timeout: 2000 }
      );
      const asn = asnOut.trim();
      if (asn && !asn.includes("[ NULL ]")) {
        target = asn;
      }
    } catch {
      // Fall back to direct name lookup below.
    }

    const { stdout } = await execFileAsync(
      "/usr/bin/lsappinfo",
      ["info", "-only", "StatusLabel", target],
      { timeout: 2000 }
    );
    const match = stdout.match(/"label"\s*=\s*"([^"]+)"/);
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  } catch {
    // Ignore and fall back to System Events.
  }
  return null;
}

export async function getDockBadge(dockNames: string[]): Promise<string | null> {
  // 1. Try lsappinfo first (works without Accessibility permissions inside GUI sessions)
  for (const raw of dockNames) {
    const name = raw.trim();
    if (!name) continue;
    const label = await getStatusLabelViaLsAppInfo(name);
    if (label) return label;
  }

  // 2. Fall back to Dock Accessibility attribute via System Events
  for (const raw of dockNames) {
    const name = raw.trim();
    if (!name) continue;
    const escaped = escapeAppleScript(name);
    const script = `
      tell application "System Events"
        tell process "Dock"
          try
            set badgeVal to value of attribute "AXStatusLabel" of UI element "${escaped}" of list 1
            if badgeVal is missing value then
              return ""
            end if
            return badgeVal as text
          on error
            return ""
          end try
        end tell
      end tell
    `;
    try {
      const result = await runAppleScript(script, 2500);
      if (result) return result;
    } catch {
      return null;
    }
  }
  return null;
}

export async function sendAppShortcut(
  appCandidates: string[],
  keyChar: string,
  modifiers: string[],
  options: { returnToPreviousApp?: boolean; delaySec?: number } = {}
): Promise<void> {
  const returnToPrevious = Boolean(options.returnToPreviousApp);
  const delaySec = options.delaySec ?? 0.18;
  const previousApp = returnToPrevious ? await getFrontmostAppName() : null;
  const targetApp = findInstalledApp(appCandidates) ?? appCandidates[0];
  const modClause = modifiers.map((m) => `${m} down`).join(", ");

  const script = `
    tell application "${escapeAppleScript(targetApp)}" to activate
    delay ${delaySec}
    tell application "System Events"
      keystroke "${escapeAppleScript(keyChar)}" using {${modClause}}
    end tell
  `;
  await runAppleScript(script, 5000);

  if (
    previousApp &&
    !appCandidates.some((c) => previousApp.toLowerCase().includes(c.toLowerCase().split(" ")[0]))
  ) {
    await runAppleScript(
      `delay 0.12\ntell application "${escapeAppleScript(previousApp)}" to activate`,
      3000
    ).catch(() => {});
  }
}
