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

const requested = process.argv.slice(2).map((s) => s.toLowerCase());
const keys = requested.length > 0 ? requested : Object.keys(ALL_PLUGINS);
const pluginsRoot = path.join(os.homedir(), "Library", "Application Support", "com.elgato.StreamDeck", "Plugins");

fs.mkdirSync(pluginsRoot, { recursive: true });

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
  if (fs.existsSync(target)) {
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink() && fs.readlinkSync(target) === source) {
      console.log(`Already linked: ${folder}`);
      continue;
    }
    console.error(`Target already exists at ${target}. Remove it before linking.`);
    process.exit(1);
  }

  fs.symlinkSync(source, target, "dir");
  console.log(`Linked: ${target} -> ${source}`);
}

console.log("\nRestart the Elgato Stream Deck app to load the linked plugin(s).");
