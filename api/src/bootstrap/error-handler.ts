import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from "fastify-type-provider-zod";
import { AppError } from "../shared/errors";
import type { ApiErrorBody } from "../shared/types";
import type { AppInstance } from "./server";

/** One place for every error and 404. Bodies use `{ error, code }`, like the Next app's `{ error }`. */
export function registerErrorHandler(app: AppInstance) {
  app.setNotFoundHandler((_request, reply) => {
    const body: ApiErrorBody = { error: "Not found", code: "not_found" };
    return reply.code(404).send(body);
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      const body: ApiErrorBody = { error: error.message, code: error.code };
      return reply.code(error.status).send(body);
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.code(400).send({ error: "Invalid request.", code: "validation_error", issues: error.validation.map((issue) => ({ path: issue.instancePath, message: issue.message })) });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (!isResponseSerializationError(error) && typeof status === "number" && status >= 400 && status < 500) {
      const body: ApiErrorBody = { error: error instanceof Error ? error.message : "Bad request.", code: (error as { code?: string }).code?.toLowerCase() };
      return reply.code(status).send(body);
    }
    request.log.error({ err: error }, "request.failed");
    const body: ApiErrorBody = { error: "Internal server error.", code: "internal_error" };
    return reply.code(500).send(body);
  });
}
