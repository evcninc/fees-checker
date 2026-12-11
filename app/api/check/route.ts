import { NextResponse } from "next/server";
import { z } from "zod";
import { ADDRESS_RE, checkFees } from "@/lib/fees";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A Montra check for a wallet with many launched tokens fetches up to 200
// token details; give the function the full Vercel allowance.
export const maxDuration = 60;

const requestSchema = z.object({
  address: z
    .string()
    .trim()
    .max(42)
    .regex(
      ADDRESS_RE,
      "Enter a valid wallet address (0x followed by 40 hex characters).",
    ),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Enter a valid wallet address (0x followed by 40 hex characters).",
      },
      { status: 400 },
    );
  }
  const result = await checkFees(parsed.data.address);
  return NextResponse.json(result);
}
