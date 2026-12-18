// Adapter between Claude Code hooks and guard.mjs.
// Usage: node claude-hook.mjs pre | prompt | session | audit
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { classifyTool, planAutoStatus, RULES_TEXT } from "./guard.mjs";

const mode = process.argv[2];
let raw = "";
for await (const chunk of process.stdin) raw += chunk;
let data = {};
try { data = JSON.parse(raw || "{}"); } catch { /* handled per mode */ }

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const out = (obj) => console.log(JSON.stringify(obj));

function git(...args) {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function tamperWarnings() {
  const warnings = [];
  if (git("config", "core.hooksPath") !== ".githooks") warnings.push("git core.hooksPath is not .githooks, so commit and push hooks are OFF. Run: git config core.hooksPath .githooks");
  for (const f of [".githooks/pre-commit", ".githooks/pre-push"]) {
    const p = path.join(root, f);
    try { fs.accessSync(p, fs.constants.X_OK); } catch { warnings.push(`${f} is missing or not executable.`); }
  }
  for (const f of [".agents/guard/guard.mjs", ".agents/guard/claude-hook.mjs", ".agents/guard/scan-staged.mjs", ".claude/settings.json"]) {
    if (!fs.existsSync(path.join(root, f))) warnings.push(`${f} is missing.`);
  }
  try {
    const s = JSON.parse(fs.readFileSync(path.join(root, ".claude/settings.json"), "utf8"));
    if (!s.hooks?.PreToolUse) warnings.push(".claude/settings.json has no PreToolUse hook.");
    if (s.permissions?.disableBypassPermissionsMode !== "disable") warnings.push("Bypass permissions mode is not disabled.");
  } catch {
    warnings.push(".claude/settings.json cannot be read.");
  }
  const changed = git("status", "--porcelain", "--", ".agents", ".githooks", ".claude/settings.json", ".codex", ".github/workflows/guard.yml");
  if (changed) warnings.push("Guard files have uncommitted changes:\n" + changed);
  return warnings;
}

if (mode === "prompt") {
  out({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: RULES_TEXT } });
} else if (mode === "session") {
  const warnings = tamperWarnings();
  const auto = planAutoStatus(root);
  const autoText = auto.active ? `\nPLAN-AUTO is ON until ${auto.expiresAt} (${auto.scope ?? "plan work"}). Commit, push, DB deletes, live DB, secrets, outside-folder paths and deploys still stop.` : "";
  const text = (warnings.length
    ? "GUARDRAIL WARNING:\n- " + warnings.join("\n- ")
    : "Guardrails check passed: hooks path, hook files and settings are in place.") + autoText;
  out({
    systemMessage: text,
    hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `${RULES_TEXT}\n\n${text}` },
  });
} else if (mode === "audit") {
  try {
    const input = data.tool_input || {};
    const entry = {
      ts: new Date().toISOString(),
      tool: data.tool_name,
      target: String(input.command || input.file_path || input.notebook_path || input.path || input.url || input.query || "").slice(0, 500),
    };
    fs.appendFileSync(path.join(root, ".agents", "audit.log"), JSON.stringify(entry) + "\n");
  } catch { /* logging must never break the session */ }
} else if (mode === "pre") {
  const result = data.tool_name
    ? classifyTool(data.tool_name, data.tool_input || {}, { root, cwd: data.cwd || root })
    : { decision: "ask", reason: "Guard could not read the hook input." };
  out({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: result.decision,
      permissionDecisionReason: result.reason,
    },
  });
}
