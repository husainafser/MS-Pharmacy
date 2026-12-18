// Vercel entry point: exports the ready Fastify instance.
// Verify the exact entry rules against Vercel's Fastify docs before the cutover (Phase 4).
import { buildApp } from "./app";

const app = await buildApp();
await app.ready();

export default app;
