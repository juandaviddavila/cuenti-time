import { NextResponse } from "next/server";
import { publicTurnstileConfig } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

/** Public: tells the login and registration pages whether to load the bot check. */
export async function GET() {
  return NextResponse.json(publicTurnstileConfig(), { headers: { "Cache-Control": "no-store" } });
}
