import { NextRequest, NextResponse } from "next/server";
import { binancePublicGet, isValidBinanceSymbol, normalizeSymbol, DEFAULT_SYMBOL } from "@/lib/binance";
import { ALL_ORION_MARKETS } from "@/lib/markets";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3008";

export async function GET(req: NextRequest) {
  const rawSymbol = (req.nextUrl.searchParams.get("symbol") || DEFAULT_SYMBOL).trim().toUpperCase();
  const broker = req.nextUrl.searchParams.get("broker")?.toLowerCase();

  // Si se solicita broker específico o el símbolo es un par MT5 / no Binance
  const isKnownNonBinance = ALL_ORION_MARKETS.some(
    (m) => m.symbol === rawSymbol && m.category !== "crypto"
  );

  if (broker === "mt5" || isKnownNonBinance) {
    try {
      const res = await fetch(`${BACKEND_URL}/api/market/price?symbol=${encodeURIComponent(rawSymbol)}&broker=${broker || "mt5"}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        return NextResponse.json(json.data || json);
      }
    } catch {
      /* continuar a fallback */
    }
  }

  const symbol = normalizeSymbol(rawSymbol);

  if (!isValidBinanceSymbol(symbol)) {
    // Si no es un símbolo directo de Binance, intentamos backend
    try {
      const res = await fetch(`${BACKEND_URL}/api/market/price?symbol=${encodeURIComponent(rawSymbol)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        return NextResponse.json(json.data || json);
      }
    } catch {
      // noop
    }
    return NextResponse.json({ error: `Par no disponible: ${rawSymbol}` }, { status: 400 });
  }

  try {
    const res = await binancePublicGet(`/ticker/price?symbol=${encodeURIComponent(symbol)}`);
    const data = await res.json();
    return NextResponse.json({ symbol: data.symbol, price: parseFloat(data.price) });
  } catch {
    return NextResponse.json({ error: "No se pudo conectar con el proveedor de mercado" }, { status: 502 });
  }
}
