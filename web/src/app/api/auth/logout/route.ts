import { NextResponse } from "next/server";
import { buildSessionCookieOptions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    ...buildSessionCookieOptions(0),
    value: "",
    expires: new Date(0),
  });
  return response;
}
