"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { api, type SolanaBalance, type WalletPublic } from "@/lib/api";
import { safeExternalUrl } from "@/lib/safeUrl";
import { toast } from "@/lib/toast";
import FloatingModal from "@/components/FloatingModal";

function formatSol(value: number | undefined, hidden: boolean) {
  if (hidden) return "••••••••";
  if (value == null || Number.isNaN(value)) return "0.0000 SOL";
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 })} SOL`;
}

function formatToken(value: number, hidden: boolean, decimals = 4) {
  if (hidden) return "••••";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(decimals, 4),
    maximumFractionDigits: Math.min(decimals, 4),
  });
}

function shortAddr(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

type ActionModal = "send" | "deposit" | null;

export default function WalletTreasuryCard({
  wallet,
  balance,
  onRefresh,
  onUnlink,
  onPrimary,
}: {
  wallet: WalletPublic;
  balance?: SolanaBalance;
  onRefresh: () => void;
  onUnlink: () => void;
  onPrimary?: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState<"airdrop" | null>(null);
  const [action, setAction] = useState<ActionModal>(null);
  const reduced = useReducedMotion();
  const cluster = balance?.cluster || "devnet";
  const explorerHref = safeExternalUrl(balance?.explorerUrl);

  const rawTokens = balance?.tokens || [
    { mint: "", symbol: "USDC", name: "USD Coin", initials: "US", decimals: 6, amount: "0", uiAmount: 0 },
    { mint: "", symbol: "EURC", name: "EUR Coin", initials: "EU", decimals: 6, amount: "0", uiAmount: 0 },
  ];

  // Mostrar siempre USDC y EURC; ocultar tokens desconocidos con saldo 0 para evitar ruido visual
  const coreSymbols = new Set(["USDC", "EURC", "USDT", "SOL"]);
  const visibleTokens = rawTokens.filter(
    (t) => coreSymbols.has(t.symbol.toUpperCase()) || (t.uiAmount ?? 0) > 0
  );
  const hiddenZeroCount = rawTokens.length - visibleTokens.length;

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(wallet.address);
      toast.success("Dirección copiada");
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  async function depositAirdrop() {
    await copyAddress();
    if (cluster === "mainnet-beta") {
      toast.info("Dirección copiada para depositar.");
      setAction(null);
      return;
    }
    setBusy("airdrop");
    const res = await api.wallets.airdrop(wallet.address, 1);
    if (res.success) {
      toast.success("1 SOL de prueba en Devnet");
      onRefresh();
      setAction(null);
    } else {
      await copyAddress();
      toast.error(res.error || "El RPC no dio airdrop. Dirección copiada; usa faucet.solana.com");
    }
    setBusy(null);
  }

  const walletTitle = wallet.label?.trim() || "Wallet Solana";
  const clusterLabel = cluster === "mainnet-beta" ? "Mainnet" : "Devnet";

  return (
    <motion.article
      whileHover={reduced ? undefined : { y: -2 }}
      transition={{ duration: 0.2 }}
      className={`relative flex h-full flex-col justify-between overflow-hidden rounded-[24px] border p-5 backdrop-blur-2xl transition-colors ${
        wallet.isPrimary
          ? "border-gold/30 bg-[#0a0a0a]/90 shadow-[0_16px_44px_rgba(0,0,0,0.75)]"
          : "border-white/[0.08] bg-[#0a0a0a]/80 hover:border-white/15 hover:bg-[#0d0d0d]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-10 top-0 h-px ${
          wallet.isPrimary ? "orion-hairline opacity-90" : "bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-60"
        }`}
      />
      <div>
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-bold text-white">{walletTitle}</h3>
              {wallet.isPrimary && (
                <span className="rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold text-gold">
                  Principal
                </span>
              )}
              {wallet.verified === false && (
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                  Solo lectura
                </span>
              )}
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                {clusterLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void copyAddress()}
              title="Copiar dirección completa"
              className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500 transition hover:text-zinc-200"
            >
              <span>{shortAddr(wallet.address)}</span>
              <span className="text-[10px] text-zinc-600">Copiar</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHidden((v) => !v)}
              className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-white/20 hover:text-white"
            >
              {hidden ? "Mostrar" : "Ocultar"}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-white/20 hover:text-white"
            >
              Actualizar
            </button>
          </div>
        </div>

        {/* Saldo principal */}
        <div className="mt-5 rounded-xl border border-white/[0.06] bg-black/30 px-4 py-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            Saldo disponible
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-gold">
            {formatSol(balance?.sol, hidden)}
          </p>
        </div>

        {/* Acciones rápidas */}
        <div className="mt-3.5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setAction("send")}
            className="rounded-xl border border-gold/30 bg-gold/10 py-2 text-xs font-semibold text-gold transition hover:bg-gold/20"
          >
            Enviar
          </button>
          <button
            type="button"
            onClick={() => setAction("deposit")}
            className="rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
          >
            Depositar
          </button>
          <Link
            href="/trading?tab=jupiter"
            className="flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs font-semibold text-zinc-200 transition hover:border-gold/30 hover:text-gold"
          >
            Operar
          </Link>
        </div>

        {/* Tokens SPL */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Tokens SPL
            </p>
            {hiddenZeroCount > 0 && (
              <span className="text-[10px] text-zinc-600">
                +{hiddenZeroCount} sin saldo
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {visibleTokens.map((token) => (
              <div
                key={`${token.symbol}-${token.mint || token.symbol}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-[9px] font-bold text-zinc-200">
                    {token.initials || token.symbol.slice(0, 2)}
                  </div>
                  <span className="truncate text-xs font-semibold text-zinc-200">{token.symbol}</span>
                </div>
                <span className="shrink-0 font-mono text-xs text-zinc-400">
                  {formatToken(token.uiAmount, hidden, Math.min(token.decimals || 6, 4))}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Pie de acciones */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
        <div>
          {onPrimary && !wallet.isPrimary ? (
            <button
              type="button"
              onClick={onPrimary}
              className="text-[11px] font-medium text-gold/80 transition hover:text-gold"
            >
              Marcar como principal
            </button>
          ) : (
            <span className="text-[11px] text-zinc-600">Wallet activa</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {explorerHref && (
            <a
              href={explorerHref}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-medium text-zinc-400 transition hover:text-white"
            >
              Explorer
            </a>
          )}
          <button
            type="button"
            onClick={onUnlink}
            className="text-[11px] font-medium text-zinc-500 transition hover:text-red-400"
          >
            Desvincular
          </button>
        </div>
      </div>

      <FloatingModal
        open={action === "send"}
        onClose={() => setAction(null)}
        title="Enviar fondos"
        subtitle="Firma el envío directamente desde Phantom o Solflare."
      >
        <div className="space-y-4">
          <p className="text-[13px] leading-relaxed text-zinc-400">
            Por seguridad, ORION consulta tu saldo pero nunca guarda tu clave privada ni firma retiros.
            Abre tu extensión para realizar el envío.
          </p>
          <div className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5">
            <p className="text-[11px] text-zinc-500">Tu dirección</p>
            <p className="mt-1 break-all font-mono text-xs text-white">{wallet.address}</p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAction(null)}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:text-white"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => void copyAddress()}
              className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light"
            >
              Copiar dirección
            </button>
          </div>
        </div>
      </FloatingModal>

      <FloatingModal
        open={action === "deposit"}
        onClose={() => setAction(null)}
        title="Depositar"
        subtitle={
          cluster === "mainnet-beta"
            ? "Copia tu dirección y envía SOL desde tu wallet."
            : "Red Devnet: solicita 1 SOL de prueba o usa un faucet."
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5">
            <p className="text-[11px] text-zinc-500">Dirección de depósito</p>
            <p className="mt-1 break-all font-mono text-xs text-white">{wallet.address}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setAction(null)}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:text-white"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => void copyAddress()}
              className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
            >
              Copiar dirección
            </button>
            {cluster !== "mainnet-beta" && (
              <button
                type="button"
                disabled={busy === "airdrop"}
                onClick={() => void depositAirdrop()}
                className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-black transition hover:bg-gold-light disabled:opacity-40"
              >
                {busy === "airdrop" ? "Solicitando…" : "Airdrop 1 SOL"}
              </button>
            )}
          </div>
        </div>
      </FloatingModal>
    </motion.article>
  );
}
