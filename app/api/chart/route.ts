import { NextResponse } from "next/server";
import { fetchChartSeries } from "@/lib/chartDataClient";
import type { ChartRange } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      tickers?: string[];
      range?: ChartRange;
    };
    const tickers = payload.tickers ?? [];
    const range = payload.range ?? "1M";

    if (tickers.length === 0) {
      return NextResponse.json(
        {
          error: "No tickers were provided for the chart refresh."
        },
        { status: 400 }
      );
    }

    return NextResponse.json(await fetchChartSeries(tickers, range));
  } catch {
    return NextResponse.json(
      {
        error: "Historical chart data could not be refreshed."
      },
      { status: 500 }
    );
  }
}
