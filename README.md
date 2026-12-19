# MS Pharma Impex — catalogue & quotation website

Public medicine catalogue where anyone can send a quotation request (no account
needed), plus a staff workspace to review requests, build quotations, manage the
catalogue and staff.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 + shadcn/ui ·
PostgreSQL + Drizzle ORM · Auth.js v5 (staff only) · Zod · Vitest · Playwright · Sentry (optional).

---

## What it does

**Public site** (no login)
- Catalogue with search (name, generic, strength, manufacturer, SKU), category and Rx filters, pagination.
- Product pages with indicative USD price (and GST where applicable).
- Quote basket → request form (name, company, email, phone, country, city, address, tax ID, notes).
  Each request gets a reference like `QR-20261128-1A2B3C4D`.
- New requests notify the team by **email** (Resend) and **WhatsApp** (CallMeBot).

**Staff workspace** (`/admin`)
| Area | Super admin | Sales | Catalogue manager |
|---|:-:|:-:|:-:|
| Quote requests, quotations, customers | ✅ | ✅ | — |
| Medicines (view) | ✅ | ✅ | ✅ |
| Medicines, prices, categories, imports (edit) | ✅ | — | ✅ |
| Staff, settings, audit log | ✅ | — | — |

- Quotations: created from a request (one active quotation per request), editable while draft,
  totals always calculated on the server, PDF download, status `draft → sent → accepted/rejected/expired`, or `cancelled`.
- Catalogue: add/edit medicines, price history, publish/archive, CSV/XLSX import with review-before-apply.
- Security: server-side role checks on every page/action/route, sessions revoked instantly on
  deactivation/password/role change, optional TOTP two-step verification, login rate limiting,
  append-only audit log of every change.

Not included (V2+): customer accounts, real-time updates, background job queues, inventory, AI.

---

## Local development

Requirements: **Node.js 22+**. No Docker or Homebrew needed — a real PostgreSQL 17 runs from `node_modules`.

```bash
npm ci
cp .env.example .env            # then fill in the values (see below)
npm run db:local                # terminal 1: starts Postgres on 127.0.0.1:54329 (leave running)
npm run db:migrate              # terminal 2: create tables
npm run db:seed -- --demo       # first admin + placeholder settings + 24 DEMO medicines
npm run api:install             # once: dependencies of the API in backend/
cp backend/.env.example backend/.env   # then set DATABASE_URL to the same local database
npm run api:dev                 # terminal 3: the Fastify API on http://localhost:4000 (leave running)
npm run dev                     # http://localhost:3000  ·  staff: http://localhost:3000/admin/login
```

The catalogue, product photos, quote PDF and import template are served by the API (`backend/`).
The site forwards those `/api` routes to `http://127.0.0.1:4000` by default, so keep `npm run api:dev` running.
Details: [docs/api.md](docs/api.md).

Generate the two secrets with `openssl rand -base64 32` (once each).

The seed **requires** `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (12+ characters) and never
changes an existing account. `--demo` products all have SKUs starting with `DEMO-` and refuse to
load into a non-local database.

### Environment variables

| Variable | Required | Purpose |
|---|:-:|---|
| `DATABASE_URL` | ✅ | Postgres connection. On Vercel use Neon's **pooled** URL. |
| `AUTH_SECRET` | ✅ | Signs staff sessions. 32+ random characters. |
| `MFA_ENCRYPTION_KEY` | ✅ | 32-byte base64 key that encrypts authenticator secrets. **Never change it once staff use MFA** (they would have to re-enrol). |
| `NEXT_PUBLIC_SITE_URL` | recommended | Canonical URL (sitemap, links in notifications), e.g. `https://www.example.com`. |
| `ALLOW_INDEXING` | — | `true` lets search engines index the public site. Keep `false` until the compliance review is done. |
| `RESEND_API_KEY`, `NOTIFY_EMAIL_TO`, `NOTIFY_EMAIL_FROM` | — | Email notifications for new requests. |
| `CALLMEBOT_API_KEY`, `NOTIFY_WHATSAPP_TO` | — | WhatsApp notifications for new requests. |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | — | Error monitoring (server / browser). |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | seed only | First super admin. Remove from Vercel after seeding. |
| `AUTH_TRUST_HOST=true` | local `next start` only | Not needed on Vercel. |

All required variables are validated when the server starts; a missing or malformed value stops
the deployment with a clear message instead of failing at random later.

### Checks

```bash
npm run lint        # ESLint, zero warnings allowed
npm run typecheck   # TypeScript strict
npm test            # unit tests (pricing, validation, permissions, import parsing)
npm run build
npm run check       # all of the above
```

**End-to-end tests** (Playwright) need a **separate test database** — they create staff, requests
and quotations. Never point them at production.

```bash
# one-time: migrate and seed the test database (npm run db:local creates it)
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/ms_pharma_impex_test npm run db:migrate
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/ms_pharma_impex_test \
  SEED_ADMIN_EMAIL=e2e-admin@example.com SEED_ADMIN_PASSWORD='e2e admin password 2026' npx tsx src/db/seed.ts --demo
npm run build
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/ms_pharma_impex_test \
  E2E_ADMIN_EMAIL=e2e-admin@example.com E2E_ADMIN_PASSWORD='e2e admin password 2026' npm run test:e2e
```

On macOS 12 Playwright cannot download its own browser; add
`CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`.
The tests include automated WCAG 2.2 AA checks (axe) and a mobile viewport.

CI (`.github/workflows/ci.yml`) runs audit, lint, type-check, unit tests, build and the e2e suite
against a throwaway Postgres on every push and pull request.

---

## Deploying to Vercel

1. **Push** this repository to GitHub and **import** it in Vercel (framework: Next.js; defaults are fine).
2. **Database:** Vercel → your project → *Storage* → *Create database* → **Neon Postgres**.
   Pick the region closest to your customers and set the same region under
   *Settings → Functions → Region*. Vercel adds `DATABASE_URL` automatically (pooled).
3. **Environment variables** (*Settings → Environment Variables*, Production and Preview):
   `AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `NEXT_PUBLIC_SITE_URL`, `ALLOW_INDEXING=false`, and the
   notification variables below. Use **different** `AUTH_SECRET`/`MFA_ENCRYPTION_KEY` values from your laptop.
4. **Create the tables and first admin** from your computer, pointing at the Neon database
   (copy the *unpooled* connection string from the Neon dashboard):
   ```bash
   DATABASE_URL="postgresql://…neon.tech/…?sslmode=require" npm run db:migrate
   DATABASE_URL="postgresql://…neon.tech/…?sslmode=require" \
     SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='a long unique password' npm run db:seed
   ```
   (Do **not** use `--demo` in production.)
5. **Deploy.** Then sign in at `/admin/login`, turn on two-step verification under *My account*,
   complete *Settings*, and add medicines (or import a spreadsheet).
6. Check `https://your-domain/api/health` returns `{"status":"ok"}` and add it to an uptime monitor.

**Preview deployments:** if previews share the production database they will write to it.
Use Neon's *branching* integration (one database branch per preview) or a separate database for previews.

**Loading the product list:** `npm run products:import -- --dry-run` shows what would be added from
`Product List.xlsx` (Sr no, Product Name, Pack size, Prices $); `npm run products:import` adds it.
Prices are US dollars. Categories, dosage forms and pictures (`public/products/*.svg`) are first
guesses to review in Admin → Catalogue. Existing SKUs are never overwritten, so it is safe to re-run.

**Speed — keep the app next to the database:** the Neon database is in Singapore
(`ap-southeast-1`), so `vercel.json` runs the app's server functions in Vercel's Singapore region
(`sin1`). If you ever move the database, change this to match; otherwise every page pays for
round trips between continents. Neon's free plan also pauses the database after a few idle minutes,
so the first visit after a quiet period takes a second or two longer.

**Product photos:** upload them in Admin → Medicines → (product) → Photos. Several photos per
product; the first is the main picture. Photos are resized in the browser (max 2000 px, plus a
640 px thumbnail) and stored in Postgres, so no extra storage service is needed. They are served
from `/api/product-images/<id>` with year-long caching.

**Quote form cities and phone codes:** city suggestions are static files in `public/data/cities`
built from GeoNames (CC BY 4.0, credited on the Privacy notice page); refresh them with
`scripts/data/build-city-lists.ts`. Phone numbers are checked per country with `libphonenumber-js` and
stored in international format (e.g. `+91 98765 43210`).

**Future migrations:** after changing `src/db/schema.ts`, run `npm run db:generate`, review the SQL
in `drizzle/`, commit it, and run `npm run db:migrate` against production **before** deploying code
that needs it. Never edit or delete a migration that has already run in production.

### New request notifications

- **Email (Resend):** create an account at resend.com, create an API key, set `RESEND_API_KEY` and
  `NOTIFY_EMAIL_TO`. Until you verify a domain in Resend, emails can only go to the address you
  signed up with and must be sent from `onboarding@resend.dev` (the default `NOTIFY_EMAIL_FROM`).
  After verifying your domain, set `NOTIFY_EMAIL_FROM="MS Pharma Impex <quotes@your-domain>"`.
- **WhatsApp (CallMeBot):** from the phone that should receive alerts, follow the activation steps at
  https://www.callmebot.com/blog/free-api-whatsapp-messages/ — you'll receive an API key by WhatsApp.
  Set `CALLMEBOT_API_KEY` and `NOTIFY_WHATSAPP_TO` (international format, e.g. `+919876543210`).
  CallMeBot is a free, unofficial relay meant for personal alerts, so the message contains only the
  reference, customer name/company/country and a link — never email, phone or address. For an
  official channel, replace `sendWhatsApp` in `src/features/quote-requests/notify.ts` with the
  WhatsApp Business Cloud API.
- Notifications are sent after the customer's request is saved, so a provider outage never loses a
  request. Each request page shows whether email/WhatsApp went out and has a *Retry notifications* button.

### Hosting notes

The app runs entirely on standard Vercel serverless functions: rate limiting uses Postgres, and
notifications use `after()`. If V2 adds **Socket.IO** (real-time) or **BullMQ** workers, those need a
long-running host (e.g. Railway, Render, Fly.io, a VPS) — Vercel functions are short-lived and
cannot keep sockets or queue workers alive.

---

## Operations

### Backups
- **Neon** keeps a point-in-time restore history (the window depends on your plan — check it in the
  Neon console and upgrade if you need longer). Restoring creates a new branch you can inspect first.
- **Also keep your own copy**, e.g. weekly and before every migration:
  ```bash
  pg_dump "$DATABASE_URL_UNPOOLED" --format=custom --no-owner --file=backup-$(date +%F).dump
  ```
  Store dumps encrypted, outside the laptop (they contain customer personal data).

### Restore
1. Prefer Neon *Restore* / *branch from a point in time*; check the data in the new branch.
2. Point Vercel's `DATABASE_URL` at the restored branch (or promote it) and redeploy.
3. From a dump: `pg_restore --clean --if-exists --no-owner -d "$TARGET_DATABASE_URL" backup.dump`
   (into an **empty** database; never test restores against production).

### Rollback
- **Code:** Vercel → Deployments → previous deployment → *Instant Rollback*.
- **Database:** migrations are forward-only. Keep schema changes backward-compatible (add columns
  first, remove them in a later release) so rolling the code back never needs a schema rollback.
  If a migration must be undone, write a new migration, or restore the pre-migration backup.

### Monitoring & logs
- `GET /api/health` → `200` when the app and database respond, `503` otherwise.
- Server logs are JSON lines (`level`, `event`, …) — filter in Vercel → Logs, e.g. `notification.failed`.
- Set `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` to receive errors in Sentry. Request bodies and
  cookies are stripped before sending.

### Emergency access
If no super admin can sign in (lost password or phone):
```bash
DATABASE_URL=… npm run staff -- list
DATABASE_URL=… npm run staff -- reset-password someone@example.com   # prints a new password once
DATABASE_URL=… npm run staff -- disable-mfa someone@example.com
```
Every change is written to the audit log and signs the user out everywhere.

---

## Before going live — needs expert review

These are **not** legal advice; have them checked by qualified professionals.

- [ ] **Privacy notice** (`/legal/privacy`, draft): DPDP Act 2023 (India) and the laws of every country you accept
      requests from; name the processors (Vercel, Neon, Resend, CallMeBot, Sentry) and their locations;
      retention periods; grievance officer. Remove the "Draft" banner once approved.
- [ ] **Quotation terms** (`/legal/terms`, draft) and the default terms in *Settings*.
- [ ] **Prescription-only medicines:** whether Rx products may be listed with prices on a public
      website (Drugs and Cosmetics Act/Rules, Drugs and Magic Remedies Act, export rules), what
      licence checks are required before quoting, and whether Rx prices should be hidden.
      New medicines default to *Prescription only* until someone verifies otherwise.
- [ ] **Cross-border supply:** export/import licensing and restrictions for the countries in the form.
- [ ] **Product information:** composition and descriptions must come from verified sources; no
      therapeutic claims.
- [ ] **Company details:** legal name, GSTIN, drug licence numbers, address, signatory — enter real,
      verified values in *Settings* (the seed only creates placeholders marked TODO).
- [ ] **GST on quotations:** quotations show a single "GST" line; confirm whether CGST/SGST/IGST
      split and HSN codes are required on your quotation documents.
- [ ] **About page** content (`src/app/(site)/about/page.tsx` has a TODO for verified company information).
- [ ] Only then set `ALLOW_INDEXING=true`.

---

## Project layout

```
drizzle/                 SQL migrations (committed; applied with npm run db:migrate)
scripts/db/              local-db.ts (dev Postgres), migrate.ts, repair-migrations.ts
scripts/data/            import-products.ts, product-list.ts, build-city-lists.ts
scripts/admin/           staff.ts (emergency CLI)
src/app/(site)/          public pages
src/app/admin/           staff workspace (login + (dashboard)/…)
src/app/api/             auth only. Health, catalogue, photos, PDF and template are served by backend/ (docs/api.md)
backend/                     Fastify API (TypeScript 7): bootstrap/, modules/, integrations/, infra/, shared/
docker-compose.yml       local Postgres and Redis (npm run docker:up)
docs/                    architecture.md, api.md, github-branch-protection.md
src/components/          ui/ (shadcn), site/, admin/, forms/
src/features/<domain>/   queries.ts (reads), actions.ts (Server Actions), schema.ts (Zod)
src/lib/                 auth guard, permissions, money maths, rate limit, audit, env, logger
tests/unit, tests/e2e    Vitest and Playwright
```
