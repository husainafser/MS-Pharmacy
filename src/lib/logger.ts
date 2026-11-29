/**
 * Structured JSON logs (one line per event) — searchable in Vercel's log viewer.
 * Never pass passwords, tokens, full addresses or other personal data in `fields`.
 */
type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

function serializeError(error: unknown) {
  if (error instanceof Error) return { name: error.name, message: error.message, stack: process.env.NODE_ENV === "production" ? undefined : error.stack };
  return { message: String(error) };
}

function write(level: Level, event: string, fields: Fields = {}) {
  const entry: Record<string, unknown> = { level, event, time: new Date().toISOString() };
  for (const [key, value] of Object.entries(fields)) entry[key] = key === "error" ? serializeError(value) : value;
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const logger = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields)
};
