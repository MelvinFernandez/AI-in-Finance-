import { NextResponse } from "next/server";
import { fetchRecentNewsForPortfolio, getFallbackNewsResponse } from "@/lib/newsClient";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      holdings?: Array<{ ticker: string; shares: number; averageCost?: number }>;
    };
    const holdings =
      payload.holdings?.map((holding) => ({
        ...holding,
        averageCost: holding.averageCost ?? 0
      })) ?? [];

    if (holdings.length === 0) {
      return NextResponse.json(getFallbackNewsResponse());
    }

    const response = await fetchRecentNewsForPortfolio(holdings);
    return NextResponse.json(response);
  } catch {
    return NextResponse.json(getFallbackNewsResponse());
  }
}

export async function GET() {
  return NextResponse.json(getFallbackNewsResponse());
}
