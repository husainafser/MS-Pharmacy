// Used by .githooks/pre-commit. Blocks secrets, env files, keys, big files and data files.
// Set GUARD_ALLOW_DATA=1 to allow .xlsx/.xls files on purpose.
import { execFileSync } from "node:child_process";

const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const MAX_BYTES = 1024 * 1024;

const files = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").split("\0").filter(Boolean);
const problems = [];

const NAME_RULES = [
  [/(^|\/)\.env(\.(?!example$)[^/]+)?$/, "env file"],
  [/(^|\/)(id_(rsa|ed25519|ecdsa|dsa)|\.npmrc|\.netrc|\.pgpass)$/, "credential file"],
  [/\.(pem|key|p12|pfx)$/i, "key file"],
  [/(^|\/)\.agents\/audit\.log$/, "audit log"],
  [/(^|\/)\.local\//, "local database data"],
];
const DATA_RULE = /\.(xlsx|xls)$/i;

const CONTENT_RULES = [
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
  [/-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, "private key"],
  [/gh[pousr]_[A-Za-z0-9]{36,}/, "GitHub token"],
  [/\bsk-[A-Za-z0-9_-]{20,}/, "API secret key"],
  [/xox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/postgres(ql)?:\/\/[^:\s/@]+:(?!(postgres|password|changeme|your|xxx|<|\$|\{))[^@\s]{4,}@(?!(127\.0\.0\.1|localhost))/i, "database URL with a password"],
];

for (const f of files) {
  for (const [re, label] of NAME_RULES) if (re.test(f)) problems.push(`${f}: ${label}`);
  if (DATA_RULE.test(f) && process.env.GUARD_ALLOW_DATA !== "1") problems.push(`${f}: data file (set GUARD_ALLOW_DATA=1 if intended)`);
  try {
    const size = Number(git("cat-file", "-s", `:${f}`));
    if (size > MAX_BYTES) problems.push(`${f}: larger than 1 MB (${size} bytes)`);
  } catch { /* ignore */ }
}

const added = git("diff", "--cached", "-U0", "--no-color", "--diff-filter=ACMR").split("\n");
let current = "";
for (const line of added) {
  if (line.startsWith("+++ b/")) { current = line.slice(6); continue; }
  if (!line.startsWith("+") || line.startsWith("+++")) continue;
  if (current.startsWith(".agents/guard/") || current === ".env.example") continue;
  for (const [re, label] of CONTENT_RULES) if (re.test(line)) problems.push(`${current}: possible ${label}`);
}

if (problems.length) {
  console.error("Blocked by guardrail: staged changes contain risky content:");
  for (const p of [...new Set(problems)]) console.error(`  - ${p}`);
  process.exit(1);
}
