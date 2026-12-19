<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# MS Pharma Impex Platform: rules for every coding agent

This file is the single source of truth for all agents (Codex, Antigravity, Claude Code, Copilot, Cursor and others).
Tool-specific files such as `CLAUDE.md` only point here. Do not copy rules into them.
Setup, env variables and architecture are in `README.md`.

## Basic rules

- All files in this repo stay in English (code, comments, docs, commit messages).
- Work on `main`. Do not create branches. Commit only after the user says so.
- Read the Next.js docs in `node_modules/next/dist/docs/` before writing Next.js code.
- Keep changes small and focused. Do not refactor unrelated code.
- Never commit secrets. `.env` stays local. Update `.env.example` when a new variable is added.
- Do not edit applied migrations in `drizzle/`. Add a new migration with `npm run db:generate`.
- Do not use em-dashes in any text. Use a comma or a period.
- Do not edit the managed Next.js block above. `next dev` rewrites it.

## Commands

| Task | Command |
| --- | --- |
| Dev server | `npm run dev` |
| API dev server | `npm run api:dev` |
| API typecheck, tests, build | `npm run api:typecheck`, `npm run api:test`, `npm run api:build` |
| Lint | `npm run lint` |
| Type check | `npm run typecheck` |
| Unit tests | `npm test` |
| E2E tests | `npm run test:e2e` |
| Full check | `npm run check` |

Run `npm run check` before every commit.

## Layout

- `src/app`: routes
- `src/features`: feature code
- `src/components`: shared UI
- `src/db`: schema and seed
- `src/lib`: helpers
- `scripts`: `db/` (local DB, migrations), `data/` (imports, city lists), `admin/` (staff CLI)
- `tests`: e2e and unit tests
- `backend`: Fastify API with its own `package.json` and TypeScript 7. See `docs/architecture.md` and `docs/api.md`
- `docs`: architecture, API guide, GitHub branch protection

API rules:
- Never name a top-level folder `api`. Vercel turns a root `api/` folder into serverless functions in the site project (extra builds and public endpoints). The Fastify service lives in `backend/`.
- Code in `backend/` that imports `@/...` is using the Next app's `src/`. Do not copy that code into `backend/`.
- `backend/` never reads the repo-root `.env`. Use `backend/.env` with a local database.
- Every API route needs a zod schema and a test in `backend/tests/routes/`. Swagger is built from the schemas.
- Run `npm run check` before committing. It covers both apps.

## Guardrails (mandatory for every agent)

1. Do not execute anything without the user's permission. Plain read-only commands (`ls`, `cat`, `git status`, `git diff`, `git log`) are fine.
2. Do not commit or push without the user's permission. Never set `GUARD_APPROVED=1` unless the user just told you to commit or push.
3. Do not delete or drop database data without the user's permission. This includes `DELETE`, `DROP`, `TRUNCATE`, `drizzle-kit push`, and removing `.local/`.
4. Stay inside this folder. If you need anything outside it, ask the user.
5. Do not create or execute anything without a plan the user approved. Show the plan first and wait.

Never skip git hooks, change the git hooks path, or edit the guard files to get around a block. If a hook blocks you, stop and ask.

### How it is enforced

| Layer | File | Covers |
| --- | --- | --- |
| Shared logic | `.agents/guard/guard.mjs` | All rules in one place: execution, commit and push, DB, folder limit, secrets, deploy and network, dependencies, destructive git |
| Claude Code hooks | `.claude/settings.json`, `.agents/guard/claude-hook.mjs` | Every tool call (Bash, files, MCP, web, subagents, scheduled tasks). A rules reminder on each prompt. A tamper check at session start. An audit log. Bypass mode is disabled |
| Git hooks (any agent or tool) | `.githooks/pre-commit`, `.githooks/pre-push` | Commit and push need your approval (see below). Commits scan for secrets, env files, keys, big files and `.xlsx`. Pushes run the guard tests (about a second). The full `npm run check` runs in CI |
| Codex | `.codex/config.toml`, `.codex/rules/default.rules` | Folder-only sandbox, asks before acting, prompts or forbids risky commands |
| Antigravity | `GEMINI.md` and this file | Rules only. The git hooks are its safety net |
| CI | `.github/workflows/guard.yml` | Runs the guard tests on every push and pull request |
| GitHub | `docs/github-branch-protection.md` | Steps the owner follows to protect `main` on GitHub |

DB scripts (`db:migrate`, `db:seed`, `db:repair-migrations`, `products:import`, `staff`) are blocked unless `DATABASE_URL` points to a local host.
Audit log: `.agents/audit.log` (local only, git-ignored).

Run `npm run guard:test` after changing any guard file.

### Approving a commit or push (for the user)

Three ways, all single use:
1. **GitHub Desktop or any other GUI:** in a terminal run `npm run guard:approve -- push` (or `commit`, or `all`), then click Push or Commit within 10 minutes (`--minutes=N`, at most 30).
2. **Terminal:** run `git commit` or `git push` and type `yes` when the hook asks.
3. **One command:** prefix it with `GUARD_APPROVED=1`.

`guard:approve` refuses to run without a real terminal and writes `.git/guard-approval` (never committed).
Agents must never run it, set `GUARD_APPROVED=1` on their own, or touch that file. The guard denies those attempts, even while plan-auto is on.
GUI tools start hooks with a minimal PATH, so `.githooks/_env.sh` looks for Node in the usual places. If Node is missing the hook stops with a message. It never skips the secret scan.

### Plan-auto switch (temporary, user-created)

While the user's approved plan is being executed, the user may create `.agents/guard/plan-auto.json`
(`enabled`, `createdAt`, `expiresAt`, `scope`). It is git-ignored and expires by itself (hard cap 24 hours, enforced by the guard).
- Relaxed while on: routine commands, installs, local Docker, local DB scripts, `curl` to localhost, and edits to project files.
- Never relaxed: commit and push, DB deletes, non-local databases, secret files, paths outside this folder, deploy and remote commands, and edits to `.agents/`, `.claude/`, `.githooks/`, `.codex/` and `drizzle/`.
- If an action is blocked, skip it and report it. Do not look for a way around it.
- To switch it off early, set `"enabled": false` or delete the file.
