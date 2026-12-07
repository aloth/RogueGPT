import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getAuthConfigState,
  verifyBearerToken,
  verifySessionToken,
} from "@/lib/auth";

const PUBLIC_PATHS = new Set<string>([
  "/api/health",
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/status",
]);

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const { authDisabled, authConfigured } = getAuthConfigState();

  // Explicit local-only opt-in when no password secret is configured
  if (authDisabled) {
    return NextResponse.next();
  }

  const isApiRoute = pathname.startsWith("/api/");

  // Fail closed when auth secrets are missing
  if (!authConfigured) {
    if (isApiRoute) {
      return NextResponse.json(
        {
          error:
            "Authentication is not configured. Set ROGUEGPT_ADMIN_PASSWORD or ROGUEGPT_ADMIN_PASSWORD_HASH (or ROGUEGPT_AUTH_DISABLED=true for local development).",
        },
        { status: 503 }
      );
    }

    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const targetPath = `${pathname}${search}`;
    if (targetPath && targetPath !== "/") {
      loginUrl.searchParams.set("next", targetPath);
    }
    return NextResponse.redirect(loginUrl, 307);
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasValidSession = await verifySessionToken(sessionCookie);

  if (hasValidSession) {
    return NextResponse.next();
  }

  if (isApiRoute) {
    const hasValidBearer = await verifyBearerToken(
      request.headers.get("authorization")
    );
    if (hasValidBearer) {
      return NextResponse.next();
    }

    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  const targetPath = `${pathname}${search}`;
  loginUrl.searchParams.set("next", targetPath || "/");
  return NextResponse.redirect(loginUrl, 307);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.svg).*)"],
};
