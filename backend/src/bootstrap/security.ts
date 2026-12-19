import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { getRedis } from "../infra/redis";
import { env } from "./env";
import { logger } from "./logger";
import type { AppInstance } from "./server";

/**
 * Security headers, CORS and rate limiting.
 * - CORS is closed: browsers reach this API through the Next app on the same origin.
 * - The cross-origin resource policy is left off so product photos can still be embedded elsewhere, as today.
 * - Rate limiting needs Redis (in-memory counters do not work across serverless instances). Without Redis it is off.
 */
export async function registerSecurity(app: AppInstance) {
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        // Forcing HTTPS breaks http://localhost in development.
        upgradeInsecureRequests: env.isProduction ? [] : null
      }
    },
    hsts: env.isProduction,
    crossOriginResourcePolicy: false
  });
  await app.register(cors, { origin: false });

  const redis = getRedis();
  if (redis) {
    await app.register(rateLimit, { global: true, max: 300, timeWindow: "1 minute", redis, skipOnError: true, nameSpace: "msp:rl:" });
  } else {
    logger.info("security.rate_limit_disabled", { reason: "REDIS_URL is not set" });
  }
}
