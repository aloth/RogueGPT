import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getAuthConfigState,
  verifyBearerToken,
  verifySessionToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { authConfigured, authDisabled } = getAuthConfigState();

  if (authDisabled) {
    return NextResponse.json({
      authenticated: true,
      authConfigured,
      authDisabled,
    });
  }

  if (!authConfigured) {
    return NextResponse.json({
      authenticated: false,
      authConfigured: false,
      authDisabled: false,
    });
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasSession = await verifySessionToken(sessionCookie);
  const hasBearer = hasSession
    ? false
    : await verifyBearerToken(request.headers.get("authorization"));

  return NextResponse.json({
    authenticated: hasSession || hasBearer,
    authConfigured: true,
    authDisabled: false,
  });
}
