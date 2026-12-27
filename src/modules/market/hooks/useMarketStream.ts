"use client";

import { useEffect, useRef, useState } from "react";
import {
  BINANCE_PAIRS,
  BINANCE_WS_URLS,
  fetchMarketStatus,
  fetchMarketTickers,
  type PairMarketStatus,
} from "@/lib/binance";
import type { LivePrice } from "../types";

const PRICE_FLUSH_MS = 400;
const REST_POLL_MS = 3000;

export function useMarketStream() {
  const [prices, setPrices] = useState<Map<string, LivePrice>>(new Map());
  const [pairStatus, setPairStatus] = useState<Map<string, PairMarketStatus>>(new Map());
  const [streamConnected, setStreamConnected] = useState(false);
  const [streamError, setStreamError] = useState<string | undefined>();

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const streamOkRef = useRef(false);
  const pendingPrices = useRef(new Map<string, LivePrice>());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wsUrlIndex = useRef(0);

  useEffect(() => {
    let cancelled = false;

    function applyTickers(
      rows: Array<{
        pair?: string;
        symbol: string;
        price: number;
        change: number;
        volume?: number;
        quoteVolume?: number;
        high?: number;
        low?: number;
      }>
    ) {
      for (const row of rows) {
        const pair = row.pair || (row.symbol.endsWith("USDT") ? row.symbol : `${row.symbol}USDT`);
        const prev = pendingPrices.current.get(pair);
        pendingPrices.current.set(pair, {
          symbol: pair,
          price: row.price,
          change: row.change,
          volume: row.volume ?? prev?.volume,
          quoteVolume: row.quoteVolume ?? prev?.quoteVolume,
          high: row.high ?? prev?.high,
          low: row.low ?? prev?.low,
        });
      }
      setPrices(new Map(pendingPrices.current));
      if (!streamOkRef.current) {
        streamOkRef.current = true;
        setStreamConnected(true);
      }
      setStreamError(undefined);
    }

    async function loadTickers() {
      try {
        const rows = await fetchMarketTickers();
        if (cancelled) return;
        applyTickers(rows);
      } catch (err: unknown) {
        if (cancelled) return;
        if (!streamOkRef.current) {
          setStreamConnected(false);
          setStreamError(err instanceof Error ? err.message : "No se pudieron cargar los mercados");
        }
      }
    }

    void loadTickers();
    const pollId = setInterval(() => {
      if (!cancelled) void loadTickers();
    }, REST_POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(pollId);
    };
  }, []);

  useEffect(() => {
    const streams = BINANCE_PAIRS.map((p) => `${p.symbol.toLowerCase()}@ticker`).join("/");

    function markStream(ok: boolean, error?: string) {
      if (ok) {
        if (!streamOkRef.current) {
          streamOkRef.current = true;
          setStreamConnected(true);
        }
        setStreamError(undefined);
      } else if (error && !streamOkRef.current) {
        setStreamError(error);
      }
    }

    function flushPrices() {
      flushTimer.current = undefined;
      setPrices(new Map(pendingPrices.current));
    }

    function schedulePriceFlush() {
      if (flushTimer.current) return;
      flushTimer.current = setTimeout(flushPrices, PRICE_FLUSH_MS);
    }

    function connect() {
      if (wsRef.current?.readyState === WebSocket.OPEN) return;

      const base = BINANCE_WS_URLS[wsUrlIndex.current % BINANCE_WS_URLS.length];
      const ws = new WebSocket(`${base}?streams=${streams}`);
      wsRef.current = ws;

      ws.onopen = () => markStream(true);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const d = msg.data ?? msg;
          if (!d.s) return;

          markStream(true);
          const prev = pendingPrices.current.get(d.s);
          pendingPrices.current.set(d.s, {
            symbol: d.s,
            price: parseFloat(d.c),
            change: parseFloat(d.P),
            volume: d.v != null ? parseFloat(d.v) : prev?.volume,
            quoteVolume: d.q != null ? parseFloat(d.q) : prev?.quoteVolume,
            high: d.h != null ? parseFloat(d.h) : prev?.high,
            low: d.l != null ? parseFloat(d.l) : prev?.low,
          });
          schedulePriceFlush();
        } catch {
          /* ignore */
        }
      };

      ws.onclose = () => {
        wsUrlIndex.current = (wsUrlIndex.current + 1) % BINANCE_WS_URLS.length;
        reconnectTimer.current = setTimeout(connect, 5000);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      clearTimeout(reconnectTimer.current);
      clearTimeout(flushTimer.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadStatus() {
      try {
        const rows = await fetchMarketStatus();
        if (cancelled) return;
        setPairStatus(new Map(rows.map((row) => [row.symbol, row])));
      } catch {
        /* keep ticker-only health */
      }
    }
    void loadStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    prices,
    pairStatus,
    streamConnected,
    streamError,
  };
}
