// What the production entry (backend/server.js) loads from the bundle: dist/app.js.
// The name is deliberately not app, index or server, so Vercel does not take it as the entry.
export { env, logger, registerShutdown } from "./bootstrap";
export { buildApp } from "./build-app";
