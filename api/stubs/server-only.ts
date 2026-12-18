// Replaces the "server-only" package outside Next.js.
// Next uses that package to stop server code from reaching the browser. The real package
// throws when it is imported by plain Node, so the API maps it to this empty module.
export {};
