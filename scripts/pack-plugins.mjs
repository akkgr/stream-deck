import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const pluginsDir = path.join(root, "plugins");
const distDir = path.join(root, "dist");

const PLUGIN_IDS = [
  "com.tasos.outlook",
  "com.tasos.teams",
  "com.tasos.slack",
  "com.tasos.gmail",
  "com.tasos.sysmon"
];

export function packPlugin(pluginId, outDir = distDir) {
  const sdPluginName = `${pluginId}.sdPlugin`;
  const sourceDir = path.join(pluginsDir, sdPluginName);
  if (!fs.existsSync(path.join(sourceDir, "bin", "plugin.js"))) {
    throw new Error(`Missing built bundle for ${sdPluginName}. Run build first.`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const outputPath = path.join(outDir, `${pluginId}.streamDeckPlugin`);
  if (fs.existsSync(outputPath)) {
    fs.unlinkSync(outputPath);
  }

  execFileSync("zip", ["-rq", outputPath, sdPluginName, "-x", `${sdPluginName}/logs/*`, "*.DS_Store"], {
    cwd: pluginsDir
  });

  return outputPath;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const id of PLUGIN_IDS) {
    const out = packPlugin(id);
    console.log(`Packaged: ${out}`);
  }
}
