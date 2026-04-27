import { NextResponse } from "next/server";
import { fetchQuotes } from "@/lib/stockDataClient";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { tickers?: string[] };
    const tickers = payload.tickers ?? [];

    if (tickers.length === 0) {
      return NextResponse.json(
        {
          error: "No tickers were provided for the quote refresh."
        },
        { status: 400 }
      );
    }

    const response = await fetchQuotes(tickers);
    return NextResponse.json(response);
  } catch {
    return NextResponse.json(
      {
        error: "Live stock data could not be refreshed. Using demo prices."
      },
      { status: 500 }
    );
  }
}
