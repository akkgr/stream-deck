import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const ALL_PLUGINS = {
  outlook: "com.tasos.outlook.sdPlugin",
  teams: "com.tasos.teams.sdPlugin",
  slack: "com.tasos.slack.sdPlugin",
  gmail: "com.tasos.gmail.sdPlugin",
  sysmon: "com.tasos.sysmon.sdPlugin"
};

const args = process.argv.slice(2);
const noRestart = args.includes("--no-restart");
const noBuild = args.includes("--no-build");
const requested = args.filter((a) => !a.startsWith("--")).map((s) => s.toLowerCase());
const keys = requested.length > 0 ? requested : Object.keys(ALL_PLUGINS);

if (!noBuild) {
  console.log("Building native helpers and plugin bundles...");
  execFileSync("node", [path.join(root, "scripts", "build-native.mjs")], { cwd: root, stdio: "inherit" });
  execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.build.json"], {
    cwd: root,
    stdio: "inherit"
  });
  execFileSync(path.join(root, "node_modules", ".bin", "rollup"), ["-c", "rollup.config.mjs"], {
    cwd: root,
    stdio: "inherit"
  });
}

const pluginsRoot = path.join(os.homedir(), "Library", "Application Support", "com.elgato.StreamDeck", "Plugins");
fs.mkdirSync(pluginsRoot, { recursive: true });

if (!noRestart) {
  console.log("Stopping Elgato Stream Deck...");
  try {
    execFileSync("/usr/bin/osascript", ["-e", 'tell application "Elgato Stream Deck" to quit'], {
      timeout: 5000
    });
    // Wait briefly so Stream Deck cleanly shuts down plugin processes
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
  } catch {
    // Ignore if Stream Deck wasn't running
  }
}

for (const key of keys) {
  const folder = ALL_PLUGINS[key];
  if (!folder) {
    console.error(`Unknown plugin "${key}". Choose from: ${Object.keys(ALL_PLUGINS).join(", ")}`);
    process.exit(1);
  }

  const source = path.join(root, "plugins", folder);
  if (!fs.existsSync(path.join(source, "bin", "plugin.js"))) {
    console.error(`Plugin "${folder}" is not built yet. Run \`pnpm run build:all\` first.`);
    process.exit(1);
  }

  const target = path.join(pluginsRoot, folder);
  if (fs.existsSync(target) || fs.lstatSync(target, { throwIfNoEntry: false })) {
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink() && fs.readlinkSync(target) === source) {
      console.log(`Updated (live symlink): ${folder}`);
      continue;
    }
    fs.rmSync(target, { recursive: true, force: true });
  }

  fs.symlinkSync(source, target, "dir");
  console.log(`Linked: ${folder} -> ${source}`);
}

if (!noRestart) {
  console.log("Relaunching Elgato Stream Deck...");
  try {
    execFileSync("/usr/bin/open", ["-a", "Elgato Stream Deck"], { timeout: 5000 });
  } catch {
    console.log("Please open Elgato Stream Deck manually.");
  }
}

console.log("Done! All button layouts and settings are preserved.");
