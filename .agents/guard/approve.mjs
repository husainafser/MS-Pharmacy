// `npm run guard:approve -- push` (or commit, or both): lets the next push and/or commit through the git hooks.
// It must run in a real terminal, so an agent's shell cannot approve for you. The approval is single use,
// lasts 10 minutes by default (30 at most), and is stored in .git/guard-approval, which git never commits.
// GitHub Desktop and other GUI tools cannot answer the hook's question, so approve first, then click Push or Commit.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const ACTIONS = ["commit", "push"];
export const DEFAULT_MINUTES = 10;
export const MAX_MINUTES = 30;

/** Parses the command line into { actions, minutes } or { error }. */
export function parseArgs(argv) {
  const actions = [];
  let minutes = DEFAULT_MINUTES;
  for (const arg of argv) {
    const match = arg.match(/^--minutes=(\d+)$/);
    if (match) minutes = Number(match[1]);
    else if (ACTIONS.includes(arg)) actions.push(arg);
    else if (arg === "all") actions.push(...ACTIONS);
    else return { error: `Unknown argument "${arg}". Use: commit, push, all, --minutes=N` };
  }
  if (!actions.length) return { error: "Say what to approve: commit, push or all." };
  if (!(minutes >= 1 && minutes <= MAX_MINUTES)) return { error: `--minutes must be between 1 and ${MAX_MINUTES}.` };
  return { actions: [...new Set(actions)], minutes };
}

/** Merges new approvals into the existing file text. Expired lines are dropped. One line per action. */
export function buildApprovalFile(existing, actions, minutes, nowSeconds) {
  const kept = new Map();
  for (const line of (existing ?? "").split("\n")) {
    const [action, expiry] = line.split(" ");
    if (ACTIONS.includes(action) && Number(expiry) > nowSeconds) kept.set(action, Number(expiry));
  }
  for (const action of actions) kept.set(action, nowSeconds + minutes * 60);
  return [...kept].map(([action, expiry]) => `${action} ${expiry}`).join("\n") + "\n";
}

function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error("guard:approve must be run by a person in a real terminal. It does nothing when run by a tool or an agent.");
    process.exit(1);
  }
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) {
    console.error(parsed.error);
    process.exit(1);
  }
  const gitDir = execFileSync("git", ["rev-parse", "--absolute-git-dir"], { encoding: "utf8" }).trim();
  const file = path.join(gitDir, "guard-approval");
  const now = Math.floor(Date.now() / 1000);
  const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  fs.writeFileSync(file, buildApprovalFile(existing, parsed.actions, parsed.minutes, now), { mode: 0o600 });
  const until = new Date((now + parsed.minutes * 60) * 1000).toLocaleTimeString();
  console.log(`Approved once: ${parsed.actions.join(" and ")}. Valid until ${until} (${parsed.minutes} minutes).`);
  console.log("Now click Commit or Push in your tool. The approval is used up by the first one.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
