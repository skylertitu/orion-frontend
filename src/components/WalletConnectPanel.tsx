"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, type SolanaBalance, type WalletPublic } from "@/lib/api";
import { toast } from "@/lib/toast";
import WalletTreasuryCard from "@/components/WalletTreasuryCard";
import FloatingModal from "@/components/FloatingModal";
import {
  connectPhantom,
  connectSolflare,
  disconnectPhantom,
  disconnectSolflare,
  getPhantom,
  getSolflare,
  isPhantomInstalled,
  isSolflareInstalled,
  looksLikeSolanaAddress,
  signPhantomMessage,
  signSolflareMessage,
  waitForPhantom,
  waitForSolflare,
} from "@/lib/solanaWallet";

const inputClass =
  "mt-1.5 w-full appearance-none border-b border-white/15 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/25 focus:border-gold [color-scheme:dark]";

type WalletKind = "phantom" | "solflare";
type ModalStep = "choose" | "manual" | "connect";

const WALLET_APPS: Array<{
  id: WalletKind;
  label: string;
  installUrl: string;
}> = [
  { id: "phantom", label: "Phantom", installUrl: "https://phantom.app/download" },
  { id: "solflare", label: "Solflare", installUrl: "https://solflare.com" },
];

export default function WalletConnectPanel() {
  const [wallets, setWallets] = useState<WalletPublic[]>([]);
  const [balances, setBalances] = useState<Record<string, SolanaBalance>>({});
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState<WalletKind | null>(null);
  const [savingManual, setSavingManual] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<ModalStep>("choose");
  const [accountName, setAccountName] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [phantomOk, setPhantomOk] = useState(false);
  const [solflareOk, setSolflareOk] = useState(false);

  const installed = { phantom: phantomOk, solflare: solflareOk };

  const loadBalances = useCallback(async (rows: WalletPublic[]) => {
    const next: Record<string, SolanaBalance> = {};
    await Promise.all(
      rows.map(async (row) => {
        const res = await api.wallets.balance(row.address);
        if (res.success && res.data) next[row.address] = res.data;
      })
    );
    setBalances(next);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const walletsRes = await api.wallets.list();
    if (walletsRes.success && Array.isArray(walletsRes.data)) {
      setWallets(walletsRes.data);
      void loadBalances(walletsRes.data);
    } else {
      toast.error(walletsRes.error || "No se pudieron cargar las wallets");
    }
    setLoading(false);
  }, [loadBalances]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.all([waitForPhantom(4000), waitForSolflare(4000)]);
      if (cancelled) return;
      setPhantomOk(isPhantomInstalled());
      setSolflareOk(isSolflareInstalled());
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function closeModal() {
    setOpen(false);
    setStep("choose");
    setAccountName("");
    setManualAddress("");
    setConnecting(null);
  }

  function openCreate() {
    setStep("choose");
    setAccountName("");
    setManualAddress("");
    setOpen(true);
  }

  async function linkExtension(kind: WalletKind) {
    const app = WALLET_APPS.find((item) => item.id === kind);
    const isInstalled = kind === "phantom" ? isPhantomInstalled() : isSolflareInstalled();
    if (!isInstalled) {
      window.open(app?.installUrl, "_blank", "noreferrer");
      toast.info(`Instala ${app?.label} y recarga esta pestaña`);
      return;
    }
    setConnecting(kind);
    try {
      const address = kind === "phantom" ? await connectPhantom() : await connectSolflare();
      const nonceRes = await api.wallets.nonce(address);
      const nonce = nonceRes.data;
      if (!nonceRes.success || !nonce?.message) {
        throw new Error(nonceRes.error || "No se pudo crear el nonce");
      }
      toast.info(`Firma en ${app?.label}`);
      const signature =
        kind === "phantom"
          ? await signPhantomMessage(nonce.message)
          : await signSolflareMessage(nonce.message);
      const linkRes = await api.wallets.link({
        address,
        signature,
        nonce: nonce.nonce,
        issuedAt: nonce.issuedAt,
        label: accountName.trim() || app?.label || "Solana",
      });
      if (!linkRes.success) {
        throw new Error(linkRes.error || "No se pudo vincular la wallet");
      }
      closeModal();
      toast.success("Cuenta conectada en Devnet");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo conectar la wallet");
    }
    setConnecting(null);
  }

  async function handleManual(e: FormEvent) {
    e.preventDefault();
    const name = accountName.trim();
    const address = manualAddress.trim();
    if (!name) {
      toast.error("Ponle un nombre a la cuenta");
      return;
    }
    if (!looksLikeSolanaAddress(address)) {
      toast.error("Pega una dirección Solana válida");
      return;
    }
    setSavingManual(true);
    const res = await api.wallets.linkManual({ address, label: name });
    if (res.success) {
      closeModal();
      toast.success("Cuenta creada en Devnet (solo lectura hasta que firmes)");
      load();
    } else {
      toast.error(res.error || "No se pudo vincular la dirección");
    }
    setSavingManual(false);
  }

  async function handlePrimary(id: number) {
    const res = await api.wallets.setPrimary(id);
    if (res.success) load();
    else toast.error(res.error || "No se pudo marcar como principal");
  }

  async function handleUnlink(wallet: WalletPublic) {
    if (!confirm("¿Desvincular esta cuenta?")) return;
    const res = await api.wallets.unlink(wallet.id);
    if (!res.success) {
      toast.error(res.error || "No se pudo desvincular");
      return;
    }
    try {
      if (getPhantom()?.publicKey?.toString() === wallet.address) await disconnectPhantom();
      if (getSolflare()?.publicKey?.toString() === wallet.address) await disconnectSolflare();
    } catch {
      /* la extensión puede no estar inyectada */
    }
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Tesorería on-chain</h2>
          <p className="text-xs text-white/40">Phantom o Solflare en Devnet.</p>
        </div>
        <button type="button" onClick={openCreate} className="text-[13px] text-gold hover:text-gold-light">
          + Crear
        </button>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-white/35">Cargando…</p>
      ) : wallets.length === 0 ? (
        <div className="flex min-h-[28vh] flex-col items-center justify-center border border-dashed border-white/10 px-6 py-12">
          <p className="text-sm text-white">Sin cuentas</p>
          <p className="mt-1 max-w-sm text-center text-xs text-white/40">
            Crea una en Devnet: a mano o conectando Phantom / Solflare.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-5 text-[13px] text-gold hover:text-gold-light"
          >
            + Crear
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {wallets.map((wallet) => (
            <WalletTreasuryCard
              key={wallet.id}
              wallet={wallet}
              balance={balances[wallet.address]}
              onRefresh={() => void loadBalances(wallets)}
              onUnlink={() => void handleUnlink(wallet)}
              onPrimary={wallet.isPrimary ? undefined : () => void handlePrimary(wallet.id)}
            />
          ))}
        </div>
      )}

      <FloatingModal
        open={open}
        onClose={closeModal}
        title="Crear cuenta"
        subtitle="Devnet. A mano o con extensión."
      >
        {step === "choose" && (
          <div className="grid gap-3">
            <button
              type="button"
              onClick={() => setStep("manual")}
              className="border border-white/10 px-4 py-4 text-left hover:border-gold/40"
            >
              <div className="text-sm text-white">A mano</div>
              <div className="mt-1 text-[11px] text-white/40">Nombre y dirección Solana.</div>
            </button>
            <button
              type="button"
              onClick={() => setStep("connect")}
              className="border border-gold/30 bg-gold/[0.06] px-4 py-4 text-left hover:border-gold/50"
            >
              <div className="text-sm text-gold">Conectar</div>
              <div className="mt-1 text-[11px] text-gold/70">Phantom o Solflare y firma.</div>
            </button>
          </div>
        )}

        {step === "manual" && (
          <form onSubmit={handleManual} className="space-y-4">
            <button
              type="button"
              onClick={() => setStep("choose")}
              className="text-[12px] text-white/40 hover:text-gold"
            >
              ← Volver
            </button>
            <label className="block text-[12px] text-white/40">
              Nombre de la cuenta
              <input
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                required
                placeholder="Ej. Desk Devnet"
                className={inputClass}
              />
            </label>
            <label className="block text-[12px] text-white/40">
              Dirección de la wallet
              <input
                value={manualAddress}
                onChange={(e) => setManualAddress(e.target.value)}
                required
                spellCheck={false}
                placeholder="Pega la dirección Solana"
                className={`${inputClass} font-mono`}
              />
            </label>
            <div className="flex justify-end gap-4 pt-1">
              <button type="button" onClick={closeModal} className="text-[13px] text-white/40 hover:text-white">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingManual}
                className="text-[13px] text-gold hover:text-gold-light disabled:opacity-40"
              >
                {savingManual ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </form>
        )}

        {step === "connect" && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setStep("choose")}
              className="text-[12px] text-white/40 hover:text-gold"
            >
              ← Volver
            </button>
            <label className="block text-[12px] text-white/40">
              Nombre de la cuenta (opcional)
              <input
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Ej. Phantom desk"
                className={inputClass}
              />
            </label>
            <div className="grid gap-3">
              {WALLET_APPS.map((app) => {
                const ready = installed[app.id];
                const busy = connecting === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    disabled={connecting !== null}
                    onClick={() => void linkExtension(app.id)}
                    className="flex items-center justify-between border border-white/10 px-4 py-3 text-left hover:border-gold/40 disabled:opacity-40"
                  >
                    <div>
                      <div className="text-sm text-white">{app.label}</div>
                      <div className="text-[11px] text-white/40">
                        {ready ? "Extensión detectada" : "No está instalada"}
                      </div>
                    </div>
                    <span className="text-[12px] text-gold">
                      {busy ? "Abriendo…" : ready ? "Abrir" : "Instalar"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </FloatingModal>
    </div>
  );
}
