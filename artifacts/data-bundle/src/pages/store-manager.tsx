import { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { storeApi, type Store, type StoreBundle, type StoreStats, type StoreOrder, type StoreWithdrawal } from "@/lib/storeApi";
import { useListBundles, getGetWalletBalanceQueryKey, getListBundlesQueryKey } from "@workspace/api-client-react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { Navbar } from "@/components/Navbar";
import { AnnouncementBar, WhatsAppFloat } from "@/components/AnnouncementBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NETWORK_STYLES, NETWORK_LABELS as BUNDLE_NETWORK_LABELS } from "@/components/BundleCard";
import { storePhase } from "@/lib/orderPhase";
import {
  Store as StoreIcon, TrendingUp, ShoppingBag, Wallet, Copy, Check,
  Edit2, ExternalLink, Loader2, X, Package, Settings,
  BarChart3, ListOrdered, ArrowDownToLine, CheckCircle2, Clock, AlertCircle,
  Sparkles, Globe, PiggyBank, Zap, List, Share2, Search, ArrowRight,
} from "lucide-react";

const COLOR_THEMES = [
  { value: "yellow",  label: "MTN Gold",    bg: "bg-yellow-400",  ring: "ring-yellow-400",  preview: "#FACC15" },
  { value: "red",     label: "Telecel Red", bg: "bg-red-600",     ring: "ring-red-500",     preview: "#DC2626" },
  { value: "blue",    label: "Ocean Blue",  bg: "bg-blue-600",    ring: "ring-blue-500",    preview: "#2563EB" },
  { value: "green",   label: "Forest Green",bg: "bg-green-600",   ring: "ring-green-500",   preview: "#16A34A" },
  { value: "purple",  label: "Royal Purple",bg: "bg-purple-600",  ring: "ring-purple-500",  preview: "#9333EA" },
  { value: "orange",  label: "Sunset",      bg: "bg-orange-500",  ring: "ring-orange-400",  preview: "#F97316" },
  { value: "teal",    label: "Teal",        bg: "bg-teal-600",    ring: "ring-teal-500",    preview: "#0D9488" },
];

const THEME_MAP: Record<string, { bg: string; gradient: string; text: string; subText: string; pillBg: string; light: string }> = {
  yellow: {
    bg: "bg-yellow-400",
    gradient: "bg-gradient-to-br from-[#FBBF24] via-[#F59E0B] to-[#D97706]",
    text: "text-slate-950",
    subText: "text-slate-900/80",
    pillBg: "bg-slate-950/12 hover:bg-slate-950/20 text-slate-950",
    light: "bg-yellow-50 border-yellow-200",
  },
  red: {
    bg: "bg-red-600",
    gradient: "bg-gradient-to-br from-[#EF4444] via-[#DC2626] to-[#991B1B]",
    text: "text-white",
    subText: "text-red-100",
    pillBg: "bg-white/15 hover:bg-white/25 text-white",
    light: "bg-red-50 border-red-200",
  },
  blue: {
    bg: "bg-blue-600",
    gradient: "bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#0F2C7A]",
    text: "text-white",
    subText: "text-blue-100",
    pillBg: "bg-white/15 hover:bg-white/25 text-white",
    light: "bg-blue-50 border-blue-200",
  },
  green: {
    bg: "bg-green-600",
    gradient: "bg-gradient-to-br from-[#16A34A] via-[#15803D] to-[#14532D]",
    text: "text-white",
    subText: "text-emerald-100",
    pillBg: "bg-white/15 hover:bg-white/25 text-white",
    light: "bg-green-50 border-green-200",
  },
  purple: {
    bg: "bg-purple-600",
    gradient: "bg-gradient-to-br from-[#9333EA] via-[#7E22CE] to-[#4C1D95]",
    text: "text-white",
    subText: "text-purple-100",
    pillBg: "bg-white/15 hover:bg-white/25 text-white",
    light: "bg-purple-50 border-purple-200",
  },
  orange: {
    bg: "bg-orange-500",
    gradient: "bg-gradient-to-br from-[#FB923C] via-[#F97316] to-[#C2410C]",
    text: "text-white",
    subText: "text-orange-100",
    pillBg: "bg-white/15 hover:bg-white/25 text-white",
    light: "bg-orange-50 border-orange-200",
  },
  teal: {
    bg: "bg-teal-600",
    gradient: "bg-gradient-to-br from-[#14B8A6] via-[#0D9488] to-[#115E59]",
    text: "text-white",
    subText: "text-teal-100",
    pillBg: "bg-white/15 hover:bg-white/25 text-white",
    light: "bg-teal-50 border-teal-200",
  },
};

const NETWORK_LABELS: Record<string, string> = {
  mtn: "MTN", telecel: "Telecel", "at-ishare": "AT iShare", "at-bigtime": "AT Big-Time",
};
const NETWORK_COLORS: Record<string, string> = {
  mtn: "bg-yellow-100 text-yellow-800", telecel: "bg-red-100 text-red-800",
  "at-ishare": "bg-blue-100 text-blue-800", "at-bigtime": "bg-green-100 text-green-800",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800", paid: "bg-violet-100 text-violet-800",
  processing: "bg-blue-100 text-blue-800",
  completed: "bg-emerald-100 text-emerald-800", failed: "bg-red-100 text-red-800",
  cancelled: "bg-gray-100 text-gray-600", refunded: "bg-rose-100 text-rose-700",
};

function StatCard({ label, value, sub, icon: Icon, color, accent }: {
  label: string; value: string; sub?: string; icon: React.ElementType; color: string; accent?: string;
}) {
  return (
    <div className="relative overflow-hidden bg-card rounded-2xl border border-border p-5 flex items-start gap-3.5 shadow-xs hover:shadow-sm transition-shadow">
      {accent && <div className={`absolute inset-x-0 top-0 h-1 ${accent}`} />}
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground truncate">{label}</div>
        <div className="text-lg sm:text-2xl font-black text-foreground tracking-tight truncate mt-0.5">{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5 truncate">{sub}</div>}
      </div>
    </div>
  );
}

// ─── Create Store Form ────────────────────────────────────────────────────────
function CreateStoreForm({ onCreated }: { onCreated: (s: Store) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [whatsappLink, setWhatsappLink] = useState("");
  const [colorTheme, setColorTheme] = useState("blue");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  function toSlug(s: string) {
    return s.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 40);
  }

  useEffect(() => {
    if (!slugEdited) setSlug(toSlug(name));
  }, [name, slugEdited]);

  const create = useMutation({
    mutationFn: () => storeApi.createStore({ name, description, colorTheme, slug: slug || undefined, whatsappLink: whatsappLink.trim() || undefined }),
    onSuccess: (s) => { qc.invalidateQueries({ queryKey: ["myStore"] }); onCreated(s); },
  });

  const theme = THEME_MAP[colorTheme] ?? THEME_MAP.blue;
  const isValid = name.trim().length >= 2 && slug.length >= 2;

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        {/* Icon + header */}
        <div className="text-center mb-8">
          <div className={`w-20 h-20 rounded-3xl ${theme.bg} flex items-center justify-center mx-auto mb-4 shadow-lg`}>
            <StoreIcon className={`w-10 h-10 ${theme.text}`} />
          </div>
          <h1 className="text-3xl font-bold text-foreground">Launch Your Store</h1>
          <p className="text-muted-foreground mt-2">Create your own branded data bundle store and start earning profits from every sale.</p>
        </div>

        <div className="bg-card border border-border rounded-3xl p-7 shadow-sm space-y-5">
          <div>
            <Label htmlFor="store-name" className="text-sm font-semibold mb-1.5 block">Store Name *</Label>
            <Input id="store-name" placeholder="e.g. Kwame's Data Hub" value={name} onChange={e => setName(e.target.value)} className="h-11" />
          </div>

          <div>
            <Label htmlFor="store-slug" className="text-sm font-semibold mb-1.5 block">Store Link</Label>
            <div className="flex items-center gap-0 rounded-lg border border-border overflow-hidden focus-within:ring-2 focus-within:ring-primary/40">
              <span className="px-3 h-11 flex items-center text-sm text-muted-foreground bg-muted border-r border-border shrink-0">/s/</span>
              <input
                id="store-slug"
                className="flex-1 h-11 px-3 bg-background text-sm outline-none font-mono"
                value={slug}
                onChange={e => { setSlug(toSlug(e.target.value)); setSlugEdited(true); }}
                placeholder="your-store-name"
              />
            </div>
            <p className="text-xs text-muted-foreground mt-1">This is your unique shareable link — cannot be changed later.</p>
          </div>

          <div>
            <Label htmlFor="store-desc" className="text-sm font-semibold mb-1.5 block">Description <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea id="store-desc" placeholder="Tell customers what makes your store special…" value={description} onChange={e => setDescription(e.target.value)} rows={2} className="resize-none" />
          </div>

          <div>
            <Label htmlFor="store-whatsapp" className="text-sm font-semibold mb-1.5 block">WhatsApp Link or Number <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input
              id="store-whatsapp"
              placeholder="e.g. https://wa.me/233244123456 or 0244123456"
              value={whatsappLink}
              onChange={e => setWhatsappLink(e.target.value)}
              className="h-11"
            />
            <p className="text-xs text-muted-foreground mt-1">Shown on your public storefront so buyers can reach you on WhatsApp.</p>
          </div>

          <div>
            <Label className="text-sm font-semibold mb-2.5 block">Store Color</Label>
            <div className="flex flex-wrap gap-2">
              {COLOR_THEMES.map(t => (
                <button
                  key={t.value}
                  onClick={() => setColorTheme(t.value)}
                  title={t.label}
                  className={`w-9 h-9 rounded-xl ${t.bg} transition-all ring-offset-2 ring-offset-background ${colorTheme === t.value ? `ring-2 ${t.ring} scale-110` : "hover:scale-105"}`}
                />
              ))}
            </div>
          </div>

          {create.error && (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm dark:bg-red-900/10 dark:border-red-800 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {(create.error as Error).message}
            </div>
          )}

          <Button onClick={() => create.mutate()} disabled={!isValid || create.isPending} className="w-full h-12 text-base gap-2">
            {create.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
            {create.isPending ? "Creating…" : "Create My Store"}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
function StoreDashboard({ store: initialStore }: { store: Store }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [tab, setTab] = useState<"overview" | "bundles" | "orders" | "settings" | "withdrawals">("overview");
  const [copied, setCopied] = useState(false);

  const { data: storeData } = useQuery<Store | null>({ queryKey: ["myStore"], queryFn: storeApi.getMyStore, initialData: initialStore });
  const store: Store = (storeData ?? initialStore)!;
  const { data: stats } = useQuery<StoreStats>({ queryKey: ["myStoreStats"], queryFn: storeApi.getStats, refetchInterval: 30000, staleTime: 15_000 });
  const { data: storeBundles = [] } = useQuery<StoreBundle[]>({ queryKey: ["myStoreBundles"], queryFn: storeApi.getBundles, refetchInterval: 30000 });
  // Overview uses only the first page of orders (recent orders list).
  const { data: recentOrdersPage } = useQuery({
    queryKey: ["myStoreOrders", "overview"],
    queryFn: () => storeApi.getOrdersPage({ page: 1, pageSize: 5 }),
    refetchInterval: 30000,
    staleTime: 15_000,
  });
  const recentOrders = recentOrdersPage?.data ?? [];
  const recentOrdersTotal = recentOrdersPage?.total ?? 0;

  const storeUrl = `${window.location.origin}/s/${store.slug}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`Buy affordable data bundles from ${store.name}: ${storeUrl}`)}`;
  const theme = THEME_MAP[store.colorTheme] ?? THEME_MAP.blue;
  const liveProfit = stats?.profitBalance ?? store.profitBalance;

  const copyLink = async () => {
    await navigator.clipboard.writeText(storeUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const TABS = [
    { id: "overview" as const,    label: "Overview",  icon: BarChart3,   badge: null as string | null },
    { id: "bundles" as const,     label: "Bundles",   icon: Package,     badge: String(storeBundles.length) },
    { id: "orders" as const,      label: "Orders",    icon: ListOrdered, badge: String(recentOrdersTotal) },
    { id: "withdrawals" as const, label: "Earnings",  icon: PiggyBank,   badge: `₵${liveProfit.toFixed(0)}` },
    { id: "settings" as const,    label: "Settings",  icon: Settings,    badge: null as string | null },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Storefront Hero Banner */}
      <section className="rounded-3xl overflow-hidden shadow-lg border border-black/5 dark:border-white/10">
        <div className={`relative ${theme.gradient} px-6 py-7 sm:py-8 flex flex-col lg:flex-row items-start lg:items-center gap-5`}>
          <div className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-white/15 blur-3xl" />
          <div className="relative flex items-center gap-4 flex-1 min-w-0">
            <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-white/20 backdrop-blur-xs border border-white/25 flex items-center justify-center shrink-0 shadow-md">
              <StoreIcon className={`w-8 h-8 ${theme.text}`} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${theme.text} truncate`}>{store.name}</h1>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${theme.pillBg}`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Store Live
                </span>
              </div>
              {store.description ? (
                <p className={`${theme.subText} text-xs sm:text-sm mt-1 line-clamp-2`}>{store.description}</p>
              ) : (
                <p className={`${theme.subText} text-xs sm:text-sm mt-1`}>Your branded DataBundle storefront — earn profit on every customer order.</p>
              )}
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-2 shrink-0">
            <div className={`flex items-center gap-2 px-3 py-2 rounded-xl backdrop-blur-xs ${theme.pillBg}`}>
              <Globe className="w-3.5 h-3.5 opacity-80" />
              <span className="text-xs font-mono max-w-[140px] truncate">/s/{store.slug}</span>
            </div>
            <button onClick={copyLink} className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-colors text-xs font-bold cursor-pointer ${theme.pillBg}`}>
              {copied ? <><Check className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy Link</>}
            </button>
            <a href={whatsappShareUrl} target="_blank" rel="noopener noreferrer" className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-colors text-xs font-bold ${theme.pillBg}`}>
              <Share2 className="w-3.5 h-3.5" /> WhatsApp
            </a>
            <a href={storeUrl} target="_blank" rel="noopener noreferrer" className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-colors text-xs font-bold ${theme.pillBg}`}>
              <ExternalLink className="w-3.5 h-3.5" /> View Store
            </a>
          </div>
        </div>

        {/* Deep-Navy Command Strip */}
        <div className="bg-[#0f1f3d] text-white px-6 py-3.5 flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-emerald-400" />
            <span className="text-xs text-slate-300">Profit Balance:</span>
            <span className="text-sm font-black text-emerald-400">GH₵{liveProfit.toFixed(2)}</span>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300">
            <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
            <span>{stats?.totalSales ?? 0} total sale{(stats?.totalSales ?? 0) !== 1 ? "s" : ""}</span>
          </div>
          <div className="ml-auto flex items-center gap-3 text-xs">
            <span className="text-slate-300">{storeBundles.length} bundle{storeBundles.length !== 1 ? "s" : ""} priced</span>
            <button
              type="button"
              onClick={() => setTab("withdrawals")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-300 px-2.5 py-1 font-bold transition-colors cursor-pointer"
            >
              Withdraw <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </section>

      {/* Pill Tabs */}
      <div className="flex gap-1.5 bg-card border border-border rounded-2xl p-1.5 shadow-xs overflow-x-auto scrollbar-none">
        {TABS.map(t => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap transition-all shrink-0 justify-center cursor-pointer ${
                active
                  ? "bg-[#0f1f3d] text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {t.badge && (
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  active ? "bg-amber-400 text-slate-950" : "bg-muted text-muted-foreground"
                }`}>
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      {tab === "overview" && (
        <OverviewTab
          stats={stats}
          recentOrders={recentOrders}
          totalOrders={recentOrdersTotal}
          storeBundles={storeBundles}
          whatsappShareUrl={whatsappShareUrl}
          onNavigate={setTab}
        />
      )}
      {tab === "bundles" && <BundlesTab storeBundles={storeBundles} store={store} userRole={user?.role ?? "user"} />}
      {tab === "orders" && <OrdersTab />}
      {tab === "withdrawals" && <WithdrawalsTab stats={stats} store={store} />}
      {tab === "settings" && <SettingsTab store={store} />}
    </div>
  );
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab({
  stats,
  recentOrders,
  totalOrders,
  storeBundles,
  whatsappShareUrl,
  onNavigate,
}: {
  stats?: StoreStats;
  recentOrders: StoreOrder[];
  totalOrders: number;
  storeBundles: StoreBundle[];
  whatsappShareUrl: string;
  onNavigate: (tab: "overview" | "bundles" | "orders" | "settings" | "withdrawals") => void;
}) {
  const totalSales = stats?.totalSales ?? 0;
  const totalProfit = stats?.totalProfit ?? 0;
  const avgProfit = totalSales > 0 ? totalProfit / totalSales : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Sales"
          value={String(totalSales)}
          sub={`${storeBundles.length} bundles listed`}
          icon={ShoppingBag}
          color="bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
          accent="bg-blue-500"
        />
        <StatCard
          label="Total Revenue"
          value={`GH₵${(stats?.totalRevenue ?? 0).toFixed(2)}`}
          sub="Gross store sales"
          icon={TrendingUp}
          color="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400"
          accent="bg-emerald-500"
        />
        <StatCard
          label="Total Profit"
          value={`GH₵${totalProfit.toFixed(2)}`}
          sub={totalSales > 0 ? `Avg GH₵${avgProfit.toFixed(2)} / sale` : "Profit = Sell − Cost"}
          icon={Zap}
          color="bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400"
          accent="bg-purple-500"
        />
        <StatCard
          label="Withdrawable"
          value={`GH₵${(stats?.profitBalance ?? 0).toFixed(2)}`}
          sub="Ready for MoMo payout"
          icon={Wallet}
          color="bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
          accent="bg-amber-400"
        />
      </div>

      {/* Quick Storefront Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate("bundles")}
          className="group bg-card hover:bg-muted/40 border border-border rounded-2xl p-4 flex items-center gap-3 text-left transition-all shadow-xs cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-foreground">Set Bundle Prices</div>
            <div className="text-xs text-muted-foreground truncate">Adjust your profit margins per network</div>
          </div>
          <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate("withdrawals")}
          className="group bg-card hover:bg-muted/40 border border-border rounded-2xl p-4 flex items-center gap-3 text-left transition-all shadow-xs cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <ArrowDownToLine className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-foreground">Withdraw Earnings</div>
            <div className="text-xs text-muted-foreground truncate">Instant Paystack payout to MoMo</div>
          </div>
          <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        <a
          href={whatsappShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group bg-card hover:bg-muted/40 border border-border rounded-2xl p-4 flex items-center gap-3 text-left transition-all shadow-xs"
        >
          <span className="w-10 h-10 rounded-xl bg-green-100 dark:bg-green-950/60 text-green-700 dark:text-green-300 flex items-center justify-center shrink-0">
            <Share2 className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-foreground">Share on WhatsApp</div>
            <div className="text-xs text-muted-foreground truncate">Send your storefront link to buyers</div>
          </div>
          <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform shrink-0" />
        </a>
      </div>

      {recentOrders.length > 0 ? (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-foreground">Recent Store Orders</h3>
              <p className="text-xs text-muted-foreground">{totalOrders} order{totalOrders !== 1 ? "s" : ""} recorded</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("orders")}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-border">
            {recentOrders.map((o: any) => (
              <div key={o.id} className="px-5 py-3.5 flex items-center gap-3 hover:bg-muted/30 transition-colors">
                <div className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide shrink-0 ${NETWORK_COLORS[o.bundleNetwork] ?? "bg-gray-100 text-gray-800"}`}>{NETWORK_LABELS[o.bundleNetwork] ?? o.bundleNetwork}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-foreground truncate">{o.bundleData} — <span className="font-mono font-semibold">{o.customerPhone}</span></div>
                  <div className="text-xs text-muted-foreground truncate">{new Date(o.createdAt).toLocaleString("en-GH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-foreground">GH₵{o.sellingPrice.toFixed(2)}</div>
                  <div className="text-xs font-bold text-emerald-600">+GH₵{o.profit.toFixed(2)}</div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize shrink-0 ${STATUS_COLORS[storePhase(o)] ?? "bg-gray-100 text-gray-700"}`}>{storePhase(o)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl p-12 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3">
            <ShoppingBag className="w-7 h-7 text-muted-foreground" />
          </div>
          <h3 className="font-bold text-foreground mb-1">No sales yet</h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto">Set your bundle prices and share your store link on WhatsApp to start earning profits.</p>
        </div>
      )}
    </div>
  );
}

// ─── Bulk Order Modal ─────────────────────────────────────────────────────────
function BulkOrderModal({
  network,
  onClose,
  gbOptions,
  gbPriceMap,
}: {
  network: string;
  onClose: () => void;
  gbOptions: number[];
  gbPriceMap: Record<number, number>;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ processed: number; skipped: { phone: string; gb: number; reason: string }[]; totalCost: number } | null>(null);
  const [error, setError] = useState("");

  // Parse textarea lines into items
  type ParsedLine = { phone: string; gb: number; valid: boolean; reason?: string };
  const lines: ParsedLine[] = text
    .split("\n")
    .map(l => l.trim())
    .filter(l => l.length > 0)
    .map(l => {
      const parts = l.split(/\s+/);
      if (parts.length < 2) return { phone: l, gb: 0, valid: false, reason: "Missing GB size" };
      const phone = parts[0];
      const gb = parseInt(parts[1], 10);
      if (!/^\d{7,15}$/.test(phone)) return { phone, gb, valid: false, reason: "Invalid phone number" };
      if (isNaN(gb) || gb <= 0) return { phone, gb, valid: false, reason: "Invalid GB size" };
      if (!gbOptions.includes(gb)) return { phone, gb, valid: false, reason: `No ${gb}GB bundle in your store` };
      return { phone, gb, valid: true };
    });

  const validLines = lines.filter(l => l.valid);
  const invalidLines = lines.filter(l => !l.valid);

  const previewTotal = validLines.reduce((sum, line) => sum + (gbPriceMap[line.gb] ?? 0), 0);

  const bulk = useMutation({
    mutationFn: () => storeApi.bulkOrder({
      network,
      items: validLines.map(l => ({ phone: l.phone, gb: l.gb })),
    }),
    onSuccess: (data) => {
      // Instantly subtract cost — no waiting for a network refetch
      const prev = qc.getQueryData<{ balance: number }>(getGetWalletBalanceQueryKey());
      if (prev != null) {
        qc.setQueryData(getGetWalletBalanceQueryKey(), { ...prev, balance: prev.balance - data.totalCost });
      }
      qc.invalidateQueries({ queryKey: getGetWalletBalanceQueryKey() });
      qc.invalidateQueries({ queryKey: ["myStoreOrders"] });
      qc.invalidateQueries({ queryKey: ["myStoreStats"] });
      setResult({ processed: data.processed, skipped: data.skipped, totalCost: data.totalCost });
      setError("");
    },
    onError: (e) => setError((e as Error).message),
  });

  const networkLabel = NETWORK_LABELS[network] ?? network.toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-background border border-border rounded-2xl shadow-xl w-full max-w-lg flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div>
            <h2 className="font-bold text-foreground text-base">Bulk Order — {networkLabel}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">One entry per line: <span className="font-mono">phone number  GB</span></p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {!result ? (
            <>
              <div className="bg-muted/50 rounded-xl px-3 py-2 text-xs text-muted-foreground font-mono space-y-0.5">
                <div>0244123456 1</div>
                <div>0277987654 2</div>
                <div>0555546229 5</div>
              </div>

              <Textarea
                placeholder={"0244123456 1\n0277987654 2\n0555546229 5"}
                value={text}
                onChange={e => { setText(e.target.value); setError(""); }}
                rows={8}
                className="font-mono text-sm resize-none"
              />

              {/* Live preview */}
              {lines.length > 0 && (
                <div className="rounded-xl border border-border divide-y divide-border overflow-hidden text-xs">
                  {lines.map((l, i) => (
                    <div key={i} className={`flex items-center gap-2 px-3 py-2 ${l.valid ? "bg-emerald-50/50 dark:bg-emerald-900/10" : "bg-red-50/50 dark:bg-red-900/10"}`}>
                      {l.valid
                        ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        : <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                      <span className="font-mono flex-1">{l.phone}</span>
                      <span className="font-mono text-muted-foreground">{l.gb > 0 ? `${l.gb}GB` : "—"}</span>
                      {!l.valid && <span className="text-red-500 ml-1">{l.reason}</span>}
                    </div>
                  ))}
                </div>
              )}

              {/* Summary bar */}
              {validLines.length > 0 && (
                <div className="flex items-center justify-between bg-muted rounded-xl px-4 py-2.5 text-sm">
                  <span className="text-muted-foreground">
                    <span className="font-bold text-foreground">{validLines.length}</span> valid
                    {invalidLines.length > 0 && <> · <span className="text-red-500 font-bold">{invalidLines.length}</span> skipped</>}
                  </span>
                  <span className="font-bold text-foreground">GH₵{previewTotal.toFixed(2)}</span>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm dark:bg-red-900/10 dark:border-red-800 dark:text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}
            </>
          ) : (
            /* Result screen */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-900/10 p-4 text-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="font-bold text-emerald-700 dark:text-emerald-400 text-lg">{result.processed} order{result.processed !== 1 ? "s" : ""} submitted</p>
                <p className="text-xs text-emerald-600 mt-1">GH₵{result.totalCost.toFixed(2)} deducted from your profit balance</p>
              </div>
              {result.skipped.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/10 p-4">
                  <p className="text-xs font-bold text-amber-700 dark:text-amber-400 mb-2">{result.skipped.length} line{result.skipped.length !== 1 ? "s" : ""} skipped:</p>
                  <div className="space-y-1">
                    {result.skipped.map((s, i) => (
                      <div key={i} className="text-xs font-mono text-amber-700 dark:text-amber-400">{s.phone} {s.gb}GB — {s.reason}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-border shrink-0 flex gap-2">
          {!result ? (
            <>
              <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
              <Button
                onClick={() => bulk.mutate()}
                disabled={validLines.length === 0 || bulk.isPending}
                className="flex-1 gap-2"
              >
                {bulk.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <List className="w-4 h-4" />}
                {bulk.isPending ? "Submitting…" : `Submit ${validLines.length} Order${validLines.length !== 1 ? "s" : ""} — GH₵${previewTotal.toFixed(2)}`}
              </Button>
            </>
          ) : (
            <Button onClick={onClose} className="flex-1">Done</Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Bundles Tab ──────────────────────────────────────────────────────────────
type Network = "mtn" | "telecel" | "at-ishare" | "at-bigtime";
const ALL_NETWORKS: Network[] = ["mtn", "telecel", "at-ishare", "at-bigtime"];

const parseMB = (s: string) => {
  if (/unlimited/i.test(s)) return Infinity;
  const m = s.match(/^([\d.]+)\s*(GB|MB|TB)?$/i);
  if (!m) return Infinity;
  const v = parseFloat(m[1]);
  const u = (m[2] ?? "GB").toUpperCase();
  return u === "MB" ? v : u === "TB" ? v * 1024 * 1024 : v * 1024;
};

function BundlesTab({ storeBundles, store: _store, userRole: _userRole }: { storeBundles: StoreBundle[]; store: Store; userRole: string }) {
  const qc = useQueryClient();
  const [editingBundleId, setEditingBundleId] = useState<number | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [bulkNetwork, setBulkNetwork] = useState<string | null>(null);
  const [networkFilter, setNetworkFilter] = useState<"all" | Network>("all");
  const [search, setSearch] = useState("");

  // Load ALL system bundles always — no network filter
  const { data: allBundles = [], isLoading } = useListBundles({}, { query: { queryKey: getListBundlesQueryKey({}), staleTime: 60_000 } });

  // bundleId → storeBundle for O(1) lookup
  const storeBundleMap = new Map(storeBundles.map(sb => [sb.bundleId, sb]));

  const addBundle = useMutation({
    mutationFn: ({ bundleId, sellingPrice }: { bundleId: number; sellingPrice: number }) =>
      storeApi.addBundle({ bundleId, sellingPrice }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["myStoreBundles"] }); setEditingBundleId(null); },
  });

  const updateBundle = useMutation({
    mutationFn: ({ id, price }: { id: number; price: number }) =>
      storeApi.updateBundle(id, { sellingPrice: price }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["myStoreBundles"] }); setEditingBundleId(null); },
  });

  function openEdit(b: any) {
    const sb = storeBundleMap.get(b.id);
    setEditingBundleId(b.id);
    setEditPrice(sb ? sb.sellingPrice.toFixed(2) : b.price.toFixed(2));
  }

  function handleSave(b: any) {
    const price = parseFloat(editPrice);
    if (isNaN(price) || price < b.price) return;
    const sb = storeBundleMap.get(b.id);
    if (sb) {
      updateBundle.mutate({ id: sb.id, price });
    } else {
      addBundle.mutate({ bundleId: b.id, sellingPrice: price });
    }
  }

  const isSaving = addBundle.isPending || updateBundle.isPending;

  // GB sizes available in store for each network (for bulk order validation)
  const networkGbOptions = (network: string): number[] => {
    const options: number[] = [];
    for (const b of allBundles as any[]) {
      if (b.network !== network) continue;
      if (!storeBundleMap.has(b.id)) continue;
      const m = (b.dataAmount as string).match(/^(\d+)\s*GB$/i);
      if (m) options.push(parseInt(m[1], 10));
    }
    return [...new Set(options)].sort((a, b) => a - b);
  };

  const networkGbPriceMap = (network: string): Record<number, number> => {
    const map: Record<number, number> = {};
    for (const b of allBundles as any[]) {
      if (b.network !== network) continue;
      if (!storeBundleMap.has(b.id)) continue;
      const m = (b.dataAmount as string).match(/^(\d+)\s*GB$/i);
      if (m) map[parseInt(m[1], 10)] = Number(b.price);
    }
    return map;
  };

  return (
    <div className="space-y-6">
      {bulkNetwork && (
        <BulkOrderModal
          network={bulkNetwork}
          gbOptions={networkGbOptions(bulkNetwork)}
          gbPriceMap={networkGbPriceMap(bulkNetwork)}
          onClose={() => setBulkNetwork(null)}
        />
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-black text-foreground text-lg">Your Packages</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Set your selling price for each bundle. Click <Edit2 className="inline w-3 h-3" /> to update. Profit = Sell Price − Cost.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search bundle or GB…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 h-9 rounded-xl text-sm"
          />
        </div>
      </div>

      {/* Network filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setNetworkFilter("all")}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            networkFilter === "all"
              ? "bg-[#0f1f3d] text-white shadow-xs"
              : "bg-card border border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          All Networks ({storeBundles.length})
        </button>
        {ALL_NETWORKS.map(net => {
          const count = (allBundles as any[]).filter(b => b.network === net).length;
          if (count === 0) return null;
          const pricedCount = (allBundles as any[]).filter(b => b.network === net && storeBundleMap.has(b.id)).length;
          const active = networkFilter === net;
          return (
            <button
              key={net}
              type="button"
              onClick={() => setNetworkFilter(net)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? "bg-[#0f1f3d] text-white shadow-xs"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {BUNDLE_NETWORK_LABELS[net] ?? net.toUpperCase()} ({pricedCount}/{count})
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-6">
          {ALL_NETWORKS.filter(n => networkFilter === "all" || networkFilter === n).map(network => {
            const q = search.trim().toLowerCase();
            const networkBundles = (allBundles as any[])
              .filter(b => b.network === network && (!q || String(b.name).toLowerCase().includes(q) || String(b.dataAmount).toLowerCase().includes(q)))
              .sort((a, b) => parseMB(a.dataAmount) - parseMB(b.dataAmount));
            if (networkBundles.length === 0) return null;
            const ns = NETWORK_STYLES[network];
            const hasBulkOptions = networkGbOptions(network).length > 0;
            return (
              <div key={network} className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
                {/* Network header */}
                <div className={`px-4 py-3 flex items-center gap-2.5 ${ns?.gradient ?? "bg-gradient-to-r from-gray-600 to-gray-800"}`}>
                  <span className="text-sm font-black text-white tracking-wide">
                    {BUNDLE_NETWORK_LABELS[network] ?? network.toUpperCase()}
                  </span>
                  <span className="text-xs font-semibold text-white/80 bg-black/15 px-2.5 py-0.5 rounded-full">
                    {networkBundles.filter((b: any) => storeBundleMap.has(b.id)).length}/{networkBundles.length} priced
                  </span>
                  {hasBulkOptions && (
                    <button
                      type="button"
                      onClick={() => setBulkNetwork(network)}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-white/20 hover:bg-white/30 px-2.5 py-1 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      <List className="w-3.5 h-3.5" /> Bulk Order
                    </button>
                  )}
                </div>
                {/* Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Bundle</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Data</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Cost</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Sell Price</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Profit</th>
                        <th className="px-4 py-2.5"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {networkBundles.map((b: any) => {
                        const sb = storeBundleMap.get(b.id);
                        const cost: number = b.price; // already role-resolved by server
                        const sellPrice: number | null = sb?.sellingPrice ?? null;
                        const profit: number | null = sellPrice != null ? sellPrice - cost : null;
                        const isEditing = editingBundleId === b.id;
                        const editVal = parseFloat(editPrice);
                        const editProfit = !isNaN(editVal) ? editVal - cost : null;
                        const editValid = !isNaN(editVal) && editVal >= cost;
                        return (
                          <tr key={b.id} className="hover:bg-muted/30 transition-colors">
                            <td className="px-4 py-3 font-medium text-foreground">{b.name}</td>
                            <td className="px-4 py-3 text-muted-foreground font-mono">{b.dataAmount}</td>
                            <td className="px-4 py-3 font-mono text-orange-600">₵{cost.toFixed(2)}</td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                <Input
                                  type="number"
                                  step="0.01"
                                  min={cost}
                                  value={editPrice}
                                  onChange={e => setEditPrice(e.target.value)}
                                  className="h-7 w-28 text-xs font-mono"
                                  autoFocus
                                />
                              ) : (
                                <span className={`font-mono font-semibold ${sellPrice != null ? "text-foreground" : "text-muted-foreground"}`}>
                                  {sellPrice != null ? `₵${sellPrice.toFixed(2)}` : "—"}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                editProfit != null && editProfit >= 0
                                  ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">₵{editProfit.toFixed(2)}</span>
                                  : <span className="text-muted-foreground text-xs">—</span>
                              ) : profit != null
                                ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">₵{profit.toFixed(2)}</span>
                                : <span className="text-muted-foreground text-xs">—</span>
                              }
                            </td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                <div className="flex items-center gap-1.5">
                                  <Button size="sm" className="h-7 text-xs px-3"
                                    onClick={() => handleSave(b)}
                                    disabled={!editValid || isSaving}>
                                    {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : "Save"}
                                  </Button>
                                  <Button size="sm" variant="outline" className="h-7 text-xs px-2"
                                    onClick={() => setEditingBundleId(null)}>✕</Button>
                                </div>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 w-7 p-0 rounded-lg bg-emerald-500 border-emerald-500 hover:bg-emerald-600"
                                  onClick={() => openEdit(b)}
                                  title="Set selling price">
                                  <Edit2 className="w-3.5 h-3.5 text-white" />
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Orders Tab ───────────────────────────────────────────────────────────────
const ORDERS_PAGE_SIZE = 50;

function OrdersTab() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [phoneFilter, setPhoneFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState(todayStr);
  const [dateTo, setDateTo] = useState(todayStr);

  // Debounce phone search (server-side) — 300ms.
  const [debouncedPhone, setDebouncedPhone] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedPhone(phoneFilter.trim()), 300);
    return () => clearTimeout(t);
  }, [phoneFilter]);

  const queryParams = useMemo(
    () => ({ phone: debouncedPhone, status: statusFilter, dateFrom, dateTo }),
    [debouncedPhone, statusFilter, dateFrom, dateTo],
  );

  const {
    data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["myStoreOrders", "list", queryParams],
    queryFn: ({ pageParam }) => storeApi.getOrdersPage({ ...queryParams, page: pageParam, pageSize: ORDERS_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.pageSize < lastPage.total ? lastPage.page + 1 : undefined,
    placeholderData: (prev) => prev,
    refetchInterval: 30000,
    staleTime: 15_000,
  });

  const filtered = useMemo<StoreOrder[]>(() => (data?.pages ?? []).flatMap(p => p.data), [data]);
  const total = data?.pages[0]?.total ?? 0;

  const isToday = dateFrom === todayStr && dateTo === todayStr;
  const hasFilters = phoneFilter || statusFilter !== "all" || !isToday;

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-border flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h3 className="font-bold text-foreground">Store Sales</h3>
          <p className="text-xs text-muted-foreground">
            {isToday ? "Showing today's transactions" : `${dateFrom} → ${dateTo}`}
            {" · "}{total} order{total !== 1 ? "s" : ""}
          </p>
        </div>
        <Input type="tel" inputMode="numeric" maxLength={10} placeholder="Filter by phone…" value={phoneFilter}
          onChange={e => setPhoneFilter(e.target.value.replace(/\D/g, "").slice(0, 10))}
          className="h-8 w-full sm:w-40 text-sm font-mono" />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="h-8 rounded-lg border border-border bg-background px-2 text-xs">
          <option value="all">All status</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="processing">Processing</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
        <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
          className="h-8 w-full sm:w-auto rounded-lg border border-border bg-background px-2 text-xs" title="From date" />
        <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
          className="h-8 w-full sm:w-auto rounded-lg border border-border bg-background px-2 text-xs" title="To date" />
        <div className="flex gap-1.5">
          {!isToday && (
            <button onClick={() => { setDateFrom(todayStr); setDateTo(todayStr); }}
              className="text-xs px-2 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-medium">Today</button>
          )}
          {hasFilters && (
            <button onClick={() => { setPhoneFilter(""); setStatusFilter("all"); setDateFrom(todayStr); setDateTo(todayStr); }}
              className="text-xs text-muted-foreground hover:text-foreground underline">Clear</button>
          )}
        </div>
      </div>
      {isLoading ? (
        <div className="p-6 space-y-3">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-10 rounded-xl bg-muted animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center">
          <ListOrdered className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">{hasFilters ? "No orders match your filters" : "No orders yet"}</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  {["#", "Data", "Network", "Phone", "Revenue", "Profit", "Payment", "Status", "Date"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((o: StoreOrder) => (
                  <tr key={o.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">#{o.id}</td>
                    <td className="px-4 py-3 font-semibold text-foreground">{o.bundleData}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${NETWORK_COLORS[o.bundleNetwork] ?? "bg-gray-100 text-gray-700"}`}>{NETWORK_LABELS[o.bundleNetwork] ?? o.bundleNetwork}</span></td>
                    <td className="px-4 py-3 font-mono text-xs">{o.customerPhone}</td>
                    <td className="px-4 py-3 font-semibold">GH₵{o.sellingPrice.toFixed(2)}</td>
                    <td className="px-4 py-3 text-emerald-600 font-semibold">+GH₵{o.profit.toFixed(2)}</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Paid</span></td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_COLORS[storePhase(o)] ?? "bg-gray-100"}`}>{storePhase(o)}</span></td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{new Date(o.createdAt).toLocaleString("en-GH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs text-muted-foreground">
            <span>Showing {filtered.length} of {total}</span>
            {hasNextPage && (
              <Button size="sm" variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                {isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const MOMO_NETWORKS = [
  { value: "MTN", label: "MTN MoMo" },
  { value: "VDF", label: "Vodafone Cash" },
  { value: "ATL", label: "AirtelTigo Money" },
];

const WITHDRAWAL_FEE = 1;
const MIN_WITHDRAWAL = 10;

const WITHDRAWALS_PAGE_SIZE = 25;

// ─── Withdrawals Tab ──────────────────────────────────────────────────────────
function WithdrawalsTab({ stats, store }: { stats?: StoreStats; store: Store }) {
  const qc = useQueryClient();

  const {
    data: withdrawalsData, fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["myStoreWithdrawals", "list"],
    queryFn: ({ pageParam }) => storeApi.getWithdrawalsPage({ page: pageParam, pageSize: WITHDRAWALS_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.pageSize < lastPage.total ? lastPage.page + 1 : undefined,
    placeholderData: (prev) => prev,
    refetchInterval: 30000,
  });
  const withdrawals = useMemo<StoreWithdrawal[]>(
    () => (withdrawalsData?.pages ?? []).flatMap(p => p.data),
    [withdrawalsData],
  );

  const hasSavedMomo = !!(store.momoNumber && store.momoName && store.momoNetwork);
  const [editing, setEditing] = useState(!hasSavedMomo);

  const [amount, setAmount] = useState("");
  const [accountNumber, setAccountNumber] = useState(store.momoNumber ?? "");
  const [accountName, setAccountName] = useState(store.momoName ?? "");
  const [accountVerified, setAccountVerified] = useState(hasSavedMomo);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState("");
  const [method, setMethod] = useState("mobile_money");
  const [bankCode, setBankCode] = useState(store.momoNetwork ?? "MTN");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (editing) {
      setAccountName("");
      setAccountVerified(false);
      setVerifyError("");
    }
  }, [accountNumber, bankCode, editing]);

  const verifyMomoAccount = async () => {
    if (!/^\d{10}$/.test(accountNumber)) {
      setVerifyError("Enter a valid 10-digit number"); return;
    }
    setVerifying(true);
    setVerifyError("");
    try {
      const res = await fetch("/api/stores/resolve-momo", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber, bankCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Verification failed");
      setAccountName(data.accountName);
      setAccountVerified(true);
      await storeApi.saveMomoDetails({ momoNetwork: bankCode, momoNumber: accountNumber, momoName: data.accountName });
      qc.invalidateQueries({ queryKey: ["myStore"] });
      setEditing(false);
    } catch (e: unknown) {
      setVerifyError((e as Error).message);
      setAccountName("");
      setAccountVerified(false);
    } finally {
      setVerifying(false);
    }
  };

  const removeMomo = useMutation({
    mutationFn: storeApi.deleteMomoDetails,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["myStore"] });
      setAccountNumber(""); setAccountName(""); setBankCode("MTN");
      setAccountVerified(false); setEditing(true);
    },
  });

  const withdraw = useMutation({
    mutationFn: () => storeApi.withdraw({ amount: parseFloat(amount), method, bankCode, accountNumber, accountName, note }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["myStoreStats"] });
      qc.invalidateQueries({ queryKey: ["myStoreWithdrawals"] });
      qc.invalidateQueries({ queryKey: ["myStore"] });
      const amt = parseFloat(amount).toFixed(2);
      if (result.autoMessage === "sent") {
        setSuccessMsg(`GH₵${amt} sent successfully! It's on its way to your MoMo.`);
      } else if (result.autoMessage === "processing") {
        setSuccessMsg(`GH₵${amt} is being processed — you'll receive it shortly.`);
      } else {
        setSuccessMsg(`GH₵${amt} withdrawal request queued — awaiting admin approval.`);
      }
      setAmount(""); setNote(""); setError("");
    },
    onError: (e) => setError((e as Error).message),
  });

  const profitBalance = stats?.profitBalance ?? store.profitBalance;
  const parsedAmount = parseFloat(amount) || 0;
  const totalDeduction = parsedAmount + WITHDRAWAL_FEE;
  const canWithdraw = parsedAmount >= MIN_WITHDRAWAL && totalDeduction <= profitBalance &&
    !!accountNumber && !!bankCode && accountVerified && !withdraw.isPending;

  const networkLabel = MOMO_NETWORKS.find(n => n.value === bankCode)?.label ?? bankCode;
  const completedPayouts = withdrawals.filter(w => w.status === "completed").length;
  const pendingPayouts = withdrawals.filter(w => w.status === "pending" || w.status === "processing").length;
  const failedPayouts = withdrawals.filter(w => w.status === "failed" || w.status === "rejected" || w.status === "cancelled").length;

  return (
    <div className="space-y-6">
      {/* Available Profit Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f1f3d] via-[#132952] to-[#0b172e] text-white p-6 shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <PiggyBank className="w-4 h-4" />
              Available Store Profit
            </div>
            <div className="text-3xl sm:text-4xl font-black tracking-tight mt-1">
              GH₵{profitBalance.toFixed(2)}
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Lifetime earned: <span className="font-bold text-white">GH₵{(stats?.totalProfit ?? 0).toFixed(2)}</span> · Min withdrawal GH₵{MIN_WITHDRAWAL}.00 (GH₵{WITHDRAWAL_FEE} fee)
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-center">
              <div className="text-lg font-black text-emerald-300">{completedPayouts}</div>
              <div className="text-[11px] text-slate-300 font-medium">Completed</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-center">
              <div className="text-lg font-black text-amber-300">{pendingPayouts}</div>
              <div className="text-[11px] text-slate-300 font-medium">Pending</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-center">
              <div className="text-lg font-black text-rose-300">{failedPayouts}</div>
              <div className="text-[11px] text-slate-300 font-medium">Failed</div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Withdraw form */}
      <div className="bg-card border border-border rounded-2xl p-5 space-y-4 h-fit">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/20 flex items-center justify-center">
            <ArrowDownToLine className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <h3 className="font-bold text-foreground">Withdraw Profits</h3>
            <div className="text-xs text-muted-foreground">Available: <span className="font-bold text-emerald-600">GH₵{profitBalance.toFixed(2)}</span></div>
          </div>
        </div>

        {/* ── Saved MoMo account ── */}
        {!editing && accountVerified && accountName ? (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-900/10 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">Saved MoMo Account</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => setEditing(true)}
                  className="text-xs text-primary font-semibold hover:underline">Edit</button>
                <span className="text-muted-foreground text-xs">·</span>
                <button onClick={() => removeMomo.mutate()}
                  className="text-xs text-red-500 font-semibold hover:underline" disabled={removeMomo.isPending}>
                  {removeMomo.isPending ? "Removing…" : "Remove"}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div>
                <div className="font-bold text-foreground text-sm">{accountName}</div>
                <div className="text-xs text-muted-foreground">{accountNumber} · {networkLabel}</div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div>
              <Label className="text-sm font-semibold mb-1.5 block">Payment Method</Label>
              <select value={method} onChange={e => { setMethod(e.target.value); setBankCode(e.target.value === "mobile_money" ? "MTN" : ""); }}
                className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm">
                <option value="mobile_money">Mobile Money</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>

            {method === "mobile_money" && (
              <div>
                <Label className="text-sm font-semibold mb-1.5 block">Mobile Network</Label>
                <div className="flex gap-2">
                  {MOMO_NETWORKS.map(n => (
                    <button key={n.value} onClick={() => setBankCode(n.value)}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${bankCode === n.value ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
                      {n.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {method === "bank" && (
              <div>
                <Label className="text-sm font-semibold mb-1.5 block">Bank Code <span className="font-normal text-muted-foreground text-xs">(Paystack code)</span></Label>
                <Input placeholder="e.g. GCB, ADB…" value={bankCode} onChange={e => setBankCode(e.target.value)} className="h-10 font-mono" />
              </div>
            )}

            <div>
              <Label className="text-sm font-semibold mb-1.5 block">
                {method === "mobile_money" ? "MoMo Number" : "Account Number"}
              </Label>
              <div className="flex gap-2">
                <Input
                  placeholder={method === "mobile_money" ? "0244xxxxxx" : "Account number"}
                  value={accountNumber}
                  onChange={e => setAccountNumber(e.target.value)}
                  className="h-10 flex-1"
                  maxLength={method === "mobile_money" ? 10 : undefined}
                />
                {method === "mobile_money" && (
                  <Button type="button" variant="secondary"
                    className="h-10 px-4 shrink-0 text-xs font-semibold"
                    onClick={verifyMomoAccount}
                    disabled={verifying || accountNumber.length !== 10}>
                    {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Verify"}
                  </Button>
                )}
              </div>
              {verifyError && <p className="text-xs text-red-600 mt-1">{verifyError}</p>}
              {method === "mobile_money" && !accountVerified && accountNumber.length > 0 && (
                <p className="text-xs text-amber-600 flex items-center gap-1.5 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Tap Verify to confirm the account name.
                </p>
              )}
            </div>

            {editing && hasSavedMomo && (
              <button onClick={() => { setAccountNumber(store.momoNumber!); setBankCode(store.momoNetwork!); setAccountName(store.momoName!); setAccountVerified(true); setEditing(false); }}
                className="text-xs text-primary font-semibold hover:underline">
                ← Use saved account
              </button>
            )}
          </>
        )}

        {/* ── Amount ── */}
        <div>
          <Label className="text-sm font-semibold mb-1.5 block">Amount (GH₵)</Label>
          <Input type="number" min={MIN_WITHDRAWAL} step="0.01" placeholder="0.00"
            value={amount} onChange={e => setAmount(e.target.value)} className="h-10 font-mono" />
          <div className="mt-1.5 space-y-0.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Transaction fee</span><span className="font-medium">GH₵{WITHDRAWAL_FEE}.00</span>
            </div>
            {parsedAmount >= MIN_WITHDRAWAL && (
              <div className="flex justify-between text-xs font-semibold text-foreground border-t border-border pt-1 mt-1">
                <span>Total deducted from balance</span>
                <span>GH₵{totalDeduction.toFixed(2)}</span>
              </div>
            )}
            {parsedAmount > 0 && parsedAmount < MIN_WITHDRAWAL && (
              <p className="text-xs text-red-500">Minimum withdrawal is GH₵{MIN_WITHDRAWAL}.00</p>
            )}
          </div>
        </div>

        <div>
          <Label className="text-sm font-semibold mb-1.5 block">Note <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input placeholder="e.g. Weekly profits" value={note} onChange={e => setNote(e.target.value)} className="h-10" />
        </div>

        {successMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-900/10 px-4 py-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{successMsg}</p>
          </div>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <Button className="w-full gap-2" onClick={() => { setSuccessMsg(""); withdraw.mutate(); }} disabled={!canWithdraw}>
          {withdraw.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowDownToLine className="w-4 h-4" />}
          Withdraw via Paystack
        </Button>
        <p className="text-xs text-muted-foreground text-center">Funds sent to your MoMo or bank via Paystack. GH₵{WITHDRAWAL_FEE} fee applies per withdrawal.</p>
      </div>

      {/* History */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="font-bold text-foreground">Withdrawal History</h3>
        </div>
        {withdrawals.length === 0 ? (
          <div className="p-10 text-center"><PiggyBank className="w-10 h-10 text-muted-foreground mx-auto mb-2" /><p className="text-sm text-muted-foreground">No withdrawals yet</p></div>
        ) : (
          <div className="divide-y divide-border">
            {withdrawals.map((w: StoreWithdrawal) => (
              <div key={w.id} className="px-5 py-3.5 flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${w.status === "completed" ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/20" : w.status === "pending" ? "bg-amber-100 text-amber-600 dark:bg-amber-900/20" : "bg-red-100 text-red-600 dark:bg-red-900/20"}`}>
                  {w.status === "completed" ? <CheckCircle2 className="w-4 h-4" /> : w.status === "pending" ? <Clock className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-foreground truncate">{w.accountName || w.accountNumber}</div>
                  <div className="text-xs text-muted-foreground truncate">{w.accountName ? w.accountNumber + " · " : ""}{new Date(w.createdAt).toLocaleString()} · {w.method.replace("_", " ")}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-foreground">GH₵{w.amount.toFixed(2)}</div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_COLORS[w.status] ?? "bg-gray-100"}`}>{w.status}</span>
                </div>
              </div>
            ))}
            {hasNextPage && (
              <div className="px-5 py-3 text-center">
                <Button size="sm" variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? "Loading…" : "Load more"}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

// ─── Settings Tab ─────────────────────────────────────────────────────────────
function SettingsTab({ store }: { store: Store }) {
  const qc = useQueryClient();
  const [name, setName] = useState(store.name);
  const [description, setDescription] = useState(store.description);
  const [whatsappLink, setWhatsappLink] = useState(store.whatsappLink ?? "");
  const [colorTheme, setColorTheme] = useState(store.colorTheme);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const update = useMutation({
    mutationFn: () => storeApi.updateStore({ name, description, colorTheme, whatsappLink: whatsappLink.trim() }),
    onSuccess: (updated) => {
      setWhatsappLink(updated.whatsappLink ?? "");
      qc.invalidateQueries({ queryKey: ["myStore"] });
    },
  });

  const storeUrl = `${window.location.origin}/s/${store.slug}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`Buy affordable data bundles from ${name || store.name}: ${storeUrl}`)}`;
  const previewTheme = THEME_MAP[colorTheme] ?? THEME_MAP.blue;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(storeUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <div className="bg-card border border-border rounded-2xl p-6 space-y-5 shadow-xs">
        <div>
          <h3 className="font-bold text-foreground text-base">Store Settings</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Customize how your public storefront looks to customers.</p>
        </div>
        {/* Live theme preview strip */}
        <div className={`rounded-2xl ${previewTheme.gradient} px-4 py-3.5 flex items-center gap-3 shadow-xs`}>
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <StoreIcon className={`w-5 h-5 ${previewTheme.text}`} />
          </div>
          <div className="min-w-0">
            <div className={`font-black text-sm truncate ${previewTheme.text}`}>{name || "Your Store Name"}</div>
            <div className={`text-xs truncate ${previewTheme.subText}`}>{description || "Live storefront preview"}</div>
          </div>
        </div>
        <div>
          <Label className="text-sm font-semibold mb-1.5 block">Store Name</Label>
          <Input value={name} onChange={e => setName(e.target.value)} className="h-10" />
        </div>
        <div>
          <Label className="text-sm font-semibold mb-1.5 block">Description</Label>
          <Textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} className="resize-none" />
        </div>
        <div>
          <Label className="text-sm font-semibold mb-1.5 block">WhatsApp Link or Number <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input
            placeholder="https://wa.me/233244123456 or 0244123456"
            value={whatsappLink}
            onChange={e => setWhatsappLink(e.target.value)}
            className="h-10"
            data-testid="input-store-whatsapp"
          />
          <p className="text-xs text-muted-foreground mt-1">
            Paste a WhatsApp link (wa.me, group, or channel) or a 10-digit Ghana number. Leave blank to hide.
          </p>
        </div>
        <div>
          <Label className="text-sm font-semibold mb-2 block">Color Theme</Label>
          <div className="flex flex-wrap gap-2">
            {COLOR_THEMES.map(t => (
              <button key={t.value} onClick={() => setColorTheme(t.value)} title={t.label}
                className={`w-9 h-9 rounded-xl ${t.bg} ring-offset-2 ring-offset-background transition-all cursor-pointer ${colorTheme === t.value ? `ring-2 ${t.ring} scale-110` : "hover:scale-105"}`} />
            ))}
          </div>
        </div>
        {update.isSuccess && <p className="text-sm text-emerald-600 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Saved!</p>}
        {update.error && <p className="text-sm text-red-600">{(update.error as Error).message}</p>}
        <Button onClick={() => update.mutate()} disabled={update.isPending} className="gap-2 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] text-white font-bold">
          {update.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          Save Changes
        </Button>
      </div>

      <div className="bg-card border border-border rounded-2xl p-6 space-y-4 shadow-xs">
        <div>
          <h3 className="font-bold text-foreground text-base">Share Your Storefront</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Send this link to customers so they can buy bundles directly with Paystack.</p>
        </div>
        <div className="flex items-center gap-2 bg-muted/60 border border-border rounded-xl px-3.5 py-2.5">
          <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-mono flex-1 truncate">{storeUrl}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={handleCopy} className="gap-1.5 rounded-xl font-semibold">
            {copiedUrl ? <><Check className="w-3.5 h-3.5 text-emerald-600" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy Link</>}
          </Button>
          <a href={whatsappShareUrl} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="outline" className="gap-1.5 rounded-xl font-semibold">
              <Share2 className="w-3.5 h-3.5 text-emerald-600" /> Share on WhatsApp
            </Button>
          </a>
          <a href={storeUrl} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="outline" className="gap-1.5 rounded-xl font-semibold">
              <ExternalLink className="w-3.5 h-3.5" /> Open Store
            </Button>
          </a>
        </div>
      </div>
    </div>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────
export default function StoreManager() {
  const { data: store, isLoading } = useQuery<Store | null>({
    queryKey: ["myStore"],
    queryFn: storeApi.getMyStore,
  });
  const [created, setCreated] = useState<Store | null>(null);
  const activeStore = created ?? store;

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50/70 dark:bg-background pb-16">
        <Navbar />
        <AnnouncementBar />
        {isLoading ? (
          <div className="flex items-center justify-center min-h-[60vh]">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : activeStore ? (
          <StoreDashboard store={activeStore} />
        ) : (
          <CreateStoreForm onCreated={setCreated} />
        )}
        <WhatsAppFloat />
      </div>
    </ProtectedRoute>
  );
}
