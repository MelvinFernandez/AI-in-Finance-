import { NextResponse } from "next/server";
import { checkOllamaHealth } from "@/lib/ollamaClient";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await checkOllamaHealth();

  return NextResponse.json(status, {
    status: status.connected && status.modelAvailable ? 200 : 503
  });
}

