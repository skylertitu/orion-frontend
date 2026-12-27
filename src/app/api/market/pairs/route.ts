import { NextRequest, NextResponse } from "next/server";
import { BINANCE_PAIRS } from "@/lib/binance";
import { ALL_ORION_MARKETS, CRYPTO_MARKETS, FOREX_MARKETS, COMMODITY_MARKETS, INDEX_MARKETS } from "@/lib/markets";

export async function GET(req: NextRequest) {
  const category = (req.nextUrl.searchParams.get("category") || "").toLowerCase();
  if (category === "all") return NextResponse.json(ALL_ORION_MARKETS);
  if (category === "forex") return NextResponse.json(FOREX_MARKETS);
  if (category === "commodities") return NextResponse.json(COMMODITY_MARKETS);
  if (category === "indices") return NextResponse.json(INDEX_MARKETS);
  if (category === "crypto") return NextResponse.json(CRYPTO_MARKETS);
  return NextResponse.json(BINANCE_PAIRS);
}
