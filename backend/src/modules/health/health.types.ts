export type HealthResult =
  | { httpStatus: 200; body: { status: "ok"; database: "ok"; latencyMs: number } }
  | { httpStatus: 503; body: { status: "degraded"; database: "unreachable" } };
