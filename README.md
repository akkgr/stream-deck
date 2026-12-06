# Stream Deck Plugins for Outlook, Teams, Slack, Gmail & System Monitor (macOS)

Five standalone Elgato Stream Deck SDK v2 plugins built with TypeScript for macOS — install any combination of them directly into the Elgato Stream Deck app.

## Included Plugins

### 1. Microsoft Outlook (`plugins/com.tasos.outlook.sdPlugin`)
- **Focus Outlook + Unread**: Focuses Outlook and displays live unread badge count (Inbox AppleScript with Dock badge fallback).
- **New Email**: Opens a compose window with optional preset `To`, `CC`, and `Subject`.
- **Switch View**: Jumps directly to **Mail** (`Cmd+1`), **Calendar** (`Cmd+2`), **Contacts** (`Cmd+3`), or **To Do** (`Cmd+4`).
- **New Meeting**: Opens a new Calendar event with optional default title & duration.
- **Next Meeting Countdown**: Rich 144×144 info card showing live countdown (`LIVE NOW`, `IN 12m`), start time, 2-line title, duration, platform/location, and one-tap join link (supports ICS Calendar URL, Outlook AppleScript, and macOS Calendar).

### 2. Microsoft Teams (`plugins/com.tasos.teams.sdPlugin`)
- **Focus Teams + Badge**: Launches/focuses Teams and shows live Dock unread count.
- **Call Control**: Toggle **Mute** (`Cmd+Shift+M`), **Camera** (`Cmd+Shift+O`), **Raise Hand** (`Cmd+Shift+K`), **Background Blur** (`Cmd+Shift+P`), **Accept Call** (`Cmd+Shift+S`), or **Leave Call** (`Cmd+Shift+H`) from any app with optional auto-return to your previous window.
- **Jump to Section**: Open **Activity**, **Chat**, **Teams**, **Calendar**, **Calls**, or **New Chat**.
- **Set Status**: One-tap `/available`, `/busy`, `/dnd`, `/brb`, or `/away` via Teams' command bar (`Cmd+E`).
- **Next Meeting Info**: Rich 144×144 info card showing live countdown, start time, 2-line title, duration, and one-tap Join (supports ICS URL, Outlook AppleScript, and macOS Calendar, with optional Teams-only filter).

### 3. Slack (`plugins/com.tasos.slack.sdPlugin`)
- **Focus Slack + Badge**: Launches/focuses Slack and shows live Dock unread count.
- **Status Preset**: Sets or clears Slack status text, emoji, expiration, and optional DND snooze.
- **Do Not Disturb (Live)**: Polls `dnd.info`, displays remaining snooze minutes, and toggles snooze on/off.
- **Presence Toggle (Live)**: Polls `users.getPresence` and toggles **Active / Away**.
- **Quick Action / Channel**: Opens **All Unreads** (`Cmd+Shift+A`), **Quick Switcher** (`Cmd+K`), toggles **Huddle** (`Cmd+Shift+H`), or opens a specific `slack://` channel/DM deep link.

### 4. Gmail (`plugins/com.tasos.gmail.sdPlugin`) — No Desktop App Required
- **Gmail Inbox + Unread**: Focuses your existing Gmail tab in **Google Chrome** (or opens it, with multi-account `u/0`, `u/1` support) and shows a live red unread badge automatically parsed from your Chrome tab title — plus optional Gmail Atom feed support (with a Google App Password) so badges even update while Chrome is closed.
- **Compose Email**: Opens a new Gmail compose tab with optional preset `To`, `CC`, and `Subject`.
- **Folder / Search**: Jumps to **Unread**, **Starred**, **Sent**, **Drafts**, **Snoozed**, or any custom Gmail search query.
- **Google Calendar**: Focuses or opens your Google Calendar tab in Chrome.

### 5. System Monitor (`plugins/com.tasos.sysmon.sdPlugin`)
- **CPU Usage**: Live %, 1-min load average, and rolling sparkline graph.
- **GPU Usage**: Live Apple Silicon / macOS `IOAccelerator` GPU utilization %, in-use GPU memory, and sparkline.
- **Memory (RAM)**: Live RAM % and Used / Total GB matching Activity Monitor (Active + Wired + Compressed).
- **Disk Usage**: True macOS APFS `/System/Volumes/Data` % used and GB free (configurable for external drives too).
- **Temperature**: Live CPU/SoC, Peak Die, GPU, or Battery temperature in °C or °F via bundled native Apple Silicon `IOHIDEventSystemClient` helper (no `sudo` required; tap to toggle °C / °F).
- **All-in-One Overview**: Compact 4-row dashboard showing CPU, GPU, RAM, and Temperature on a single key.

## Build & Install

1. **Build and package all 3 plugins:**
   ```bash
   pnpm install
   pnpm run build:all
   ```
2. **Add to Elgato Stream Deck** (pick either method):
   - **Double-click installers (easiest)**: Double-click any of the generated files in `dist/`:
     - `dist/com.tasos.outlook.streamDeckPlugin`
     - `dist/com.tasos.teams.streamDeckPlugin`
     - `dist/com.tasos.slack.streamDeckPlugin`
     - `dist/com.tasos.gmail.streamDeckPlugin`
     - `dist/com.tasos.sysmon.streamDeckPlugin`
   - **Live dev symlink**: Link all three (or specific ones) into `~/Library/Application Support/com.elgato.StreamDeck/Plugins/`:
     ```bash
     pnpm run link              # link all 3
     pnpm run link outlook      # or link just one
     ```
     Then restart the Elgato Stream Deck app.

## Permissions & Optional Setup

- **macOS Accessibility & Automation**: Grant **Elgato Stream Deck** access under **System Settings → Privacy & Security → Accessibility / Automation** for Dock unread badges and Teams/Outlook/Slack shortcuts.
- **Slack API Token** *(for Status, DND, and Presence keys)*: Create a Slack app with User OAuth Token (`xoxp-...`) scopes `users.profile:write`, `dnd:read`, `dnd:write`, `users:read`, `users:write`. Paste it into any Slack button's settings once — it automatically shares across all Slack actions.
