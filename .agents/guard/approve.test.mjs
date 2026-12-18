import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildApprovalFile, MAX_MINUTES, parseArgs } from "./approve.mjs";

test("parseArgs accepts actions, all, and a bounded window", () => {
  assert.deepEqual(parseArgs(["push"]), { actions: ["push"], minutes: 10 });
  assert.deepEqual(parseArgs(["commit", "push", "--minutes=5"]), { actions: ["commit", "push"], minutes: 5 });
  assert.deepEqual(parseArgs(["all"]), { actions: ["commit", "push"], minutes: 10 });
  assert.deepEqual(parseArgs(["push", "push"]), { actions: ["push"], minutes: 10 });
});

test("parseArgs rejects nothing, unknown words and silly windows", () => {
  assert.ok(parseArgs([]).error);
  assert.ok(parseArgs(["deploy"]).error);
  assert.ok(parseArgs(["push", "--minutes=0"]).error);
  assert.ok(parseArgs(["push", `--minutes=${MAX_MINUTES + 1}`]).error);
});

test("buildApprovalFile keeps one line per action and drops expired ones", () => {
  const now = 1_000_000;
  const existing = `commit ${now + 100}\npush ${now - 5}\nnonsense 1\n`;
  assert.equal(buildApprovalFile(existing, ["push"], 10, now), `commit ${now + 100}\npush ${now + 600}\n`);
  assert.equal(buildApprovalFile("", ["commit", "push"], 1, now), `commit ${now + 60}\npush ${now + 60}\n`);
  assert.equal(buildApprovalFile(`push ${now + 50}\n`, ["push"], 10, now), `push ${now + 600}\n`);
});

test("the command refuses to run without a real terminal", () => {
  const script = fileURLToPath(new URL("./approve.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "push"], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /real terminal/);
});
