import type { FastifyReply, FastifyRequest } from "fastify";
import { can, type Permission } from "@/lib/permissions";
import { AppError } from "../errors";
import { getStaffFromCookie } from "./session";
import type { StaffSession } from "./auth.types";

declare module "fastify" {
  interface FastifyRequest {
    /** Set by requirePermission(). */
    staff?: StaffSession;
  }
}

export type PermissionMessages = { unauthorized: string; forbidden: string };

/**
 * A Fastify preHandler: 401 when nobody is signed in, 403 when the role lacks the permission.
 * The messages are per route because the old Next routes did not agree on them (kept exactly as they were, so clients see no change).
 * Responses are never cacheable.
 */
export function requirePermission(permission: Permission, messages: PermissionMessages = { unauthorized: "Unauthorized", forbidden: "Forbidden" }) {
  return async function checkPermission(request: FastifyRequest, reply: FastifyReply) {
    reply.header("Cache-Control", "private, no-store");
    const staff = await getStaffFromCookie(request.headers.cookie);
    if (!staff) throw new AppError(401, messages.unauthorized, "unauthorized");
    if (!can(staff.role, permission)) throw new AppError(403, messages.forbidden, "forbidden");
    request.staff = staff;
  };
}
