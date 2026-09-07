"use client";

import { useState } from "react";
import Link from "next/link";
import { api, type SolanaBalance, type WalletPublic } from "@/lib/api";
import { safeExternalUrl } from "@/lib/safeUrl";
import { toast } from "@/lib/toast";
import FloatingModal from "@/components/FloatingModal";

function formatSol(value: number | undefined, hidden: boolean) {
  if (hidden) return "••••••••";
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 })} SOL`;
}

function formatToken(value: number, hidden: boolean, decimals = 6) {
  if (hidden) return "••••••";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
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
  const cluster = balance?.cluster || "devnet";
  const explorerHref = safeExternalUrl(balance?.explorerUrl);
  const tokens = balance?.tokens || [
    { mint: "", symbol: "USDC", name: "USD Coin", initials: "US", decimals: 6, amount: "0", uiAmount: 0 },
    { mint: "", symbol: "EURC", name: "EUR Coin", initials: "EU", decimals: 6, amount: "0", uiAmount: 0 },
  ];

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

  return (
    <article className="overflow-hidden border border-white/10 bg-[#0e1014] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">On-chain treasury</p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-white">Wallet Balance</h3>
          </div>
          <p className="mt-0.5 truncate font-mono text-[10px] text-white/35">
            {wallet.label ? `${wallet.label} · ` : ""}
            {shortAddr(wallet.address)}
            {wallet.isPrimary ? " · Principal" : ""}
            {wallet.verified === false ? " · Lectura" : ""}
            {" · "}
            {cluster}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setHidden((v) => !v)}
            className="text-[11px] text-white/40 hover:text-white"
          >
            {hidden ? "Mostrar" : "Ocultar"}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="text-[11px] text-white/40 hover:text-white"
          >
            Actualizar
          </button>
        </div>
      </div>

      <div className="mt-3">
        <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">Total Solana</p>
        <p className="mt-1 font-mono text-xl font-semibold leading-none tracking-tight text-gold">
          {formatSol(balance?.sol, hidden)}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-4">
        <button
          type="button"
          onClick={() => setAction("send")}
          className="text-[12px] text-gold hover:text-gold-light"
        >
          Send
        </button>
        <button
          type="button"
          onClick={() => setAction("deposit")}
          className="text-[12px] text-white/50 hover:text-white"
        >
          Deposit
        </button>
        <Link href="/trading?tab=jupiter" className="text-[12px] text-white/50 hover:text-gold">
          Trade
        </Link>
      </div>

      <div className="mt-3">
        <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">SPL utility tokens</p>
        <div className="grid grid-cols-2 gap-1.5">
          {tokens.map((token) => (
            <div
              key={`${token.symbol}-${token.mint || token.symbol}`}
              className="flex items-center justify-between gap-2 border border-white/[0.06] px-2 py-1.5"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[8px] font-black text-white">
                  {token.initials || token.symbol.slice(0, 2)}
                </div>
                <span className="truncate text-[11px] font-semibold text-white">{token.symbol}</span>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-white/70">
                {formatToken(token.uiAmount, hidden, Math.min(token.decimals || 6, 4))}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap justify-end gap-3">
        {onPrimary && !wallet.isPrimary && (
          <button
            type="button"
            onClick={onPrimary}
            className="text-[11px] text-white/40 hover:text-white"
          >
            Principal
          </button>
        )}
        {explorerHref && (
          <a
            href={explorerHref}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] text-white/40 hover:text-white"
          >
            Explorer
          </a>
        )}
        <button
          type="button"
          onClick={onUnlink}
          className="text-[11px] text-white/30 hover:text-red-400"
        >
          Desvincular
        </button>
      </div>

      <FloatingModal
        open={action === "send"}
        onClose={() => setAction(null)}
        title="Enviar"
        subtitle="Firma el envío en Phantom o Solflare."
      >
        <div className="space-y-4">
          <p className="text-[13px] leading-relaxed text-white/55">
            El desk muestra el saldo; no firma transferencias desde aquí. Abre tu wallet y envía desde
            la extensión.
          </p>
          <div className="border border-white/10 px-3 py-2">
            <p className="text-[11px] text-white/35">Tu dirección</p>
            <p className="mt-1 break-all font-mono text-[12px] text-white">{wallet.address}</p>
          </div>
          <div className="flex justify-end gap-4">
            <button type="button" onClick={() => setAction(null)} className="text-[13px] text-white/40 hover:text-white">
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => void copyAddress()}
              className="text-[13px] text-gold hover:text-gold-light"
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
        subtitle={cluster === "mainnet-beta" ? "Copia la dirección y deposita SOL." : "Devnet: airdrop de prueba o faucet."}
      >
        <div className="space-y-4">
          <div className="border border-white/10 px-3 py-2">
            <p className="text-[11px] text-white/35">Dirección de depósito</p>
            <p className="mt-1 break-all font-mono text-[12px] text-white">{wallet.address}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-4">
            <button type="button" onClick={() => setAction(null)} className="text-[13px] text-white/40 hover:text-white">
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => void copyAddress()}
              className="text-[13px] text-white/55 hover:text-white"
            >
              Copiar
            </button>
            {cluster !== "mainnet-beta" && (
              <button
                type="button"
                disabled={busy === "airdrop"}
                onClick={() => void depositAirdrop()}
                className="text-[13px] text-gold hover:text-gold-light disabled:opacity-40"
              >
                {busy === "airdrop" ? "Solicitando…" : "Airdrop 1 SOL"}
              </button>
            )}
          </div>
        </div>
      </FloatingModal>
    </article>
  );
}
