# API guide

## Routes

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /api/health` | public | 200 when the database answers, 503 otherwise. Never cached. |
| `GET /api/catalogue?q=` or `?ids=` | public | Published products only. Bad values are ignored, never rejected. |
| `GET /api/product-images/:id` | public | Image bytes. `?size=thumb` for the small version. Cached for a year. |
| `GET /api/admin/import-template` | staff with `manage_catalogue` | CSV file. |
| `GET /api/documents/quotes/:id` | staff with `view_quotes` | Quotation PDF. |

Errors have the shape `{ "error": "message", "code": "machine_code" }`. Older clients only read `error`.

## Swagger

- Open `/api/docs` (UI) or `/api/docs/json` (OpenAPI 3.1 file).
- **Local development:** open to everyone. Start the API with `npm run api:dev` and visit `http://localhost:4000/api/docs`.
- **Production:** off unless `DOCS_ENABLED=true`. When on, it needs a signed-in super admin (`view_audit`). Sign in at `/admin/login` first, then open `/api/docs` on the same site (it works once `FASTIFY_API_URL` is set).
- The docs come from the zod schemas on each route, so they cannot drift. A test fails if a route is missing from the spec.

## Run it locally

```bash
cp backend/.env.example backend/.env     # local database only. The API never reads the repo-root .env.
npm run api:install
npm run docker:up                # Postgres on 54329 and Redis (needs Docker)
npm run api:dev                  # http://localhost:4000
```

`backend/.env` must point to a local database. Never put the live database URL there.

## Environment variables (API)

| Name | Needed | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | Same database as the Next app. |
| `AUTH_SECRET` | production | Same value as the Next app (32+ characters). Needed to read the staff cookie. |
| `PORT`, `HOST` | no | Default 4000 and 0.0.0.0. |
| `LOG_LEVEL` | no | `info` by default. |
| `DOCS_ENABLED` | no | `true` or `false`. Default: on in development, off in production. |
| `REDIS_URL` | no | Turns on Redis and rate limiting. |
| `EMAIL_PROVIDER`, `SMS_PROVIDER`, `WHATSAPP_PROVIDER` | no | `console` only for now. |

## Commands

| Task | Command |
| --- | --- |
| Run the API | `npm run api:dev` |
| Typecheck (TypeScript 7) | `npm run api:typecheck` |
| Tests | `npm run api:test` |
| Build the bundle | `npm run api:build` |
| Everything | `npm run check` |

## Tests

- `backend/src/**/*.test.ts`: unit tests next to the code.
- `backend/tests/parity/`: sends the same request to the old Next handler and to Fastify and compares status, body and headers.
- `backend/tests/docs.test.ts`: Swagger lists every route and follows the production rules.
- `tests/e2e/api.spec.ts`: end to end, against Next by default or against Fastify when `E2E_API_URL` is set. CI runs both.

## Vercel runtime rules (learned the hard way)

- **Entry is plain JavaScript** (`backend/server.js`). Vercel compiles `.ts` entries itself and that output cannot start.
- **No `require()` of ES-module-only packages.** Plain Node 22+ allows it, Vercel's loader throws `ERR_REQUIRE_ESM`. This crashed every request once: Swagger UI (CommonJS) needs `@fastify/static`, which needs `content-disposition` (ES module only). The fix is in `tsup.config.ts`: Swagger UI is bundled (`noExternal`) and its asset folder is copied to `dist/swagger-ui-static`. If you add a CommonJS package that needs an ES-module-only one, bundle it the same way.
- **`npm run api:smoke`** builds the API, starts it with `--no-experimental-require-module` (the same rule) and calls it. CI runs it. It fails on the bug above.
- **No top-level `api/` folder, no Dockerfile in `backend/`**, and `tsconfig.json` stays small. Tests in `backend/tests/vercel-layout.test.ts` guard these.

## Cutover to Fastify (owner steps)

1. Create a second Vercel project from this repo with **Root Directory** `backend`, region `sin1`. Make sure files outside the root directory are included in the build (the API bundles code from `../src`).
2. Set its environment variables: `DATABASE_URL`, `AUTH_SECRET` (same as the Next project), optional `REDIS_URL`, and `DOCS_ENABLED=true` if you want Swagger in production.
3. Vercel finds the server by file name. `backend/server.js` is the entry on purpose: plain JavaScript that imports `fastify`, calls `listen()` and loads the bundle (`dist/app.js`) made by `npm run build`. Vercel compiles `.ts` entries itself, and that plain compile cannot run our code (no file extensions on imports, `@/` aliases not rewritten), which crashed every request with `FUNCTION_INVOCATION_FAILED`. Keep it that way: no `src/app`, `src/index` or `src/server`, and do not turn `server.js` into TypeScript.
4. On the Next project, set `FASTIFY_API_URL` to the API's URL for a **preview** first. Check: catalogue search, quote form, photos, import template download, quote PDF download, `/api/docs`.
5. Set it for production. To roll back, remove it and redeploy. The old routes answer again.
6. After a stable period, the old handlers in `src/app/api/` (except `auth`) can be deleted. Do this as a separate change.
