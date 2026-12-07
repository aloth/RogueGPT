import { NextRequest, NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSessionToken,
  getAuthConfigState,
  verifyAdminPassword,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(request: NextRequest) {
  const { authDisabled, authConfigured } = getAuthConfigState();

  if (authDisabled) {
    return NextResponse.json({ ok: true, authDisabled: true });
  }

  if (!authConfigured) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Authentication is not configured on this server. Set ROGUEGPT_ADMIN_PASSWORD or ROGUEGPT_ADMIN_PASSWORD_HASH.",
      },
      { status: 503 }
    );
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body?.password === "string") {
      password = body.password;
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const valid = await verifyAdminPassword(password);
  if (!valid) {
    // Small constant brute-force mitigation delay on failed authentication
    await sleep(350);
    return NextResponse.json(
      { ok: false, error: "Invalid password. Access denied." },
      { status: 401 }
    );
  }

  const token = await createSessionToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    ...buildSessionCookieOptions(),
    value: token,
  });

  return response;
}
