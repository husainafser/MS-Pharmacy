// Shared guardrail logic for every coding agent. No dependencies.
// classify*() returns { decision: "allow" | "ask" | "deny", reason }.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const APPROVAL_VAR = "GUARD_APPROVED";

export const RULES_TEXT = [
  "PROJECT GUARDRAILS (see AGENTS.md):",
  "1. Do not execute anything without the user's permission.",
  "2. Do not commit or push without the user's permission.",
  "3. Do not delete data in the database without the user's permission.",
  "4. Stay inside this folder. Ask the user if you need anything outside it.",
  "5. Do not create or execute anything without a plan the user approved.",
].join("\n");

const READ_ONLY_CMDS = new Set([
  "ls", "pwd", "cat", "head", "tail", "wc", "grep", "rg", "file", "stat", "du", "tree",
  "which", "date", "whoami", "echo", "sort", "uniq", "cut", "diff", "basename", "dirname",
  "realpath", "true", "false",
]);
const GIT_READ_ONLY = new Set([
  "status", "diff", "log", "show", "ls-files", "rev-parse", "blame", "describe", "shortlog",
]);
const FIND_BAD = /^-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/;

const DB_DESTRUCTIVE = [
  /\bdelete\s+from\b/i,
  /\bdrop\s+(table|database|schema|index|view|type|column|constraint|extension)\b/i,
  /\btruncate\b/i,
  /\balter\s+table\b[^;]*\bdrop\b/i,
  /\bdrizzle-kit\s+(push|drop)\b/i,
  /\brm\b[^\n;|&]*\.local\b/i,
  /\bdocker(-|\s+)compose\b[^\n;|&]*\bdown\b[^\n;|&]*(\s-\w*v\w*|--volumes)\b/i,
  /\bdocker\s+volume\s+(rm|remove|prune)\b/i,
  /\bdocker\s+(system|container)\s+prune\b/i,
];
const DB_WRITE_CMD = /\b(db:migrate|db:seed|db:repair-migrations|products:import|db:local|npm\s+run\s+staff|drizzle-kit\s+migrate|psql)\b|scripts\/(?:(?:db|data|admin)\/)?(migrate|repair-migrations|import-products|staff|local-db)\.ts|src\/db\/seed\.ts/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const REMOTE_CMDS = new Set(["vercel", "gh", "ssh", "scp", "sftp", "rsync", "curl", "wget", "nc", "ncat", "telnet", "ftp", "aws", "gcloud", "az", "heroku", "flyctl", "netlify", "docker", "kubectl", "terraform"]);
const DEP_SUBCMDS = new Set(["install", "i", "add", "uninstall", "remove", "rm", "update", "upgrade", "ci", "link", "dedupe", "prune"]);
const GIT_DESTRUCTIVE = new Set(["reset", "clean", "checkout", "restore", "stash", "rebase", "filter-branch", "update-ref", "reflog", "gc", "rm", "mv", "merge", "cherry-pick", "revert", "switch", "worktree", "submodule", "apply", "am"]);
const SECRET_FILE = /(^|\/)(\.env(\.(?!example$)[^/\s]+)?|\.npmrc|\.netrc|\.pgpass|id_(rsa|ed25519|ecdsa|dsa)|[^/\s]+\.(pem|key|p12|pfx))$/;

// ---------- plan-auto switch ----------
// A user-created, expiring file that lets routine work run without prompts while a plan is executed.
// Only decisions marked `auto: true` are affected. Commit, push, DB deletes, live databases,
// secrets, paths outside the folder, deploy and remote commands, and edits to guard files are never auto.
// The file must be created by the user's approval (writes to .agents/ always ask). Hard cap: 24 hours.
export const PLAN_AUTO_FILE = ".agents/guard/plan-auto.json";
const PLAN_AUTO_MAX_MS = 24 * 60 * 60 * 1000;

export function planAutoStatus(root, now = Date.now()) {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(root, PLAN_AUTO_FILE), "utf8"));
    if (cfg.enabled !== true) return { active: false };
    const created = Date.parse(cfg.createdAt);
    const expires = Math.min(Date.parse(cfg.expiresAt), created + PLAN_AUTO_MAX_MS);
    if (!Number.isFinite(created) || !Number.isFinite(expires)) return { active: false };
    return { active: now < expires, expiresAt: new Date(expires).toISOString(), scope: cfg.scope };
  } catch {
    return { active: false };
  }
}

// ---------- paths ----------

function expandHome(p) {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return p;
}

export function isInside(root, target) {
  const rel = path.relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function isAllowedOutside(root, target) {
  const home = os.homedir();
  const slug = root.replace(/[/.]/g, "-");
  const memory = path.join(home, ".claude", "projects", slug, "memory");
  const plans = path.join(home, ".claude", "plans");
  return [memory, plans].some((d) => isInside(d, target));
}

export function pathOutside(root, cwd, p) {
  if (!p || p === "/dev/null") return false;
  const abs = path.resolve(cwd, expandHome(p));
  if (isInside(root, abs)) return false;
  return !isAllowedOutside(root, abs);
}

// ---------- command parsing ----------

// Command text without heredoc bodies and quoted strings, so harmless text
// such as a commit message does not trigger a rule. Shell wrappers keep the full text.
export function skeleton(cmd) {
  if (/\b(sh|bash|zsh|dash)\s+-\w*c\b|\beval\b|\bxargs\b|\b(python3?|node|perl|ruby)\s+-\w*[ce]\b/.test(cmd)) return cmd;
  return cmd
    .replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2\b/g, " ")
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'[^']*'/g, "''");
}

function splitSegments(cmd) {
  return cmd.split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter(Boolean);
}

function words(seg) {
  return (seg.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((w) => w.replace(/^["']|["']$/g, ""));
}

function leadWords(seg) {
  const w = words(seg);
  while (w.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]) || ["env", "command", "time", "nohup"].includes(w[0]))) w.shift();
  return w;
}

function isReadOnlySegment(seg) {
  const w = words(seg);
  if (w.length === 0) return true;
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0])) return false;
  const cmd = w[0];
  if (cmd === "git") {
    const sub = w.slice(1).find((x) => !x.startsWith("-"));
    if (GIT_READ_ONLY.has(sub)) return !w.some((x) => /^--output/.test(x));
    if (sub === "branch") return w.slice(1).every((x) => ["branch", "-a", "-r", "-v", "-vv", "--list", "--show-current"].includes(x));
    if (sub === "remote") return w.slice(1).every((x) => ["remote", "-v"].includes(x));
    if (sub === "config") return w.includes("--get") || w.includes("--list");
    return false;
  }
  if (cmd === "find") return !w.some((x) => FIND_BAD.test(x));
  if (cmd === "node" || cmd === "npm") return w.length === 2 && ["-v", "--version"].includes(w[1]);
  return READ_ONLY_CMDS.has(cmd);
}

function hasUnsafeShell(cmd) {
  if (/\$\(|`|<\(|>\(/.test(cmd)) return true;
  const stripped = cmd.replace(/2>&1|&>\s*\/dev\/null|>\s*\/dev\/null|2>\s*\/dev\/null/g, "");
  return />/.test(stripped);
}

function pathTokens(cmd) {
  return cmd
    .split(/[\s'"=:,]+/)
    .filter((t) => (t.startsWith("/") && !t.startsWith("//")) || t.startsWith("~") || /(^|\/)\.\.(\/|$)/.test(t) || /^\$\{?HOME\b/.test(t));
}

// ---------- database ----------

function parseEnvFile(file) {
  try {
    const out = {};
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
    return out;
  } catch {
    return {};
  }
}

// Returns the database host the scripts would use. Never returns the password.
export function databaseHost(root, env = process.env) {
  const url = env.DATABASE_URL || parseEnvFile(path.join(root, ".env")).DATABASE_URL;
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

// ---------- Bash ----------

export function classifyBash(command, { root, cwd, env = process.env }) {
  const cmd = command || "";
  const skel = skeleton(cmd);
  const touchesApproval = new RegExp(`\\b${APPROVAL_VAR}\\b`).test(skel);
  const isGitWrite = /\bgit\b[^\n;|&]*\b(commit|push)\b/.test(skel);
  const segs = splitSegments(skel).map(leadWords);

  // Hard blocks
  if (/--no-verify\b|core\.hooksPath|\bgit\s+commit\b[^\n;|&]*\s-n\b/.test(skel)) {
    return { decision: "deny", reason: "Skipping or changing git hooks is not allowed." };
  }
  if (/\bguard:approve\b|\bnode\s+\S*approve\.mjs\b|guard-approval/.test(skel)) {
    return { decision: "deny", reason: "Only you can approve a commit or push, in your own terminal (npm run guard:approve). Agents must never run it or touch .git/guard-approval." };
  }
  if (touchesApproval && !isGitWrite) {
    return { decision: "deny", reason: `${APPROVAL_VAR} may only be set by the user on a commit or push.` };
  }
  if (segs.some((w) => w[0] === "sudo" || w[0] === "su" || w[0] === "doas")) {
    return { decision: "deny", reason: "Elevated privileges are not allowed." };
  }
  if (/\b(curl|wget)\b[^\n;]*\|\s*(sudo\s+)?(sh|bash|zsh|node|python3?)\b/.test(skel)) {
    return { decision: "deny", reason: "Piping a download into a shell is not allowed." };
  }
  if (segs.some((w) => w[0] === "git" && w.includes("push") && w.some((x) => /^(-f|--force.*|\+.+)$/.test(x)))) {
    return { decision: "deny", reason: "Force push is not allowed." };
  }
  if (segs.some((w) => w[0] === "rm" && w.some((x) => /^(\/|~|\$HOME|\.|\.\.|\*|\/\*)$/.test(x)) && w.some((x) => /^-\w*[rR]/.test(x)))) {
    return { decision: "deny", reason: "Recursive delete of the root, home or project folder is not allowed." };
  }

  // Commit and push
  if (isGitWrite) {
    if (!touchesApproval) {
      return { decision: "deny", reason: `Commit and push need the user's permission. Ask first. After the user says yes, rerun with ${APPROVAL_VAR}=1 in front of the command.` };
    }
    return { decision: "ask", reason: "Rule 2: commit or push. Approve only if you asked for it." };
  }

  // Secrets (checked on the full text)
  if (words(cmd.replace(/[<>|;&]/g, " ")).some((t) => SECRET_FILE.test(t))) {
    return { decision: "ask", reason: "Secret file (.env, key or token). Only approve if you asked for it." };
  }

  // Database
  if (DB_DESTRUCTIVE.some((re) => re.test(cmd))) {
    return { decision: "ask", reason: "Rule 3: this may delete or drop database data." };
  }
  if (DB_WRITE_CMD.test(skel) || DB_WRITE_CMD.test(cmd)) {
    const host = databaseHost(root, env);
    if (!host || !LOCAL_HOSTS.has(host)) {
      return { decision: "deny", reason: `Database host is ${host ? `"${host}" (not local)` : "unknown"}. DB scripts are blocked. Run them yourself in your own terminal.` };
    }
    return { decision: "ask", reason: "Rule 3: this command writes to the local database.", auto: true };
  }

  // Outside the folder
  if (pathTokens(cmd).some((t) => pathOutside(root, cwd, t))) {
    return { decision: "ask", reason: "Rule 4: this touches a path outside the project folder." };
  }

  // Remote, deploy and network
  const remote = segs.find((w) => REMOTE_CMDS.has(w[0]) || (w[0] === "npm" && ["publish", "login", "adduser", "token", "owner", "deprecate", "unpublish"].includes(w[1])) || (w[0] === "npx"));
  if (remote) {
    const allRemote = segs.filter((w) => REMOTE_CMDS.has(w[0]) || w[0] === "npx" || (w[0] === "npm" && ["publish", "login", "adduser", "token", "owner", "deprecate", "unpublish"].includes(w[1])));
    const localOnly = allRemote.every((w) => w[0] === "npx" || w[0] === "docker" || (w[0] === "curl" && w.slice(1).some((x) => /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(x)) && !w.slice(1).some((x) => /^https?:\/\/(?!(localhost|127\.0\.0\.1)(:|\/|$))/.test(x))));
    return { decision: "ask", reason: `Remote, deploy or download command (${remote[0]}). This leaves your machine. Needs your permission.`, auto: localOnly };
  }

  // Dependencies
  const dep = segs.find((w) => ["npm", "pnpm", "yarn", "bun"].includes(w[0]) && DEP_SUBCMDS.has(w.slice(1).find((x) => !x.startsWith("-"))));
  if (dep) {
    return { decision: "ask", reason: "Dependency change. This edits package-lock.json and runs install scripts.", auto: true };
  }

  // Destructive git
  const gitBad = segs.find((w) => {
    if (w[0] !== "git") return false;
    const sub = w.slice(1).find((x) => !x.startsWith("-"));
    if (sub === "branch") return w.some((x) => /^-(d|D|m|M|c|C)$|^--(delete|move|copy)$/.test(x));
    if (sub === "tag") return w.some((x) => /^-d$|^--delete$/.test(x));
    return GIT_DESTRUCTIVE.has(sub);
  });
  if (gitBad) {
    return { decision: "ask", reason: "Git command that can change or lose history or working files." };
  }

  const readOnly = !hasUnsafeShell(cmd) && splitSegments(cmd).every(isReadOnlySegment);
  if (readOnly) return { decision: "allow", reason: "Plain read-only command." };
  return { decision: "ask", reason: "Rule 1: this command executes something. Needs your permission.", auto: true };
}

// ---------- Other tools ----------

const FILE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const READ_TOOLS = new Set(["Read", "Glob", "Grep"]);
const OUTWARD_TOOLS = new Set(["WebFetch", "WebSearch", "Agent", "Task", "Workflow", "CronCreate", "CronDelete", "RemoteTrigger", "SendMessage", "SendToProject", "SendToProjectContext", "PushNotification", "EnterWorktree", "Monitor", "TaskStop"]);
const LOCAL_MCP = /^mcp__claude-vscode__(getDiagnostics|getOpenEditors|getTerminalCommands)$/;

export function classifyTool(tool, input, ctx) {
  const result = classifyToolRaw(tool, input, ctx);
  if (result.decision === "ask" && result.auto && planAutoStatus(ctx.root, ctx.now).active) {
    return { decision: "allow", reason: `plan-auto: ${result.reason}` };
  }
  return result;
}

function classifyToolRaw(tool, input, ctx) {
  const { root, cwd } = ctx;
  if (tool === "Bash") return classifyBash(input.command, ctx);

  if (tool.startsWith("mcp__")) {
    if (LOCAL_MCP.test(tool)) return { decision: "allow", reason: "Local read-only editor tool." };
    return { decision: "ask", reason: "Outward-facing connector or MCP tool. Data may leave your machine." };
  }
  if (OUTWARD_TOOLS.has(tool)) {
    return { decision: "ask", reason: `${tool} runs something or sends data outside. Needs your permission.` };
  }

  if (FILE_TOOLS.has(tool) || READ_TOOLS.has(tool)) {
    const target = input.file_path || input.notebook_path || input.path || "";
    const abs = target ? path.resolve(cwd, expandHome(target)) : root;
    const outside = !isInside(root, abs);
    if (path.basename(abs).startsWith("guard-approval")) {
      return { decision: "deny", reason: "The approval file is written only by `npm run guard:approve`, in your own terminal." };
    }
    if (outside && !isAllowedOutside(root, abs)) {
      return { decision: "ask", reason: "Rule 4: this path is outside the project folder." };
    }
    if (SECRET_FILE.test(abs)) {
      return { decision: FILE_TOOLS.has(tool) ? "deny" : "ask", reason: "Secret files are protected. Ask the user." };
    }
    if (FILE_TOOLS.has(tool)) {
      if (outside) return { decision: "allow", reason: "Allowed agent memory or plan file." };
      const rel = path.relative(root, abs);
      if (/^(\.agents|\.githooks|\.claude|\.codex|\.github|drizzle)(\/|$)|^(AGENTS|CLAUDE|GEMINI)\.md$/.test(rel)) {
        const protectedFile = /^(\.agents|\.githooks|\.claude|\.codex|drizzle)(\/|$)/.test(rel);
        return { decision: "ask", reason: "Guardrail, rules, CI or migration file. Needs your permission.", auto: !protectedFile };
      }
      return { decision: "ask", reason: "Rules 1 and 5: creating or editing needs your permission and an approved plan.", auto: true };
    }
    if (READ_TOOLS.has(tool) && tool !== "Read" && !target) {
      return { decision: "allow", reason: "Search inside the project." };
    }
    return { decision: "allow", reason: "Read inside the project." };
  }
  return { decision: "allow", reason: "Tool not covered by the guard." };
}
