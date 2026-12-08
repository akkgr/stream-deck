import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function compileHelper(sourceRel, frameworks, outputPaths) {
  const source = path.join(root, sourceRel);
  const firstOut = path.join(root, outputPaths[0]);
  fs.mkdirSync(path.dirname(firstOut), { recursive: true });

  const fwArgs = frameworks.flatMap((fw) => ["-framework", fw]);
  execFileSync(
    "/usr/bin/clang",
    ["-fobjc-arc", "-Wall", "-Wextra", "-O2", ...fwArgs, "-o", firstOut, source],
    { stdio: "inherit" }
  );
  fs.chmodSync(firstOut, 0o755);
  console.log(`Compiled native helper: ${firstOut}`);

  for (const extraRel of outputPaths.slice(1)) {
    const dest = path.join(root, extraRel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(firstOut, dest);
    fs.chmodSync(dest, 0o755);
    console.log(`Copied native helper: ${dest}`);
  }
}

compileHelper("native/apple-temp.m", ["Foundation", "IOKit"], [
  "plugins/com.tasos.sysmon.sdPlugin/bin/apple-temp"
]);

compileHelper("native/apple-calendar.m", ["Foundation", "EventKit"], [
  "plugins/com.tasos.outlook.sdPlugin/bin/apple-calendar",
  "plugins/com.tasos.teams.sdPlugin/bin/apple-calendar"
]);
