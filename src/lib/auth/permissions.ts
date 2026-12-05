import type { SessionPayload } from "./session";

export function flattenPermissions(rolePermissions: unknown[]): string[] {
  const set = new Set<string>();
  for (const p of rolePermissions) {
    if (typeof p === "string") set.add(p);
  }
  return [...set];
}

export function hasPermission(session: SessionPayload, permission: string): boolean {
  if (session.permissions.includes("*")) return true;
  return session.permissions.includes(permission);
}

export function canReadConversation(
  session: SessionPayload,
  conversation: { assignedUserId: number | null }
): boolean {
  if (hasPermission(session, "conversations:read_all")) return true;
  if (hasPermission(session, "conversations:read_assigned")) {
    if (conversation.assignedUserId === null) return true;
    if (conversation.assignedUserId === session.userId) return true;
  }
  return false;
}

export function canAssignConversation(
  session: SessionPayload,
  targetUserId: number | null
): boolean {
  if (hasPermission(session, "conversations:assign")) return true;
  if (
    targetUserId === session.userId &&
    hasPermission(session, "conversations:assign_self")
  ) {
    return true;
  }
  return false;
}

export function canSendMessage(
  session: SessionPayload,
  conversation: { assignedUserId: number | null }
): boolean {
  if (!hasPermission(session, "messages:send")) return false;
  if (hasPermission(session, "conversations:read_all")) return true;
  return conversation.assignedUserId === session.userId;
}
