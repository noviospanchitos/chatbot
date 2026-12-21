import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken, getAuthSecret } from "@/lib/auth/session";

function isPublicPath(pathname: string, method: string): boolean {
  if (pathname === "/login") return true;
  if (pathname === "/api/auth/login" && method === "POST") return true;
  if (pathname === "/api/auth/logout" && method === "POST") return true;
  if (pathname === "/api/webhooks/kapso" && method === "POST") return true;
  // Zernio: público, pero la ruta verifica la firma HMAC antes de procesar nada
  if (pathname === "/api/webhooks/zernio" && method === "POST") return true;
  if (pathname === "/api/cron/auto-messages" && method === "POST") return true;
  return false;
}

function isAdminApi(pathname: string): boolean {
  return pathname.startsWith("/api/admin/");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const method = request.method;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  if (isPublicPath(pathname, method)) {
    return NextResponse.next();
  }

  const secret = getAuthSecret();
  if (!secret) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "AUTH_SECRET no configurado" }, { status: 500 });
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token, secret) : null;

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const login = new URL("/login", request.url);
    login.searchParams.set("from", pathname);
    return NextResponse.redirect(login);
  }

  if (isAdminApi(pathname) && !session.permissions.includes("*") && !session.roleKeys.includes("admin")) {
    const adminPerms = ["users:read", "users:write", "roles:read", "roles:write"];
    const ok = adminPerms.some((p) => pathname.includes("/users") && session.permissions.includes(p));
    if (pathname.includes("/admin/users") || pathname.includes("/admin/roles")) {
      if (!session.permissions.includes("*") && !session.roleKeys.includes("admin") && !ok) {
        return NextResponse.json({ error: "Prohibido" }, { status: 403 });
      }
    }
  }

  if (pathname === "/login") {
    return NextResponse.redirect(new URL("/admin/inbox", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
