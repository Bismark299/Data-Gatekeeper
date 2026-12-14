import React, { useState, useEffect, useRef } from "react";
import { useParams, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { storeApi, type PublicStore, type StoreBundle } from "@/lib/storeApi";
import { BundleCard, BundleCardMini, NETWORK_LABELS, NETWORK_STYLES } from "@/components/BundleCard";
import { storePhase } from "@/lib/orderPhase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Wifi, Zap, Loader2, XCircle, CheckCircle2, Clock, ShoppingBag,
  Phone, Mail, Globe, ArrowRight, RotateCcw, Search, PackageSearch,
} from "lucide-react";

// Active tab colours — matches network-card-designs.txt sections 8-9
const NETWORK_TAB_ACTIVE: Record<string, React.CSSProperties> = {
  mtn:          { backgroundColor: "rgb(245,197,24)", color: "#000", fontWeight: 600 },
  telecel:      { backgroundColor: "rgb(229,57,53)",  color: "#fff", fontWeight: 600 },
  "at-ishare":  { backgroundColor: "rgb(0,51,160)",   color: "#fff", fontWeight: 600 },
  "at-bigtime": { backgroundColor: "rgb(0,51,160)",   color: "#fff", fontWeight: 600 },
};

// ─── Store Theme system ───────────────────────────────────────────────────────
const STORE_THEMES: Record<string, {
  bannerGradient: string; bannerText: string; accentLight: string; accentBorder: string;
  stepBg: string; stepText: string; dot: string;
}> = {
  yellow: {
    bannerGradient: "bg-gradient-to-br from-[#FFCC00] via-[#FFB800] to-[#E6A500]",
    bannerText: "text-gray-900",
    accentLight: "bg-yellow-50 dark:bg-yellow-900/10",
    accentBorder: "border-yellow-200 dark:border-yellow-800",
    stepBg: "bg-gray-900", stepText: "text-yellow-400", dot: "bg-yellow-400",
  },
  red: {
    bannerGradient: "bg-gradient-to-br from-[#F44336] via-[#C62828] to-[#7B0000]",
    bannerText: "text-white",
    accentLight: "bg-red-50 dark:bg-red-900/10",
    accentBorder: "border-red-200 dark:border-red-800",
    stepBg: "bg-red-600", stepText: "text-white", dot: "bg-red-400",
  },
  blue: {
    bannerGradient: "bg-gradient-to-br from-[#2196F3] via-[#1565C0] to-[#0D2E78]",
    bannerText: "text-white",
    accentLight: "bg-blue-50 dark:bg-blue-900/10",
    accentBorder: "border-blue-200 dark:border-blue-800",
    stepBg: "bg-blue-600", stepText: "text-white", dot: "bg-blue-400",
  },
  green: {
    bannerGradient: "bg-gradient-to-br from-[#4CAF50] via-[#2E7D32] to-[#1A3A1C]",
    bannerText: "text-white",
    accentLight: "bg-green-50 dark:bg-green-900/10",
    accentBorder: "border-green-200 dark:border-green-800",
    stepBg: "bg-green-600", stepText: "text-white", dot: "bg-green-400",
  },
  purple: {
    bannerGradient: "bg-gradient-to-br from-[#9C27B0] via-[#7B1FA2] to-[#4A0072]",
    bannerText: "text-white",
    accentLight: "bg-purple-50 dark:bg-purple-900/10",
    accentBorder: "border-purple-200 dark:border-purple-800",
    stepBg: "bg-purple-600", stepText: "text-white", dot: "bg-purple-400",
  },
  orange: {
    bannerGradient: "bg-gradient-to-br from-[#FF9800] via-[#F57C00] to-[#BF360C]",
    bannerText: "text-white",
    accentLight: "bg-orange-50 dark:bg-orange-900/10",
    accentBorder: "border-orange-200 dark:border-orange-800",
    stepBg: "bg-orange-500", stepText: "text-white", dot: "bg-orange-400",
  },
  teal: {
    bannerGradient: "bg-gradient-to-br from-[#26C6DA] via-[#0097A7] to-[#004D40]",
    bannerText: "text-white",
    accentLight: "bg-teal-50 dark:bg-teal-900/10",
    accentBorder: "border-teal-200 dark:border-teal-800",
    stepBg: "bg-teal-600", stepText: "text-white", dot: "bg-teal-400",
  },
};

// ─── Checkout Dialog ──────────────────────────────────────────────────────────
function CheckoutDialog({
  open, bundle, slug, onClose, onSuccess,
}: {
  open: boolean; bundle: StoreBundle | null; slug: string;
  onClose: () => void;
  onSuccess: (ref: string, orderId: number, phone: string) => void;
}) {
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const checkout = useMutation({
    mutationFn: () => storeApi.checkout(slug, {
      storeBundleId: bundle!.id,
      customerPhone: phone.trim(),
      customerEmail: email.trim(),
    }),
    onSuccess: (data) => {
      onSuccess(data.reference, data.storeOrderId, phone.trim());
      window.location.href = data.authorizationUrl;
    },
  });

  const errMsg = checkout.error ? (checkout.error as { message?: string }).message ?? "Checkout failed" : null;

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" /> Buy Bundle
          </DialogTitle>
          <DialogDescription>Secure payment via Paystack</DialogDescription>
        </DialogHeader>

        {bundle && (
          <div className="space-y-4 py-1">
            <BundleCardMini
              dataAmount={bundle.dataAmount}
              network={bundle.network}
              price={bundle.sellingPrice}
              validityDays={bundle.validityDays}
            />

            <div className="space-y-3">
              <div>
                <Label htmlFor="co-phone" className="text-sm font-semibold mb-1.5 block flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> Phone to Activate On
                </Label>
                <Input id="co-phone" type="tel" inputMode="numeric" placeholder="0244xxxxxx" maxLength={10} value={phone}
                  onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} disabled={checkout.isPending} />
              </div>
              <div>
                <Label htmlFor="co-email" className="text-sm font-semibold mb-1.5 block flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Email for Receipt <span className="text-muted-foreground font-normal text-xs">(optional)</span>
                </Label>
                <Input id="co-email" type="email" placeholder="you@example.com" value={email}
                  onChange={e => setEmail(e.target.value)} disabled={checkout.isPending} />
              </div>
            </div>

            {bundle && (() => {
              const fee = +(bundle.sellingPrice * 0.02).toFixed(2);
              const total = +(bundle.sellingPrice + fee).toFixed(2);
              return (
                <div className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm">
                  <div className="flex justify-between font-semibold text-foreground">
                    <span>Total</span><span>GH₵{total.toFixed(2)}</span>
                  </div>
                </div>
              );
            })()}

            {errMsg && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-red-50 border border-red-200 dark:bg-red-900/10 dark:border-red-800">
                <XCircle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
                <p className="text-sm text-red-700 dark:text-red-400">{errMsg}</p>
              </div>
            )}

            <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <div className="w-2 h-2 rounded-full bg-emerald-400" />
              Secured by Paystack
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={checkout.isPending}>Cancel</Button>
          <Button
            onClick={() => checkout.mutate()}
            disabled={!phone.trim() || phone.trim().length < 7 || checkout.isPending}
            className="gap-2"
          >
            {checkout.isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Redirecting…</>
              : <><Zap className="w-4 h-4" /> Pay GH₵{bundle ? (bundle.sellingPrice * 1.02).toFixed(2) : ""}</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Post-payment status card ─────────────────────────────────────────────────
function OrderStatusCard({
  slug, reference, phone, onBuyAnother,
}: { slug: string; reference: string; phone: string; onBuyAnother: () => void }) {
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState("");

  const cancelledRef = useRef(false);

  // Paystack (especially Mobile Money) often hasn't settled to "success" at the
  // moment it redirects the customer back, so a single verify would wrongly show
  // a failed payment. Poll a few times before surfacing an error.
  const verify = async (poll = false) => {
    setLoading(true); setError("");
    const MAX_ATTEMPTS = poll ? 10 : 1;
    const DELAY_MS = 4000;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (cancelledRef.current) return;
      try {
        const o = await storeApi.verifyPayment(slug, reference);
        if (cancelledRef.current) return;
        setOrder(o);
        setLoading(false);
        return;
      } catch (e) {
        if (cancelledRef.current) return;
        if (attempt === MAX_ATTEMPTS) {
          setError((e as Error).message ?? "Verification failed");
          setLoading(false);
        } else {
          await new Promise((r) => setTimeout(r, DELAY_MS));
        }
      }
    }
  };

  useEffect(() => {
    cancelledRef.current = false;
    verify(true);
    return () => { cancelledRef.current = true; };
  }, [reference]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <Loader2 className="w-10 h-10 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">Verifying your payment…</p>
    </div>
  );

  if (error) return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <XCircle className="w-12 h-12 text-red-500" />
      <p className="font-semibold text-foreground">Payment could not be verified</p>
      <p className="text-sm text-muted-foreground">{error}</p>
      <Button onClick={() => verify(true)} variant="outline" className="gap-2"><RotateCcw className="w-4 h-4" /> Retry</Button>
    </div>
  );

  const isSuccess = !!order && (order as any).delivered === "delivered";
  return (
    <div className="max-w-md mx-auto py-12 px-4 text-center space-y-5">
      <div className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center ${isSuccess ? "bg-emerald-100 dark:bg-emerald-900/20" : "bg-amber-100 dark:bg-amber-900/20"}`}>
        {isSuccess ? <CheckCircle2 className="w-10 h-10 text-emerald-600" /> : <Clock className="w-10 h-10 text-amber-600" />}
      </div>
      <div>
        <h2 className="text-2xl font-black text-foreground">{isSuccess ? "Bundle Activated!" : "Order Received"}</h2>
        <p className="text-muted-foreground mt-1">{isSuccess ? `Your ${order.bundleData} bundle is live on ${phone}.` : "Payment received. Activation in progress."}</p>
      </div>
      {order && (
        <div className="bg-muted rounded-2xl p-5 text-left space-y-2">
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Bundle</span><span className="font-semibold">{order.bundleData}</span></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Phone</span><span className="font-semibold font-mono">{order.customerPhone}</span></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Amount Paid</span><span className="font-semibold">GH₵{order.sellingPrice.toFixed(2)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Reference</span><span className="font-mono text-xs text-muted-foreground truncate max-w-[160px]">{order.paystackReference}</span></div>
        </div>
      )}
      <Button className="w-full gap-2" onClick={onBuyAnother}>
        <ShoppingBag className="w-4 h-4" /> Buy Another Bundle
      </Button>
    </div>
  );
}

// ─── Main Public Store ────────────────────────────────────────────────────────
export default function PublicStorePage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const urlParams = new URLSearchParams(window.location.search);
  const paystackRef = urlParams.get("ref");
  const [returnRef, setReturnRef] = useState(paystackRef);
  const [returnPhone, setReturnPhone] = useState(urlParams.get("phone") ?? "");

  const [activeNetwork, setActiveNetwork] = useState<string | null>(null);
  const [selected, setSelected] = useState<StoreBundle | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [trackPhone, setTrackPhone] = useState("");
  const [trackedOrders, setTrackedOrders] = useState<any[] | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState("");

  const handleTrack = async () => {
    if (!trackPhone.trim() || trackPhone.trim().length < 7) return;
    setTrackLoading(true); setTrackError(""); setTrackedOrders(null);
    try {
      const results = await storeApi.trackOrders(slug, trackPhone.trim());
      setTrackedOrders(results);
    } catch (e) {
      setTrackError((e as Error).message ?? "Could not find orders");
    } finally {
      setTrackLoading(false);
    }
  };

  const { data, isLoading, error } = useQuery<PublicStore>({
    queryKey: ["publicStore", slug],
    queryFn: () => storeApi.getPublicStore(slug),
    retry: false,
  });

  const { data: networkSettings } = useQuery<Record<string, boolean>>({
    queryKey: ["networkSettings"],
    queryFn: () => fetch("/api/settings/networks").then(r => r.json() as Promise<Record<string, boolean>>),
    staleTime: 60_000,
  });

  const networks = data
    ? [...new Set(data.bundles.map(b => b.network))]
        .filter(n => !networkSettings || networkSettings[n] !== false)
        .sort()
    : [];
  const displayNetwork = activeNetwork ?? networks[0] ?? null;
  const filtered = (data?.bundles ?? []).filter(b => !displayNetwork || b.network === displayNetwork);

  const parseDataMB = (str: string) => {
    const lower = str.toLowerCase().replace(/\s/g, "");
    if (lower.includes("unlimited")) return Infinity;
    const m = lower.match(/(\d+(?:\.\d+)?)(tb|gb|mb)/);
    if (!m) return 0;
    const n = parseFloat(m[1]);
    return m[2] === "tb" ? n * 1024 * 1024 : m[2] === "gb" ? n * 1024 : n;
  };
  const sorted = [...filtered].sort((a, b) => parseDataMB(a.dataAmount) - parseDataMB(b.dataAmount));

  const storeTheme = data ? (STORE_THEMES[data.store.colorTheme] ?? STORE_THEMES.blue) : STORE_THEMES.blue;

  const handleBuyAnother = () => {
    setReturnRef(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("ref");
    url.searchParams.delete("phone");
    window.history.replaceState({}, "", url.toString());
  };

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-4">
        <Loader2 className="w-12 h-12 animate-spin text-primary mx-auto" />
        <p className="text-muted-foreground">Loading store…</p>
      </div>
    </div>
  );

  if (error || !data) return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="text-center space-y-4 max-w-sm">
        <div className="w-20 h-20 rounded-3xl bg-muted flex items-center justify-center mx-auto">
          <Globe className="w-10 h-10 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">Store Not Found</h1>
        <p className="text-muted-foreground">This store link doesn't exist or has been removed.</p>
        <Link href="/"><Button variant="outline" className="gap-2"><ArrowRight className="w-4 h-4 rotate-180" /> Go Home</Button></Link>
      </div>
    </div>
  );

  if (returnRef) return (
    <div className="min-h-screen bg-background">
      <div className={`${storeTheme.bannerGradient} px-6 py-6 text-center`}>
        <h1 className={`text-xl font-black ${storeTheme.bannerText}`}>{data.store.name}</h1>
      </div>
      <OrderStatusCard slug={slug} reference={returnRef} phone={returnPhone} onBuyAnother={handleBuyAnother} />
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-background pb-12">
      {/* Storefront Hero Banner */}
      <div className={`${storeTheme.bannerGradient} relative overflow-hidden shadow-lg`}>
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-black/15 blur-2xl" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 flex flex-col sm:flex-row items-center sm:items-end gap-6">
          <div className="w-20 h-20 rounded-3xl bg-white/20 backdrop-blur-xs border border-white/25 flex items-center justify-center shrink-0 shadow-lg">
            <ShoppingBag className={`w-10 h-10 ${storeTheme.bannerText}`} />
          </div>
          <div className="text-center sm:text-left flex-1 min-w-0">
            <div className={`inline-flex items-center gap-1.5 rounded-full bg-black/15 backdrop-blur-xs border border-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] ${storeTheme.bannerText} mb-2.5`}>
              <span className={`w-2 h-2 rounded-full ${storeTheme.dot} animate-pulse`} />
              Verified DataBundle Storefront
            </div>
            <h1 className={`text-3xl sm:text-4xl font-black tracking-tight ${storeTheme.bannerText} leading-tight`}>
              {data.store.name}
            </h1>
            {data.store.description && (
              <p className={`${storeTheme.bannerText} opacity-85 text-sm sm:text-base mt-2 max-w-xl`}>{data.store.description}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-black/20 backdrop-blur-xs border border-white/20 flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className={`text-xs font-bold ${storeTheme.bannerText}`}>
                {data.bundles.length} bundle{data.bundles.length !== 1 ? "s" : ""} in stock
              </span>
            </div>
            {data.store.whatsappLink && (
              <a
                href={data.store.whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold shadow-md transition-colors"
                data-testid="link-store-whatsapp"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Chat on WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* How it works — clean step bar */}
        <div className="bg-card border border-border rounded-2xl px-5 py-4 shadow-xs grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { n: "1", t: "Pick a bundle", sub: "Choose your network & GB" },
            { n: "2", t: "Enter your number", sub: "10-digit Ghana line" },
            { n: "3", t: "Pay via Paystack", sub: "MoMo or Card checkout" },
            { n: "4", t: "Fast activation", sub: "Track live below anytime" },
          ].map((s) => (
            <div key={s.n} className="flex items-center gap-3">
              <span className={`w-8 h-8 rounded-xl ${storeTheme.stepBg} ${storeTheme.stepText} text-xs font-black flex items-center justify-center shrink-0 shadow-xs`}>{s.n}</span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-foreground truncate">{s.t}</div>
                <div className="text-[11px] text-muted-foreground truncate">{s.sub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Network selector pills */}
        {networks.length > 1 && (
          <div className="flex justify-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-1.5 bg-card border border-border rounded-2xl p-1.5 shadow-xs">
              <button
                onClick={() => setActiveNetwork(null)}
                className={`network-tab px-4 sm:px-5 py-2 rounded-xl font-bold transition-all text-sm cursor-pointer ${
                  activeNetwork === null
                    ? "bg-[#0f1f3d] text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                }`}
              >
                All ({data.bundles.length})
              </button>
              {networks.map(net => {
                const isActive = activeNetwork === net;
                return (
                  <button key={net} onClick={() => setActiveNetwork(net)}
                    className={`network-tab px-4 sm:px-5 py-2 rounded-xl font-bold transition-all text-sm cursor-pointer ${
                      isActive ? "shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                    }`}
                    style={isActive ? NETWORK_TAB_ACTIVE[net] : undefined}
                  >
                    {NETWORK_LABELS[net] ?? net}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bundles grid */}
        {sorted.length === 0 ? (
          <div className="text-center py-20">
            <Wifi className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground">No bundles available</h3>
            <p className="text-muted-foreground mt-1">Check back soon.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {sorted.map(bundle => (
              <BundleCard
                key={bundle.id}
                dataAmount={bundle.dataAmount}
                network={bundle.network}
                price={bundle.sellingPrice}
                validityDays={bundle.validityDays}
                ctaLabel={`Buy Now · GH₵${bundle.sellingPrice.toFixed(2)}`}
                showBuyHover
                onClick={() => { setSelected(bundle); setDialogOpen(true); }}
              />
            ))}
          </div>
        )}

        {/* Track My Order */}
        <div className="pt-4">
          <div className="bg-card border border-border rounded-3xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0f1f3d] to-[#172f5c] text-white flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/30 text-amber-300 flex items-center justify-center shrink-0">
                <PackageSearch className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-bold text-base">Track My Order</h3>
                <p className="text-xs text-slate-300">Enter the phone number you used to buy to check live delivery status</p>
              </div>
            </div>
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="e.g. 0244123456"
                    value={trackPhone}
                    onChange={e => { setTrackPhone(e.target.value.replace(/\D/g, "").slice(0, 10)); setTrackedOrders(null); setTrackError(""); }}
                    onKeyDown={e => e.key === "Enter" && handleTrack()}
                    className="pl-10 h-11 rounded-xl font-mono"
                  />
                </div>
                <Button onClick={handleTrack} disabled={trackLoading || trackPhone.trim().length < 7} className="h-11 px-5 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] text-white font-bold gap-2 shrink-0">
                  {trackLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4 text-amber-400" />}
                  {trackLoading ? "Searching…" : "Track"}
                </Button>
              </div>

              {trackError && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-red-50 border border-red-200 dark:bg-red-900/10 dark:border-red-800">
                  <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <p className="text-sm text-red-700 dark:text-red-400">{trackError}</p>
                </div>
              )}

              {trackedOrders !== null && (
                trackedOrders.length === 0 ? (
                  <div className="text-center py-8 space-y-2">
                    <PackageSearch className="w-10 h-10 text-muted-foreground mx-auto" />
                    <p className="text-sm font-semibold text-foreground">No orders found</p>
                    <p className="text-xs text-muted-foreground">No orders were placed with this phone number.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                    {trackedOrders.map((o: any) => {
                      const phase = storePhase(o);
                      const statusColor = phase === "completed" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400"
                        : phase === "processing" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400"
                        : phase === "paid" ? "bg-violet-100 text-violet-700 dark:bg-violet-900/20 dark:text-violet-400"
                        : phase === "pending" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400"
                        : phase === "refunded" ? "bg-rose-100 text-rose-700 dark:bg-rose-900/20 dark:text-rose-400"
                        : "bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400";
                      const StatusIcon = phase === "completed" ? CheckCircle2 : (phase === "cancelled" || phase === "refunded") ? XCircle : Clock;
                      const nStyle = NETWORK_STYLES[o.bundleNetwork];
                      return (
                        <div key={o.id} className="flex items-center gap-3 px-4 py-3.5 bg-background hover:bg-muted/30 transition-colors">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${nStyle?.gradient ?? "bg-gradient-to-br from-gray-600 to-gray-800"}`}>
                            <span className={`text-xs font-black ${nStyle?.text ?? "text-white"}`}>{o.bundleData}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-foreground">{o.bundleData} — {NETWORK_LABELS[o.bundleNetwork] ?? o.bundleNetwork}</div>
                            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                              <Phone className="w-3 h-3" />
                              <span className="font-mono">{o.customerPhone}</span>
                              <span className="text-muted-foreground/50">·</span>
                              <span>{new Date(o.createdAt).toLocaleString("en-GH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })}</span>
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <div className="text-sm font-bold text-foreground">GH₵{o.sellingPrice.toFixed(2)}</div>
                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${statusColor}`}>
                              <StatusIcon className="w-2.5 h-2.5" />
                              {phase}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-12 pt-8 border-t border-border text-center text-xs text-muted-foreground space-y-2">
          <div className="flex items-center justify-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Powered by DataBundle · Payments secured by Paystack</span>
          </div>
          <Link href="/" className="inline-flex items-center gap-1 hover:text-foreground transition-colors">
            <Globe className="w-3 h-3" /> Visit DataBundle Platform
          </Link>
        </div>
      </div>

      <CheckoutDialog
        open={dialogOpen} bundle={selected} slug={slug}
        onClose={() => setDialogOpen(false)}
        onSuccess={(ref, _id, phone) => { setReturnPhone(phone); setDialogOpen(false); }}
      />

      {data.store.whatsappLink && (
        <a
          href={data.store.whatsappLink}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Contact ${data.store.name} on WhatsApp`}
          title={`Contact ${data.store.name} on WhatsApp`}
          className="fixed bottom-5 right-5 z-40 w-13 h-13 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-lg shadow-[#25D366]/35 flex items-center justify-center transition-transform hover:scale-105"
        >
          <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
        </a>
      )}
    </div>
  );
}
