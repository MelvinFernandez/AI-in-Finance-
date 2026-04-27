import Header from "@/components/Header";
import MarketLensDashboard from "@/components/MarketLensDashboard";
import { sampleMarketContext } from "@/lib/mockData";

export default function HomePage() {
  const asOfDate = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long"
  }).format(new Date());

  return (
    <main className="min-h-screen">
      <Header asOfDate={asOfDate} />
      <MarketLensDashboard asOfDate={asOfDate} marketContext={sampleMarketContext} />
    </main>
  );
}
