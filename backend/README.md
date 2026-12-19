# MS Pharma Impex API (Fastify)

REST routes behind the website and staff workspace. TypeScript 7, Fastify 5, zod, Swagger.

- Full guide: [../docs/api.md](../docs/api.md)
- Structure and rules: [../docs/architecture.md](../docs/architecture.md)

```bash
cp .env.example .env        # local database only
npm install                 # or, from the repo root: npm run api:install
npm run dev                 # http://localhost:4000, Swagger at /api/docs
npm run typecheck && npm test
npm run build               # dist/app.js; then `npm start` (or Vercel) runs server.js, which loads it
```

This API shares code with the Next app in `../src` (database, queries, PDF, role matrix). Inside `backend/`, `@/` means `../src`.
It never reads the repo-root `.env`.
