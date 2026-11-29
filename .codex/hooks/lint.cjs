const { spawnSync } = require("node:child_process");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "../..");

function report(message) {
  console.log(JSON.stringify({
    hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: message },
  }));
}

function main() {
  const event = JSON.parse(readFileSync(0, "utf8"));
  const patch = event.tool_input?.command;
  if (process.platform !== "win32" || event.tool_name !== "apply_patch" ||
      typeof patch !== "string" || typeof event.tool_response !== "string" ||
      !/^Exit code: 0(?:\r?\n|$)/.test(event.tool_response) ||
      !event.tool_response.includes("Success. Updated the following files:")) return;

  const packages = new Set();
  for (const match of patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm)) {
    const absolute = path.resolve(event.cwd, match[1].trim());
    const relative = path.relative(projectRoot, absolute).replaceAll("\\", "/");
    const source = /^(frontend|backend)\/src\/.+\.[cm]?[jt]sx?$/i.exec(relative);
    if (source) packages.add(source[1].toLowerCase());
  }

  const envNames = /^(path|pathext|comspec|systemroot|windir|systemdrive|userprofile|appdata|localappdata|programfiles(?:\(x86\))?|programdata|temp|tmp|os|homedrive|homepath|codex_home)$/i;
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => envNames.test(name)));
  env.NoDefaultCurrentDirectoryInExePath = "1";

  const messages = [];
  for (const name of packages) {
    const eslint = name + "/node_modules/eslint/bin/eslint.js";
    if (!existsSync(path.join(projectRoot, eslint))) {
      messages.push(name + ": ESLint is missing. Install the project dependencies first.");
      continue;
    }

    // Only fixed package names cross the shell boundary. The patch is never executed.
    const command = "codex.cmd sandbox --include-managed-config --permission-profile petalog -- " +
      "node --permission --allow-fs-read=* " + eslint + " " + name + "/src";
    const result = spawnSync(path.join(process.env.SystemRoot, "System32", "cmd.exe"),
      ["/d", "/c", command],
      { cwd: projectRoot, env, encoding: "utf8", timeout: 25_000, windowsHide: true });

    if (result.status === 0) {
      messages.push(name + ": ESLint passed.");
    } else {
      const output = [result.error?.code, result.stderr, result.stdout].filter(Boolean).join("\n").trim();
      messages.push(name + ": ESLint did not pass or could not start.\n" + output.slice(0, 4000));
    }
  }
  if (messages.length) report(messages.join("\n"));
}

try {
  main();
} catch {
  report("The Petalog lint hook could not process the event.");
}
