import { escapeAppleScript, runAppleScript } from "../shared/macos";

export async function focusOrOpenChromeTab(
  url: string,
  matchPattern: string,
  options: { alwaysNewTab?: boolean; navigateExisting?: boolean } = {}
): Promise<void> {
  const escapedUrl = escapeAppleScript(url);
  const escapedPattern = escapeAppleScript(matchPattern);

  if (options.alwaysNewTab) {
    const script = `
      tell application "Google Chrome"
        activate
        if (count of windows) is 0 then
          make new window
          set URL of active tab of front window to "${escapedUrl}"
        else
          tell front window
            make new tab with properties {URL:"${escapedUrl}"}
          end tell
        end if
      end tell
    `;
    await runAppleScript(script, 8000);
    return;
  }

  const navLine = options.navigateExisting ? `set URL of t to "${escapedUrl}"` : "";
  const script = `
    tell application "Google Chrome"
      activate
      set foundTab to false
      repeat with w in windows
        set tabIndex to 1
        repeat with t in tabs of w
          if (URL of t) contains "${escapedPattern}" then
            ${navLine}
            set active tab index of w to tabIndex
            set index of w to 1
            set foundTab to true
            exit repeat
          end if
          set tabIndex to tabIndex + 1
        end repeat
        if foundTab then exit repeat
      end repeat

      if not foundTab then
        if (count of windows) is 0 then
          make new window
          set URL of active tab of front window to "${escapedUrl}"
        else
          tell front window
            make new tab with properties {URL:"${escapedUrl}"}
          end tell
        end if
      end if
    end tell
  `;
  await runAppleScript(script, 8000);
}

/**
 * Reads Gmail unread count directly from any open Google Chrome Gmail tab title,
 * e.g. "Inbox (4) - you@gmail.com - Gmail" -> "4".
 * Works with zero OAuth / API credentials when Chrome has Gmail open.
 */
export async function getGmailUnreadFromChrome(accountIndex = 0): Promise<string | null> {
  const pattern = `mail.google.com/mail/u/${accountIndex}`;
  const script = `
    if application "Google Chrome" is not running then return ""
    tell application "Google Chrome"
      repeat with w in windows
        repeat with t in tabs of w
          set u to URL of t
          if u contains "${escapeAppleScript(pattern)}" or u contains "mail.google.com/mail/" then
            if u contains "${escapeAppleScript(pattern)}" then
              return title of t
            end if
          end if
        end repeat
      end repeat
      if ${accountIndex} is 0 then
        repeat with w in windows
          repeat with t in tabs of w
            if (URL of t) contains "mail.google.com" then
              return title of t
            end if
          end repeat
        end repeat
      end if
    end tell
    return ""
  `;
  try {
    const title = await runAppleScript(script, 3000);
    if (!title) return null;
    // Matches "Inbox (12) - ..." or "Unread (3) - ..." or "(5) Gmail"
    const match = title.match(/\((\d[\d,]*)\)/);
    if (!match) return null;
    const count = Number.parseInt(match[1].replace(/,/g, ""), 10);
    if (!Number.isFinite(count) || count <= 0) return null;
    return count > 99 ? "99+" : String(count);
  } catch {
    return null;
  }
}

/**
 * Optional fallback: fetches unread count from Gmail's Atom feed using a Google App Password.
 * Works even when Google Chrome is completely closed.
 */
export async function getGmailUnreadFromAtom(email: string, appPassword: string): Promise<string | null> {
  const auth = Buffer.from(`${email}:${appPassword.replace(/\s+/g, "")}`, "utf8").toString("base64");
  const res = await fetch("https://mail.google.com/mail/feed/atom", {
    headers: { Authorization: `Basic ${auth}` }
  });
  if (!res.ok) {
    throw new Error(`Gmail Atom feed HTTP ${res.status}`);
  }
  const xml = await res.text();
  const match = xml.match(/<fullcount>(\d+)<\/fullcount>/i);
  if (!match) return null;
  const count = Number.parseInt(match[1], 10);
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}
