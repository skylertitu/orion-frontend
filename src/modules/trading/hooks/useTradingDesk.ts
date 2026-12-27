"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type BrokerAccountPublic, type BrokerStatus, type TradeOrderRecord } from "@/lib/api";
import { normalizePosition, type EnginePosition } from "../types";

export function useTradingDesk(pollIntervalMs = 8000) {
  const [accounts, setAccounts] = useState<BrokerAccountPublic[]>([]);
  const [brokers, setBrokers] = useState<BrokerStatus[]>([]);
  const [positions, setPositions] = useState<EnginePosition[]>([]);
  const [trades, setTrades] = useState<TradeOrderRecord[]>([]);

  const loadAccounts = useCallback(async () => {
    const [accRes, brokerRes] = await Promise.all([
      api.brokerAccounts.list(),
      api.engine.brokers(),
    ]);
    if (accRes.success && Array.isArray(accRes.data)) {
      setAccounts(accRes.data as BrokerAccountPublic[]);
    }
    if (brokerRes.success && Array.isArray(brokerRes.data)) {
      setBrokers(brokerRes.data);
    }
  }, []);

  const loadPositions = useCallback(async () => {
    const res = await api.engine.positions();
    if (!res.success || !Array.isArray(res.data)) return;
    setPositions((res.data as Record<string, unknown>[]).map(normalizePosition));
  }, []);

  const loadTrades = useCallback(async () => {
    const res = await api.engine.trades({ limit: 60 });
    if (!res.success || !Array.isArray(res.data)) return;
    setTrades(res.data);
  }, []);

  useEffect(() => {
    void loadAccounts();
    void loadPositions();
    void loadTrades();
    const id = setInterval(() => {
      void loadPositions();
      void loadTrades();
    }, pollIntervalMs);
    return () => clearInterval(id);
  }, [loadAccounts, loadPositions, loadTrades, pollIntervalMs]);

  return {
    accounts,
    brokers,
    positions,
    setPositions,
    trades,
    loadAccounts,
    loadPositions,
    loadTrades,
  };
}
