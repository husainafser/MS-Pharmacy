import { closeRedis, getRedis } from "../infra/redis";
import { logger } from "./logger";
import type { AppInstance } from "./server";

/** Opens the connections the API owns (Redis today; database and queue later) and closes them with the server. */
export async function registerInfra(app: AppInstance) {
  if (getRedis()) {
    logger.info("infra.redis_enabled");
    app.addHook("onClose", async () => {
      await closeRedis();
    });
  } else {
    logger.info("infra.redis_disabled", { reason: "REDIS_URL is not set" });
  }
}
