# Architecture

Two apps in one repository.

| App | Folder | What it is | TypeScript |
| --- | --- | --- | --- |
| Website and staff workspace | `src/` | Next.js 16, the pages people see | 5.9 |
| REST API | `backend/` | Fastify 5, serves the `/api/*` routes | 7 |

## How a request flows

```
Browser -> Next (Vercel project 1)
             |  rewrites to FASTIFY_API_URL (always on)
             v
           Fastify (Vercel project 2)  -> Postgres
```

- The site and admin always call the same URLs, for example `/api/catalogue`.
- `next.config.ts` forwards these routes to Fastify: health, catalogue, product images, import template, quote PDF, `/api/docs`. There are no Next route handlers for them any more (the old ones were deleted after the cutover).
- `FASTIFY_API_URL` is the API's address. It is **required on Vercel** (the build fails without it, so a site never deploys with a dead catalogue). Locally it defaults to `http://127.0.0.1:4000`, so run `npm run api:dev` next to `npm run dev`. The address is fixed at build time: redeploy after changing it.
- To roll back, revert the commit that deleted the old handlers (`git revert`), then redeploy. Removing the variable no longer helps.
- Sign-in (`/api/auth/*`) always stays in Next.
- Cookies pass through the proxy. Fastify reads the Auth.js cookie with the same `AUTH_SECRET` and re-checks the staff row on every request.

## Code shared between the two apps

Fastify imports existing code from `src/` instead of copying it: the database (`@/db`), catalogue queries, the quotation PDF, the role matrix (`@/lib/permissions`).

- Inside `backend/`, `@/` means the Next app's `src/`. The API's own files use relative imports.
- The `server-only` package throws outside Next, so `backend/stubs/server-only.ts` replaces it.
- Shared packages (`drizzle-orm`, `postgres`, `zod`, `react`, `@react-pdf/renderer`, `@auth/core`) are pinned to the same versions in `backend/package.json`. A test fails if the two copies differ.
- Do not import `src/lib/authorization.ts` or `src/auth.ts` into the API. They need Next. Use `backend/src/shared/auth` instead.

## Folder map of `backend/`

```
backend/src/
  main.ts            local and Docker entry: starts the server
  index.ts           Vercel entry: exports the app
  app.ts             buildApp(): composes everything (tests use this)
  bootstrap/         everything that runs at start, one independent file each
    env  logger  server  security  docs  error-handler  infra  integrations  modules  shutdown
  modules/           features, one folder each
    health  catalogue  product-images  import-template  quotation-documents
  integrations/      external vendors (email, sms, whatsapp), port and adapter
  infra/             connections we keep open (redis)
  shared/            errors, types, http helper, auth (cookie and permission checks)
```

Each module has: `<name>.routes.ts`, `.schema.ts` (zod), `.service.ts` (logic), `.types.ts`, `.test.ts`, `index.ts`.

### Rules

- A module uses `integrations/*` and `infra/*` only through their `index.ts`. Never import a vendor SDK inside a module.
- A module never imports another module's internals.
- Direction: `modules` -> `integrations` / `infra` -> `shared`. `env.ts` and `logger.ts` in `bootstrap/` may be imported from anywhere.
- `bootstrap/modules.ts` is the only bootstrap file that imports modules.
- Adapters use `shared/http.ts` (timeout, retry) and never log secrets, message text, addresses or phone numbers.

### Add a feature

1. Copy a folder in `backend/src/modules/`, rename the files.
2. Register it in `backend/src/bootstrap/modules.ts`.
3. Give every route a zod schema and tags. Swagger is built from them.
4. If the Next site must call it, add its path to `fastifyRoutes` in `next.config.ts` and to the test in `tests/unit/next-config-rewrites.test.ts`.

### Add a third-party service

1. Copy `backend/src/integrations/email/`. Define the port in `<name>.types.ts`.
2. Keep a `console` adapter for development and tests (sends nothing).
3. Add the real vendor as one file in `providers/`, add its name to the enum in `<name>.config.ts`, and read its keys there.
4. To switch vendor later, change one env value. Modules do not change.

## Logs

JSON, one line per event, on stdout (same style as the Next app). The host collects and rotates them. Nothing is written to files. Credentials in headers are redacted.

## Local services

`docker-compose.yml` starts Postgres (port 54329) and Redis. Redis is optional: without `REDIS_URL` the API runs and rate limiting is off, because in-memory counters do not work across serverless instances.

## Two TypeScript versions

TypeScript 7 (the native compiler) has no stable programmatic API yet, which tools like typescript-eslint and Next.js rely on. So `backend/` uses 7 and the Next app stays on 5.9. Upgrade the Next app later, once those tools support 7.
