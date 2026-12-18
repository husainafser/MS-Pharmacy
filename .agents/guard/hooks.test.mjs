// Runs the real git hooks in a throwaway repository, the way GitHub Desktop does:
// no terminal (detached session) and a minimal PATH. Nothing here touches the real repository.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
let dir;

const sh = (command, args, options = {}) => spawnSync(command, args, { cwd: dir, encoding: "utf8", ...options });
const approvalFile = () => path.join(dir, ".git", "guard-approval");
const now = () => Math.floor(Date.now() / 1000);

// Detached = new session = no controlling terminal, so the hook cannot ask a question.
function runHook(name, extraEnv = {}) {
  return new Promise((resolve) => {
    // Minimal PATH like a GUI app. Node's own folder is added only if the hook could not find it by itself
    // (for example on a CI runner); on a normal Mac the hook must find Node through _env.sh.
    const nodeDir = path.dirname(process.execPath);
    const findable = ["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/bin"].includes(nodeDir) || nodeDir.startsWith(path.join(os.homedir(), ".nvm"));
    const env = { PATH: findable ? "/usr/bin:/bin" : `/usr/bin:/bin:${nodeDir}`, HOME: os.homedir(), ...extraEnv };
    const child = spawn("sh", [path.join(dir, ".githooks", name)], { cwd: dir, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (code) => resolve({ code, stderr }));
  });
}

before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "guard-hooks-"));
  sh("git", ["init", "-q"]);
  sh("git", ["config", "user.email", "t@example.com"]);
  sh("git", ["config", "user.name", "T"]);
  // Copy the hooks and the guard (without this file, or the pre-push run inside would call itself again).
  fs.cpSync(path.join(repoRoot, ".githooks"), path.join(dir, ".githooks"), { recursive: true });
  fs.cpSync(path.join(repoRoot, ".agents", "guard"), path.join(dir, ".agents", "guard"), {
    recursive: true,
    filter: (src) => !src.endsWith("hooks.test.mjs") && !src.endsWith("plan-auto.json")
  });
});

after(() => fs.rmSync(dir, { recursive: true, force: true }));

test("pre-push is blocked without approval, and says how to approve", async () => {
  const result = await runHook("pre-push");
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Blocked by guardrail: push needs the user's permission/);
  assert.match(result.stderr, /guard:approve -- push/);
});

test("pre-push passes with a valid approval, and the approval is single use", async () => {
  fs.writeFileSync(approvalFile(), `push ${now() + 600}\n`);
  const first = await runHook("pre-push");
  assert.equal(first.code, 0, first.stderr);
  assert.equal(fs.existsSync(approvalFile()), false);
  const second = await runHook("pre-push");
  assert.equal(second.code, 1);
});

test("an expired approval does not work", async () => {
  fs.writeFileSync(approvalFile(), `push ${now() - 5}\n`);
  assert.equal((await runHook("pre-push")).code, 1);
});

test("a commit approval does not allow a push, and is kept", async () => {
  fs.writeFileSync(approvalFile(), `commit ${now() + 600}\n`);
  assert.equal((await runHook("pre-push")).code, 1);
  assert.match(fs.readFileSync(approvalFile(), "utf8"), /^commit \d+\n$/);
});

test("both approvals can be used one after the other", async () => {
  fs.writeFileSync(approvalFile(), `commit ${now() + 600}\npush ${now() + 600}\n`);
  assert.equal((await runHook("pre-commit")).code, 0);
  assert.match(fs.readFileSync(approvalFile(), "utf8"), /^push \d+\n$/);
  assert.equal((await runHook("pre-push")).code, 0);
  assert.equal(fs.existsSync(approvalFile()), false);
});

test("pre-commit is blocked without approval", async () => {
  const result = await runHook("pre-commit");
  assert.equal(result.code, 1);
  assert.match(result.stderr, /commit needs the user's permission/);
});

test("GUARD_APPROVED=1 still works for both hooks", async () => {
  assert.equal((await runHook("pre-commit", { GUARD_APPROVED: "1" })).code, 0);
  assert.equal((await runHook("pre-push", { GUARD_APPROVED: "1" })).code, 0);
});

test("the secret scan still blocks a commit that has been approved", async () => {
  fs.writeFileSync(path.join(dir, ".env"), "SECRET=1\n");
  sh("git", ["add", "-f", ".env"]);
  fs.writeFileSync(approvalFile(), `commit ${now() + 600}\n`);
  const result = await runHook("pre-commit");
  assert.equal(result.code, 1);
  assert.match(result.stderr, /risky content/);
  sh("git", ["rm", "-q", "--cached", ".env"]);
  fs.rmSync(approvalFile(), { force: true });
});
