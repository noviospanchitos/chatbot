import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  getAuthSecret,
  SESSION_COOKIE,
  type SessionPayload,
  verifySessionToken,
} from "./session";
import { flattenPermissions } from "./permissions";

export async function getSessionFromRequest(): Promise<SessionPayload | null> {
  const secret = getAuthSecret();
  if (!secret) return null;
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token, secret);
}

export async function buildSessionForUser(userId: number): Promise<SessionPayload | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId, estado: "ACTIVO" },
    include: { userRoles: { include: { role: true } } },
  });
  if (!user) return null;

  const roleKeys: string[] = [];
  const permSet = new Set<string>();
  for (const ur of user.userRoles) {
    if (ur.role.estado !== "ACTIVO") continue;
    roleKeys.push(ur.role.key);
    const perms = ur.role.permissions;
    if (Array.isArray(perms)) {
      for (const p of flattenPermissions(perms)) permSet.add(p);
    }
  }

  return {
    userId: user.id,
    email: user.email,
    nombre: user.nombre,
    roleKeys,
    permissions: [...permSet],
    exp: 0,
  };
}

export async function setSessionCookie(payload: Omit<SessionPayload, "exp">) {
  const secret = getAuthSecret();
  if (!secret) throw new Error("AUTH_SECRET no configurado");
  const token = await createSessionToken(payload, secret);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}
