import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import path from "node:path";

const isWatching = Boolean(process.env.ROLLUP_WATCH);

const targets = [
  { name: "outlook", input: ".build/outlook/plugin.js", sdPlugin: "plugins/com.tasos.outlook.sdPlugin" },
  { name: "teams", input: ".build/teams/plugin.js", sdPlugin: "plugins/com.tasos.teams.sdPlugin" },
  { name: "slack", input: ".build/slack/plugin.js", sdPlugin: "plugins/com.tasos.slack.sdPlugin" },
  { name: "gmail", input: ".build/gmail/plugin.js", sdPlugin: "plugins/com.tasos.gmail.sdPlugin" },
  { name: "sysmon", input: ".build/sysmon/plugin.js", sdPlugin: "plugins/com.tasos.sysmon.sdPlugin" }
];

/** @type {import("rollup").RollupOptions[]} */
const configs = targets.map(({ input, sdPlugin }) => ({
  input,
  output: {
    file: `${sdPlugin}/bin/plugin.js`,
    format: "esm",
    sourcemap: isWatching,
    sourcemapPathTransform: (relativeSourcePath, sourcemapPath) => {
      return path.resolve(path.dirname(sourcemapPath), relativeSourcePath);
    }
  },
  plugins: [
    nodeResolve({
      browser: false,
      exportConditions: ["node"],
      preferBuiltins: true,
      extensions: [".mjs", ".js", ".json"]
    }),
    commonjs(),
    {
      name: "emit-module-package-file",
      generateBundle() {
        this.emitFile({
          fileName: "package.json",
          source: JSON.stringify({ type: "module" }, null, 2),
          type: "asset"
        });
      }
    }
  ],
  external: []
}));

export default configs;
