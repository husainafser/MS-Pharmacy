import pino, { type LoggerOptions } from "pino";
import { env } from "./env";

/**
 * One JSON line per event on stdout, in the same style as the Next app's logger
 * (`level`, `event`, `time`), so log search in Vercel keeps working.
 * Headers with credentials are redacted. Never pass passwords, tokens or personal data in fields.
 */
export const loggerOptions: LoggerOptions = {
  level: env.logLevel,
  messageKey: "event",
  base: undefined,
  timestamp: () => `,"time":"${new Date().toISOString()}"`,
  formatters: { level: (label) => ({ level: label }) },
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie", "headers.authorization", "headers.cookie", 'res.headers["set-cookie"]'],
    censor: "[redacted]"
  },
  serializers: {
    req: (request: { method?: string; url?: string }) => ({ method: request.method, url: request.url?.split("?")[0] }),
    res: (response: { statusCode?: number }) => ({ statusCode: response.statusCode }),
    err: pino.stdSerializers.err
  }
};

export const baseLogger = pino(loggerOptions);

type Fields = Record<string, unknown>;
const toFields = ({ error, ...rest }: Fields = {}) => (error === undefined ? rest : { ...rest, err: error });

/** For code outside a request: `logger.info("email.sent", { provider })`. */
export const logger = {
  info: (event: string, fields?: Fields) => baseLogger.info(toFields(fields), event),
  warn: (event: string, fields?: Fields) => baseLogger.warn(toFields(fields), event),
  error: (event: string, fields?: Fields) => baseLogger.error(toFields(fields), event)
};
