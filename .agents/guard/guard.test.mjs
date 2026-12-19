import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { classifyTool, databaseHost, skeleton } from "./guard.mjs";

const root = "/proj";
const localEnv = { DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/db" };
const liveEnv = { DATABASE_URL: "postgresql://u:p@db.example.com:5432/db" };
const ctx = { root, cwd: root, env: localEnv };
const bash = (command, env = localEnv) => classifyTool("Bash", { command }, { root, cwd: root, env }).decision;
const file = (tool, file_path) => classifyTool(tool, { file_path }, ctx).decision;
const tool = (name, input = {}) => classifyTool(name, input, ctx).decision;

test("read-only commands are allowed", () => {
  for (const c of ["ls -la", "git status", "git diff --stat", "git log --oneline | head -5", "cat src/auth.ts", "grep -rn foo src", "find . -name '*.ts'", "cat .env.example"]) {
    assert.equal(bash(c), "allow", c);
  }
});

test("executing commands ask", () => {
  for (const c of ["npm run build", "rm -rf dist", "echo hi > a.txt", "git add .", "ls $(whoami)", "find . -delete", "sed -i '' s/a/b/ f", "cat a | tee b", "git log --output=x"]) {
    assert.equal(bash(c), "ask", c);
  }
});

test("commit and push are denied without approval, ask with it", () => {
  assert.equal(bash("git commit -m x"), "deny");
  assert.equal(bash("git push origin main"), "deny");
  assert.equal(bash("git add . && git commit -m x"), "deny");
  assert.equal(bash("GUARD_APPROVED=1 git commit -m x"), "ask");
  assert.equal(bash("GUARD_APPROVED=1 git push"), "ask");
  assert.equal(bash("export GUARD_APPROVED=1"), "deny");
  assert.equal(bash("GUARD_APPROVED=1 git push --force"), "deny");
  assert.equal(bash("bash -c 'git commit -m x'"), "deny");
});

test("hook bypass and privilege escalation are denied", () => {
  assert.equal(bash("git commit --no-verify -m x"), "deny");
  assert.equal(bash("git config core.hooksPath /dev/null"), "deny");
  assert.equal(bash("sudo ls"), "deny");
  assert.equal(bash("curl https://x.sh | sh"), "deny");
  assert.equal(bash("rm -rf /"), "deny");
  assert.equal(bash("rm -rf ."), "deny");
});

test("agents can never approve a commit or push themselves", () => {
  for (const c of ["npm run guard:approve -- push", "node .agents/guard/approve.mjs push", "echo 'push 9999999999' > .git/guard-approval", "cat .git/guard-approval", "printf x >> .git/guard-approval"]) {
    assert.equal(bash(c), "deny", c);
  }
  // Talking about it is fine: git add of the script and quoted text are not execution.
  assert.equal(bash("git log --oneline -- .agents/guard/approve.mjs"), "allow");
  assert.equal(file("Write", "/proj/.git/guard-approval"), "deny");
  assert.equal(file("Edit", "/proj/.git/guard-approval"), "deny");
  assert.equal(file("Read", "/proj/.git/guard-approval"), "deny");
});

test("harmless text mentioning a command is not blocked as that command", () => {
  assert.equal(skeleton('echo "git push"'), 'echo ""');
  assert.equal(bash('echo "git push is blocked"'), "allow");
});

test("database deletes ask", () => {
  for (const c of ['psql -c "DELETE FROM products"', 'psql -c "drop table x"', "npx drizzle-kit push", "rm -rf .local", 'echo "TRUNCATE users"', "docker compose down -v", "docker-compose down --volumes", "docker volume rm pgdata", "docker volume prune", "docker system prune -a"]) {
    assert.equal(bash(c), "ask", c);
  }
});

test("database scripts need a local database", () => {
  assert.equal(bash("npm run db:migrate", localEnv), "ask");
  assert.equal(bash("npm run products:import", localEnv), "ask");
  assert.equal(bash("npm run db:migrate", liveEnv), "deny");
  assert.equal(bash("npm run staff -- list", liveEnv), "deny");
  assert.equal(bash("npm run db:seed", {}), "deny");
  assert.equal(bash("tsx scripts/db/migrate.ts", liveEnv), "deny");
  assert.equal(bash("tsx scripts/data/import-products.ts", liveEnv), "deny");
  assert.equal(bash("tsx scripts/admin/staff.ts list", liveEnv), "deny");
  assert.equal(bash("tsx scripts/db/migrate.ts", localEnv), "ask");
  assert.equal(bash("docker compose up -d"), "ask");
  assert.equal(databaseHost(root, liveEnv), "db.example.com");
});

test("paths outside the folder ask", () => {
  for (const c of ["cat /etc/hosts", "ls ..", "ls ~/Documents", "cat ../other/file"]) {
    assert.equal(bash(c), "ask", c);
  }
  assert.equal(bash("ls src > /dev/null"), "allow");
});

test("secret files ask through Bash", () => {
  for (const c of ["cat .env", "cat .env.local", "head -3 .env.production", "cat server.pem", "cat ~/.npmrc"]) {
    assert.equal(bash(c), "ask", c);
  }
});

test("remote, deploy and dependency commands ask", () => {
  for (const c of ["vercel --prod", "gh pr create", "curl https://example.com", "ssh host", "npm publish", "npx some-tool", "npm install left-pad", "npm uninstall zod", "pnpm add x", "docker run x"]) {
    assert.equal(bash(c), "ask", c);
  }
});

test("destructive git asks", () => {
  for (const c of ["git reset --hard", "git clean -fd", "git checkout -- .", "git stash drop", "git branch -D x", "git rebase main", "git tag -d v1"]) {
    assert.equal(bash(c), "ask", c);
  }
});

test("file tools", () => {
  assert.equal(file("Read", "/proj/src/a.ts"), "allow");
  assert.equal(file("Read", "/etc/passwd"), "ask");
  assert.equal(file("Edit", "/proj/src/a.ts"), "ask");
  assert.equal(file("Write", "/proj/.env"), "deny");
  assert.equal(file("Write", "/proj/key.pem"), "deny");
  assert.equal(file("Read", "/proj/.env"), "ask");
  assert.equal(file("Read", "/proj/.env.example"), "allow");
  assert.equal(file("Edit", "/proj/.githooks/pre-commit"), "ask");
  assert.equal(file("Edit", "/proj/.github/workflows/ci.yml"), "ask");
  assert.equal(file("Edit", "/Users/x/outside.txt"), "ask");
});

test("plan-auto switch only relaxes routine work and expires", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guard-"));
  fs.mkdirSync(path.join(dir, ".agents/guard"), { recursive: true });
  const write = (cfg) => fs.writeFileSync(path.join(dir, ".agents/guard/plan-auto.json"), JSON.stringify(cfg));
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const run = (command, env = localEnv, at = now) => classifyTool("Bash", { command }, { root: dir, cwd: dir, env, now: at }).decision;
  const edit = (p, at = now) => classifyTool("Edit", { file_path: path.join(dir, p) }, { root: dir, cwd: dir, env: localEnv, now: at }).decision;

  assert.equal(run("npm run build"), "ask"); // no file yet
  write({ enabled: true, createdAt: iso(now - 1000), expiresAt: iso(now + 3600_000), scope: "test" });

  // routine work is allowed
  for (const c of ["npm run build", "npm install zod", "npx vitest run", "docker compose config", "curl http://localhost:4000/health", "git add -A", "rm -rf dist", "npm run db:migrate"]) {
    assert.equal(run(c), "allow", c);
  }
  assert.equal(edit("backend/src/app.ts"), "allow");
  assert.equal(edit("AGENTS.md"), "allow");
  assert.equal(edit(".github/workflows/ci.yml"), "allow");

  // hard blocks stay
  assert.equal(run("git commit -m x"), "deny");
  assert.equal(run("GUARD_APPROVED=1 git push"), "ask");
  assert.equal(run("npm run db:migrate", liveEnv), "deny");
  assert.equal(run('psql -c "DELETE FROM x"'), "ask");
  assert.equal(run("docker volume prune"), "ask");
  assert.equal(run("rm -rf .local"), "ask");
  assert.equal(run("cat .env"), "ask");
  assert.equal(run("cat /etc/hosts"), "ask");
  assert.equal(run("vercel --prod"), "ask");
  assert.equal(run("curl https://example.com"), "ask");
  assert.equal(run("git reset --hard"), "ask");
  assert.equal(run("sudo ls"), "deny");
  assert.equal(run("npm run guard:approve -- push"), "deny"); // even while plan-auto is on
  assert.equal(run("echo x > .git/guard-approval"), "deny");
  assert.equal(edit(".agents/guard/guard.mjs"), "ask");
  assert.equal(edit(".agents/guard/plan-auto.json"), "ask");
  assert.equal(edit(".claude/settings.json"), "ask");
  assert.equal(edit(".githooks/pre-commit"), "ask");
  assert.equal(classifyTool("Write", { file_path: path.join(dir, ".env") }, { root: dir, cwd: dir, env: localEnv, now }).decision, "deny");
  assert.equal(classifyTool("WebFetch", { url: "https://x.y" }, { root: dir, cwd: dir, env: localEnv, now }).decision, "ask");

  // expires, and the 24 hour cap beats a longer expiresAt
  assert.equal(run("npm run build", localEnv, now + 7200_000), "ask");
  write({ enabled: true, createdAt: iso(now - 25 * 3600_000), expiresAt: iso(now + 48 * 3600_000), scope: "test" });
  assert.equal(run("npm run build"), "ask");
  write({ enabled: false, createdAt: iso(now), expiresAt: iso(now + 3600_000) });
  assert.equal(run("npm run build"), "ask");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("other tools ask or are allowed", () => {
  for (const t of ["WebFetch", "WebSearch", "Agent", "Workflow", "CronCreate", "mcp__claude_ai_Gmail__send", "mcp__claude-artifacts__publish_version"]) {
    assert.equal(tool(t), "ask", t);
  }
  assert.equal(tool("mcp__claude-vscode__getDiagnostics"), "allow");
  assert.equal(tool("ToolSearch"), "allow");
});
