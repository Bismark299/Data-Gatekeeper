import { useState, useEffect, useCallback } from "react";
import {
  useGetWalletBalance,
  useInitializePaystackDeposit,
  useClaimMomoDeposit,
  useGetMomoInfo,
  getGetWalletBalanceQueryKey,
  getListDepositsQueryKey,
  getGetWalletLedgerQueryKey,
  verifyPaystackDeposit,
  type Deposit,
  type WalletLedgerEntry,
} from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Navbar } from "@/components/Navbar";
import { AnnouncementBar, WhatsAppFloat } from "@/components/AnnouncementBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Wallet, ArrowDownCircle, Copy, CheckCircle2, Clock, XCircle,
  RefreshCw, Loader2, ChevronLeft, ChevronRight, CreditCard, Smartphone,
  TrendingUp, TrendingDown, RotateCcw,
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";

const QUICK_AMOUNTS = [5, 10, 20, 50, 100, 200];
const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

interface DepositsPage { total: number; page: number; pageSize: number; data: Deposit[]; }
interface LedgerPage { total: number; page: number; pageSize: number; data: WalletLedgerEntry[]; }
interface WalletSummary {
  balance: number;
  deposited: number;
  depositCount: number;
  spent: number;
  spentCount: number;
  refunds: number;
  refundCount: number;
  expectedBalance: number;
}

async function fetchDepositsPage(page: number, pageSize: number): Promise<DepositsPage> {
  const qs = new URLSearchParams({ page: String(page), pageSize: String(pageSize) }).toString();
  const res = await fetch(`/api/wallet/deposits?${qs}`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch deposits");
  return res.json();
}
async function fetchLedgerPage(page: number, pageSize: number): Promise<LedgerPage> {
  const qs = new URLSearchParams({ page: String(page), pageSize: String(pageSize) }).toString();
  const res = await fetch(`/api/wallet/ledger?${qs}`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch ledger");
  return res.json();
}
async function fetchWalletSummary(): Promise<WalletSummary> {
  const res = await fetch("/api/wallet/summary", { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch wallet summary");
  return res.json();
}

export default function WalletPage() {
  return (
    <ProtectedRoute>
      <WalletContent />
    </ProtectedRoute>
  );
}

function WalletContent() {
  const [paystackAmount, setPaystackAmount] = useState("");
  const [claimTxId, setClaimTxId]           = useState("");
  const [pendingRef, setPendingRef]         = useState("");
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [autoVerifying, setAutoVerifying]   = useState(false);
  const [manualVerifying, setManualVerifying] = useState(false);

  const [historyTab, setHistoryTab] = useState<"activity" | "deposits">("activity");
  const [page, setPage]         = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: wallet, isLoading: balanceLoading } = useGetWalletBalance(
    { query: { refetchInterval: 12_000 } } as any,
  );
  const summaryQuery = useQuery<WalletSummary>({
    queryKey: ["wallet-summary"],
    queryFn: fetchWalletSummary,
    refetchInterval: 15_000,
  });
  const { data: momoInfo }  = useGetMomoInfo();
  const initPaystack        = useInitializePaystackDeposit();
  const claimMomo           = useClaimMomoDeposit();

  const depositsQuery = useQuery({
    queryKey: [...getListDepositsQueryKey(), page, pageSize],
    queryFn: () => fetchDepositsPage(page, pageSize),
    enabled: historyTab === "deposits",
    placeholderData: (prev) => prev,
    refetchInterval: 15_000,
  });
  const ledgerQuery = useQuery({
    queryKey: [...getGetWalletLedgerQueryKey(), page, pageSize],
    queryFn: () => fetchLedgerPage(page, pageSize),
    enabled: historyTab === "activity",
    placeholderData: (prev) => prev,
    refetchInterval: 15_000,
  });

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: getGetWalletBalanceQueryKey() });
    queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
    queryClient.invalidateQueries({ queryKey: getListDepositsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetWalletLedgerQueryKey() });
  }, [queryClient]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("paystack_ref");
    if (!ref) return;
    window.history.replaceState({}, "", window.location.pathname);
    setAutoVerifying(true);

    let cancelled = false;
    let attempt = 0;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const MAX_ATTEMPTS = 10;
    const DELAY_MS = 4000;

    const attemptVerify = () => {
      if (cancelled) return;
      verifyPaystackDeposit({ reference: ref })
        .then((w) => {
          if (cancelled) return;
          invalidate();
          toast({ title: "Payment confirmed!", description: `New balance: GH₵${Number(w.balance).toFixed(2)}` });
          setAutoVerifying(false);
        })
        .catch(() => {
          if (cancelled) return;
          attempt += 1;
          if (attempt < MAX_ATTEMPTS) {
            timeoutId = setTimeout(attemptVerify, DELAY_MS);
          } else {
            setAutoVerifying(false);
            setPendingRef(ref);
            setShowVerifyDialog(true);
          }
        });
    };
    attemptVerify();

    return () => { cancelled = true; if (timeoutId) clearTimeout(timeoutId); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePaystackPay = () => {
    const num = parseFloat(paystackAmount);
    if (!num || num < 1) {
      toast({ title: "Enter a valid amount (min GH₵1)", variant: "destructive" });
      return;
    }
    initPaystack.mutate({ data: { amount: num } }, {
      onSuccess: (data) => {
        setPendingRef(data.reference);
        const fee = data.feeGhs?.toFixed(2) ?? (num * 0.02).toFixed(2);
        const total = data.chargedGhs?.toFixed(2) ?? (num * 1.02).toFixed(2);
        toast({
          title: `Redirecting to Paystack…`,
          description: `You will be charged GH₵${total} (includes GH₵${fee} processing fee)`,
        });
        window.location.href = data.authorizationUrl;
      },
      onError: (e: unknown) => {
        toast({ title: (e as { message?: string })?.message ?? "Failed to initialise payment", variant: "destructive" });
      },
    });
  };

  const handleVerify = async () => {
    setManualVerifying(true);
    const MAX_ATTEMPTS = 6;
    const DELAY_MS = 4000;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const w = await verifyPaystackDeposit({ reference: pendingRef });
        toast({ title: "Payment confirmed!", description: `New balance: GH₵${Number(w.balance).toFixed(2)}` });
        invalidate();
        setShowVerifyDialog(false);
        setManualVerifying(false);
        return;
      } catch (e) {
        if (attempt === MAX_ATTEMPTS) {
          toast({ title: (e as { message?: string })?.message ?? "Not confirmed yet — please wait a moment and try again.", variant: "destructive" });
        } else {
          await new Promise((r) => setTimeout(r, DELAY_MS));
        }
      }
    }
    setManualVerifying(false);
  };

  const handleMomoClaim = () => {
    if (!claimTxId.trim()) { toast({ title: "Enter the transaction ID", variant: "destructive" }); return; }
    claimMomo.mutate({ data: { transactionId: claimTxId.trim() } }, {
      onSuccess: (res) => {
        toast({ title: "Claim submitted", description: res.message });
        invalidate();
        setClaimTxId("");
      },
      onError: (e: unknown) => toast({ title: (e as { message?: string })?.message ?? "Claim failed", variant: "destructive" }),
    });
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => toast({ title: `${label} copied!` }));
  };

  const pagedDeposits = historyTab === "deposits" ? (depositsQuery.data?.data ?? []) : [];
  const pagedLedger   = historyTab === "activity" ? (ledgerQuery.data?.data ?? []) : [];
  const totalRows  = (historyTab === "activity" ? ledgerQuery.data?.total : depositsQuery.data?.total) ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

  const summary = summaryQuery.data;
  const liveBalance = Number(wallet?.balance ?? summary?.balance ?? 0);

  const ledgerLabel = (source: string, type: string) => {
    switch (source) {
      case "paystack":        return "Deposit — Paystack";
      case "momo":            return "Deposit — Mobile Money";
      case "mobile_money":    return "Deposit — Mobile Money";
      case "order":           return type === "credit" ? "Order refund" : "Bundle purchase";
      case "cart":            return "Bundle purchase";
      case "bulk_order":      return "Bulk purchase";
      case "api_order":       return "Bundle purchase (API)";
      case "refund":          return "Order refund";
      case "order_cancelled": return type === "credit" ? "Order cancelled — refund" : "Order cancelled";
      case "admin":           return type === "credit" ? "Admin credit" : "Admin deduction";
      case "balance":         return "Balance adjustment";
      default:                return source.replace(/[_-]/g, " ").replace(/^./, c => c.toUpperCase());
    }
  };

  const statusIcon = (s: string) => {
    if (s === "completed") return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />;
    if (s === "rejected")  return <XCircle      className="w-3.5 h-3.5 text-red-500" />;
    return                        <Clock         className="w-3.5 h-3.5 text-amber-500" />;
  };
  const statusColor = (s: string) => {
    if (s === "completed") return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300";
    if (s === "rejected")  return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300";
    return "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300";
  };
  const methodLabel = (m: string) => m === "paystack" ? "Paystack" : m === "momo" ? "Mobile Money" : m.replace(/_/g, " ");

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-background pb-16">
      <Navbar />
      <AnnouncementBar />

      {autoVerifying && (
        <div className="bg-primary/10 border-b border-primary/20 px-4 py-3 flex items-center justify-center gap-2 text-sm text-primary font-medium">
          <Loader2 className="w-4 h-4 animate-spin" />
          Verifying your Paystack payment…
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">

        {/* Page title + refresh */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">Wallet &amp; Deposits</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Fund your account and track every cedi in and out</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={invalidate}
            className="gap-1.5 rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
        </div>

        {/* Deep Navy Wallet Balance Hero Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f2347] via-[#153463] to-[#0c1b36] p-7 sm:p-8 text-white shadow-xl">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/10 blur-2xl" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-300 mb-2">
                <Wallet className="w-4 h-4" />
                Wallet Balance
              </div>
              {balanceLoading ? (
                <div className="h-12 w-44 bg-white/15 animate-pulse rounded-xl" />
              ) : (
                <div className="text-4xl sm:text-5xl font-black tracking-tight">
                  GH₵{liveBalance.toFixed(2)}
                </div>
              )}
            </div>
            <div className="text-xs sm:text-sm text-slate-300 sm:text-right">
              <div className="font-bold text-white mb-0.5">Instant funding available</div>
              <div>Top up via Paystack or direct MoMo transfer below</div>
            </div>
          </div>
        </section>

        {/* Color-Coded Summary Cards (Deposited / Spent / Refunds) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Deposited</span>
              <span className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              GH₵{(summary?.deposited ?? 0).toFixed(2)}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {summary?.depositCount ?? 0} deposit{(summary?.depositCount ?? 0) !== 1 ? "s" : ""}
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Spent</span>
              <span className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <TrendingDown className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
              GH₵{(summary?.spent ?? 0).toFixed(2)}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {summary?.spentCount ?? 0} purchase{(summary?.spentCount ?? 0) !== 1 ? "s" : ""}
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Refunds</span>
              <span className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <RotateCcw className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-black text-purple-600 dark:text-purple-400">
              GH₵{(summary?.refunds ?? 0).toFixed(2)}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {summary?.refundCount ?? 0} refund{(summary?.refundCount ?? 0) !== 1 ? "s" : ""}
            </div>
          </div>
        </div>

        {/* Balance Breakdown */}
        {summary && (
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-2.5 text-sm">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
              Balance Breakdown
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Deposited</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">+ GH₵{summary.deposited.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Spent</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">- GH₵{summary.spent.toFixed(2)}</span>
            </div>
            {summary.refunds > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Refunds</span>
                <span className="font-bold text-purple-600 dark:text-purple-400">+ GH₵{summary.refunds.toFixed(2)}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2.5 border-t border-border font-extrabold text-foreground">
              <span>Actual Balance</span>
              <span>GH₵{liveBalance.toFixed(2)}</span>
            </div>
          </div>
        )}

        {/* ─── Deposit methods — inline, side by side ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

          {/* Paystack card */}
          <div className="bg-card border border-border rounded-3xl p-6 flex flex-col gap-5 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h2 className="font-extrabold text-foreground">Pay with Paystack</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Card · Bank transfer · Mobile money</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Amount (GH₵)</Label>
              <Input
                type="number"
                min="1"
                step="0.01"
                placeholder="Enter amount"
                value={paystackAmount}
                onChange={e => setPaystackAmount(e.target.value)}
                className="text-base font-bold rounded-xl"
                data-testid="input-paystack-amount"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_AMOUNTS.map(a => (
                  <button
                    key={a}
                    onClick={() => setPaystackAmount(String(a))}
                    className={`px-3 py-1.5 text-xs rounded-xl border font-bold transition-colors cursor-pointer ${
                      paystackAmount === String(a)
                        ? "bg-[#0f1f3d] text-white border-[#0f1f3d]"
                        : "border-border hover:border-primary hover:text-primary"
                    }`}
                    data-testid={`quick-amount-${a}`}
                  >
                    GH₵{a}
                  </button>
                ))}
              </div>
            </div>

            {paystackAmount && parseFloat(paystackAmount) >= 1 && (
              <div className="text-xs text-muted-foreground bg-muted/50 rounded-xl px-3.5 py-2.5">
                2% processing fee applies · You will be charged{" "}
                <span className="font-bold text-foreground">
                  GH₵{(parseFloat(paystackAmount) * 1.02).toFixed(2)}
                </span>
              </div>
            )}

            <Button
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              onClick={handlePaystackPay}
              disabled={initPaystack.isPending || !paystackAmount}
              data-testid="button-paystack-pay"
            >
              {initPaystack.isPending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Opening Paystack…</>
              ) : (
                `Pay GH₵${paystackAmount ? (parseFloat(paystackAmount) * 1.02).toFixed(2) : "0"} via Paystack`
              )}
            </Button>
          </div>

          {/* MoMo card */}
          <div className="bg-card border border-border rounded-3xl p-6 flex flex-col gap-5 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h2 className="font-extrabold text-foreground">Mobile Money (MoMo)</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Send directly — wallet credited automatically</p>
              </div>
            </div>

            <div className="rounded-2xl border border-border overflow-hidden divide-y divide-border">
              <div className="flex items-center justify-between px-4 py-3 bg-muted/40">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-0.5">Send MoMo to</div>
                  <div className="text-xl font-black tracking-wider text-foreground">
                    {momoInfo?.momoNumber ?? "—"}
                  </div>
                  {momoInfo?.momoName && (
                    <div className="text-xs text-muted-foreground mt-0.5">{momoInfo.momoName}</div>
                  )}
                </div>
                <Button size="sm" variant="ghost" onClick={() => copyToClipboard(momoInfo?.momoNumber ?? "", "Number")}>
                  <Copy className="w-3.5 h-3.5" />
                </Button>
              </div>
              <div className="flex items-center justify-between px-4 py-3 bg-primary/5">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-0.5">Your reference code</div>
                  <div className="text-xl font-black tracking-wider text-primary">
                    {momoInfo?.referenceCode ?? "—"}
                  </div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => copyToClipboard(momoInfo?.referenceCode ?? "", "Reference")}>
                  <Copy className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="rounded-2xl bg-muted/40 border border-border px-4 py-4 space-y-3">
              <div className="text-xs font-bold text-foreground uppercase tracking-wide">How to deposit via MoMo</div>
              <ol className="space-y-2 text-xs text-muted-foreground">
                <li className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#0f1f3d] text-amber-300 flex items-center justify-center text-[10px] font-bold shrink-0 mt-px">1</span>
                  <span>Open your MTN Mobile Money app or dial <strong className="text-foreground">*170#</strong>.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#0f1f3d] text-amber-300 flex items-center justify-center text-[10px] font-bold shrink-0 mt-px">2</span>
                  <span>Select <strong className="text-foreground">Transfer Money → To MoMo Number</strong>, then enter the number above.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#0f1f3d] text-amber-300 flex items-center justify-center text-[10px] font-bold shrink-0 mt-px">3</span>
                  <span>Enter the amount you wish to deposit.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#0f1f3d] text-amber-300 flex items-center justify-center text-[10px] font-bold shrink-0 mt-px">4</span>
                  <span>Enter your code as reference: <strong className="text-primary font-mono">{momoInfo?.referenceCode ?? "…"}</strong> for automatic crediting.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#0f1f3d] text-amber-300 flex items-center justify-center text-[10px] font-bold shrink-0 mt-px">5</span>
                  <span>Confirm and your wallet will be credited <strong className="text-foreground">within minutes</strong>.</span>
                </li>
              </ol>
            </div>

            <div className="rounded-2xl border border-dashed border-border px-4 py-4 space-y-3">
              <div>
                <div className="text-xs font-bold text-foreground">Didn't include your reference code?</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Enter the MoMo transaction ID from your SMS receipt to claim your deposit.</div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Transaction ID</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="e.g. MP250507123456"
                    value={claimTxId}
                    onChange={e => setClaimTxId(e.target.value)}
                    className="h-9 text-sm font-mono rounded-xl"
                    data-testid="input-claim-txid"
                  />
                  <Button size="sm" className="shrink-0 h-9 px-4 rounded-xl" onClick={handleMomoClaim} disabled={claimMomo.isPending || !claimTxId.trim()} data-testid="button-submit-claim">
                    {claimMomo.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Claim"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ─── Transaction History ─── */}
        <div className="bg-card border border-border rounded-3xl overflow-hidden shadow-xs">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border gap-3 flex-wrap">
            <div>
              <h2 className="font-extrabold text-foreground">Transaction History</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {totalRows} {historyTab === "activity" ? `transaction${totalRows !== 1 ? "s" : ""}` : `deposit${totalRows !== 1 ? "s" : ""}`} total
              </p>
            </div>
            <div className="flex items-center gap-1 bg-muted rounded-xl p-1" data-testid="history-tabs">
              {([["activity", "All Activity"], ["deposits", "Deposits"]] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => { setHistoryTab(key); setPage(1); }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    historyTab === key ? "bg-[#0f1f3d] text-white shadow-xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                  data-testid={`tab-${key}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {totalRows > 0 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>Show</span>
                <select
                  value={pageSize}
                  onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                  className="border border-border rounded-lg px-2 py-1 text-xs bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {PAGE_SIZE_OPTIONS.map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
                <span>per page</span>
              </div>
            )}
          </div>

          {totalRows === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-muted-foreground">
              <ArrowDownCircle className="w-10 h-10 mb-3 opacity-25" />
              <p className="text-sm font-semibold text-foreground mb-0.5">No transactions yet</p>
              <p className="text-xs">Fund your wallet above to get started.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                {historyTab === "activity" ? (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Date</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Description</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Reference</th>
                        <th className="text-right px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pagedLedger.map(e => (
                        <tr key={e.id} className="hover:bg-muted/25 transition-colors" data-testid={`ledger-${e.id}`}>
                          <td className="px-5 py-3.5 text-muted-foreground text-xs whitespace-nowrap">
                            {new Date(e.createdAt).toLocaleDateString("en-GH", { day: "numeric", month: "short", year: "numeric" })}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="font-semibold text-foreground">{ledgerLabel(e.source, e.type)}</span>
                            {e.note && <div className="text-[11px] text-muted-foreground mt-0.5 truncate max-w-[260px]">{e.note}</div>}
                          </td>
                          <td className="px-5 py-3.5 text-muted-foreground text-xs font-mono truncate max-w-[140px]">
                            {e.reference || "—"}
                          </td>
                          <td className={`px-5 py-3.5 text-right font-extrabold ${e.type === "credit" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                            {e.type === "credit" ? "+" : "−"}GH₵{Math.abs(Number(e.amount)).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Date</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Method</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Reference</th>
                        <th className="text-right px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Amount</th>
                        <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pagedDeposits.map(d => (
                        <tr key={d.id} className="hover:bg-muted/25 transition-colors" data-testid={`deposit-${d.id}`}>
                          <td className="px-5 py-3.5 text-muted-foreground text-xs whitespace-nowrap">
                            {new Date(d.createdAt).toLocaleDateString("en-GH", { day: "numeric", month: "short", year: "numeric" })}
                          </td>
                          <td className="px-5 py-3.5 font-semibold text-foreground capitalize">{methodLabel(d.method)}</td>
                          <td className="px-5 py-3.5 text-muted-foreground text-xs font-mono truncate max-w-[140px]">
                            {d.reference || "—"}
                          </td>
                          <td className="px-5 py-3.5 text-right font-extrabold text-emerald-600 dark:text-emerald-400">+GH₵{Number(d.amount).toFixed(2)}</td>
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full capitalize font-bold ${statusColor(d.status)}`}>
                              {statusIcon(d.status)}
                              {d.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="flex items-center justify-between px-5 py-3 border-t border-border text-xs text-muted-foreground">
                <span>
                  Showing {Math.min((page - 1) * pageSize + 1, totalRows)}–{Math.min(page * pageSize, totalRows)} of {totalRows}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                    .reduce<(number | "…")[]>((acc, p, idx, arr) => {
                      if (idx > 0 && (p as number) - (arr[idx - 1] as number) > 1) acc.push("…");
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((p, i) =>
                      p === "…" ? (
                        <span key={`ellipsis-${i}`} className="px-2">…</span>
                      ) : (
                        <button
                          key={p}
                          onClick={() => setPage(p as number)}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors ${
                            page === p
                              ? "bg-[#0f1f3d] text-white"
                              : "hover:bg-muted"
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}
                  <button
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

      </div>

      {/* Confirm payment dialog */}
      <Dialog open={showVerifyDialog} onOpenChange={setShowVerifyDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm Your Payment</DialogTitle>
            <DialogDescription>
              Your payment may still be processing. Click below to check and credit your wallet.
            </DialogDescription>
          </DialogHeader>
          <div className="bg-muted rounded-lg px-4 py-3 space-y-1">
            <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Reference</div>
            <div className="font-mono text-sm font-medium break-all">{pendingRef}</div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowVerifyDialog(false)}>Close</Button>
            <Button onClick={handleVerify} disabled={manualVerifying} data-testid="button-confirm-payment">
              {manualVerifying ? <><RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />Checking…</> : "Confirm Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <WhatsAppFloat />
    </div>
  );
}
