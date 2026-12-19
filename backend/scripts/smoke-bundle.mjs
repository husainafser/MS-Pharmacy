// Starts the BUILT server (node server.js, after `npm run build`) the way Vercel runs it and calls it.
// It uses --no-experimental-require-module, which makes plain Node refuse require() of ES-module-only
// packages just like Vercel's runtime loader. That rule crashed every request once
// (ERR_REQUIRE_ESM from @fastify/static). Needs no database and no Redis.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const backend = fileURLToPath(new URL("..", import.meta.url));
if (!existsSync(`${backend}dist/app.js`)) {
  console.error("dist/app.js is missing. Run `npm run build` first.");
  process.exit(1);
}

const secret = "smoke-secret-smoke-secret-smoke-1234";
let failures = 0;

async function withServer(name, port, env, checks) {
  const child = spawn(process.execPath, ["--no-experimental-require-module", "server.js"], {
    cwd: backend,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, AUTH_SECRET: secret, REDIS_URL: "redis://127.0.0.1:6399", LOG_LEVEL: "error", PORT: String(port), ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  let exited = false;
  child.on("exit", () => (exited = true));

  const get = async (path) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(5000) });
    return { status: response.status, type: response.headers.get("content-type") ?? "" };
  };

  try {
    for (let i = 0; i < 40; i++) {
      if (exited) throw new Error("the server exited during start");
      try {
        await get("/api/health");
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 250));
        if (i === 39) throw new Error("the server did not start in 10 seconds");
      }
    }
    for (const [path, expected, kind] of checks) {
      const { status, type } = await get(path);
      const ok = status === expected && (!kind || type.includes(kind));
      if (!ok) failures++;
      console.log(`${ok ? "ok  " : "FAIL"} [${name}] GET ${path} -> ${status} ${type.split(";")[0]} (expected ${expected}${kind ? ` ${kind}` : ""})`);
    }
  } catch (error) {
    failures++;
    console.log(`FAIL [${name}] ${error.message}`);
    console.log(output.split("\n").filter((line) => line && !line.includes("health.database_unreachable") && !line.includes("redis.error")).slice(0, 6).join("\n"));
  } finally {
    child.kill();
  }
}

// Development mode: Swagger UI is open, so its files can be checked.
await withServer("dev docs", 4101, { NODE_ENV: "development", DOCS_ENABLED: "true" }, [
  ["/api/health", 503, "json"], // no database here: the route answers, which proves the app started
  ["/api/docs/json", 200, "json"],
  ["/api/docs/", 200, "html"],
  ["/api/docs/static/swagger-ui.css", 200, "css"],
  ["/api/docs/static/swagger-ui-bundle.js", 200, "javascript"],
  ["/api/docs/static/logo.svg", 200, "svg"]
]);

// Production mode: the docs need a signed-in super admin, the other routes work.
await withServer("production", 4102, { NODE_ENV: "production", DOCS_ENABLED: "true" }, [
  ["/api/health", 503, "json"],
  ["/api/catalogue?q=para", 200, "json"],
  ["/api/product-images/not-a-uuid", 404, "text"],
  ["/api/admin/import-template", 401, "json"],
  ["/api/documents/quotes/44444444-4444-4444-8444-444444444444", 401, "json"],
  ["/api/docs/json", 401, "json"],
  ["/api/docs/static/swagger-ui.css", 401, "json"],
  ["/nope", 404, "json"]
]);

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll smoke checks passed.");
process.exit(failures ? 1 : 0);
