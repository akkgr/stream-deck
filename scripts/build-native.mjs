import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const source = path.join(root, "native", "apple-temp.m");
const outDir = path.join(root, "plugins", "com.tasos.sysmon.sdPlugin", "bin");
const outBin = path.join(outDir, "apple-temp");

fs.mkdirSync(outDir, { recursive: true });

execFileSync(
  "/usr/bin/clang",
  [
    "-fobjc-arc",
    "-Wall",
    "-Wextra",
    "-O2",
    "-framework",
    "Foundation",
    "-framework",
    "IOKit",
    "-o",
    outBin,
    source
  ],
  { stdio: "inherit" }
);

fs.chmodSync(outBin, 0o755);
console.log(`Compiled native temperature helper: ${outBin}`);
