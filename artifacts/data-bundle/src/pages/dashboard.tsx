import React from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  useListMyOrders,
  useGetMe,
  useGetWalletBalance,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Navbar } from "@/components/Navbar";
import { AnnouncementBar, WhatsAppFloat } from "@/components/AnnouncementBar";
import { Button } from "@/components/ui/button";
import {
  ShoppingCart, Wallet, CheckCircle2, Clock, TrendingUp,
  Phone, ArrowRight, Wifi, AlertCircle, Layers, Store,
  BadgeCheck, Zap, ShieldCheck, Headphones, Database, PlusCircle,
} from "lucide-react";
import { platformPhase } from "@/lib/orderPhase";

const STATUS_COLORS: Record<string, string> = {
  pending:    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  processing: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  completed:  "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  failed:     "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  refunded:   "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  pending:    <Clock className="w-3 h-3" />,
  processing: <Wifi className="w-3 h-3" />,
  completed:  <CheckCircle2 className="w-3 h-3" />,
  failed:     <AlertCircle className="w-3 h-3" />,
  refunded:   <AlertCircle className="w-3 h-3" />,
};

const NETWORK_COLORS: Record<string, string> = {
  mtn:          "bg-[#F5C518] text-gray-950",
  telecel:      "bg-[#E53935] text-white",
  "at-ishare":  "bg-[#0052CC] text-white",
  "at-bigtime": "bg-[#1B7A43] text-white",
};

const NETWORK_LAUNCHERS = [
  {
    key: "mtn",
    label: "MTN",
    sub: "Non-Expiry Bundles",
    badge: "MTN",
    tileBg: "bg-amber-50/90 hover:bg-amber-100/90 border-amber-200/80 dark:bg-amber-950/30 dark:border-amber-800/60 dark:hover:bg-amber-950/50",
    emblemBg: "bg-[#F5C518] text-gray-950 shadow-amber-400/30",
  },
  {
    key: "telecel",
    label: "Telecel",
    sub: "Fast Auto Delivery",
    badge: "T",
    tileBg: "bg-red-50/90 hover:bg-red-100/90 border-red-200/80 dark:bg-red-950/30 dark:border-red-800/60 dark:hover:bg-red-950/50",
    emblemBg: "bg-[#E53935] text-white shadow-red-500/30",
  },
  {
    key: "at-ishare",
    label: "AT iShare",
    sub: "Instant Top-Up",
    badge: "AT",
    tileBg: "bg-blue-50/90 hover:bg-blue-100/90 border-blue-200/80 dark:bg-blue-950/30 dark:border-blue-800/60 dark:hover:bg-blue-950/50",
    emblemBg: "bg-[#0052CC] text-white shadow-blue-500/30",
  },
  {
    key: "at-bigtime",
    label: "AT Big-Time",
    sub: "High-Volume Packs",
    badge: "BT",
    tileBg: "bg-emerald-50/90 hover:bg-emerald-100/90 border-emerald-200/80 dark:bg-emerald-950/30 dark:border-emerald-800/60 dark:hover:bg-emerald-950/50",
    emblemBg: "bg-[#1B7A43] text-white shadow-emerald-500/30",
  },
];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return { title: "Good morning", sub: "Your wallet, bundles, and live orders are ready." };
  if (hour < 17) return { title: "Good afternoon", sub: "Track active deliveries or launch a new bundle order." };
  return { title: "Good evening", sub: "Automated delivery runs 24/7 across all networks." };
}

function parseGbNumber(label?: string): number {
  if (!label) return 0;
  const m = label.match(/(\d+(?:\.\d+)?)\s*gb/i);
  return m ? parseFloat(m[1]) : 0;
}

export default function Dashboard() {
  return (
    <ProtectedRoute>
      <DashboardContent />
    </ProtectedRoute>
  );
}

function DashboardContent() {
  const { data: user } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const { data: orders, isLoading } = useListMyOrders({ refetchInterval: 10000, staleTime: 0 } as any);
  const { data: wallet } = useGetWalletBalance();
  const { data: networkSettings } = useQuery<Record<string, boolean>>({
    queryKey: ["networkSettings"],
    queryFn: () => fetch("/api/settings/networks").then(r => r.json() as Promise<Record<string, boolean>>),
    staleTime: 60_000,
  });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayOrders   = orders?.filter(o => new Date(o.createdAt) >= todayStart) ?? [];
  const completed     = todayOrders.filter(o => platformPhase(o as any) === "completed");
  const pending       = todayOrders.filter(o => { const p = platformPhase(o as any); return p === "pending" || p === "processing"; });
  const failed        = todayOrders.filter(o => { const p = platformPhase(o as any); return p === "failed" || p === "refunded"; });
  const totalSpent    = completed.reduce((s, o) => s + o.price, 0);
  const gbToday       = todayOrders
    .filter(o => platformPhase(o as any) !== "failed" && platformPhase(o as any) !== "refunded")
    .reduce((s, o) => s + parseGbNumber(o.bundleData), 0);
  const lastOrder     = orders?.[0];
  const recentOrders  = orders?.slice(0, 6) ?? [];

  const greeting = getGreeting();
  const isAdmin = user?.role === "admin";
  const enabledLaunchers = NETWORK_LAUNCHERS.filter(n => !networkSettings || networkSettings[n.key] !== false);
  const todayLabel = new Date().toLocaleDateString("en-GH", { weekday: "short", day: "numeric", month: "short" });

  const primaryStats = [
    {
      label: "Wallet Balance",
      value: `GH₵${Number(wallet?.balance ?? 0).toFixed(2)}`,
      sub: "Available to spend",
      icon: Wallet,
      href: "/wallet",
    },
    {
      label: "Orders Today",
      value: String(todayOrders.length),
      sub: `${completed.length} delivered · ${pending.length} active`,
      icon: ShoppingCart,
      href: "/orders",
    },
    {
      label: "GB Sold Today",
      value: `${gbToday % 1 === 0 ? gbToday : gbToday.toFixed(1)} GB`,
      sub: "Across all networks",
      icon: Database,
      href: "/orders",
    },
    {
      label: "Spent Today",
      value: `GH₵${totalSpent.toFixed(2)}`,
      sub: failed.length > 0 ? `${failed.length} failed/refunded` : "On delivered orders",
      icon: TrendingUp,
      href: "/orders",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-background pb-16">
      <Navbar />
      <AnnouncementBar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">

        {/* Original DataBundle Split Command Hero */}
        <section className="rounded-3xl bg-card border border-border shadow-sm overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Clean greeting & quick actions */}
            <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0f1f3d] text-amber-300 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {user?.role && user.role !== "user" ? `${user.role} Workspace` : "DataBundle Hub"}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">{todayLabel}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                  {greeting.title}, {user?.name?.split(" ")[0] ?? "there"}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {greeting.sub}
                </p>
              </div>

              {/* Quick Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                <Link href="/bundles">
                  <button className="inline-flex items-center gap-2 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] text-white px-4 py-2.5 text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer">
                    <ShoppingCart className="w-4 h-4 text-amber-400" />
                    Order Data
                  </button>
                </Link>
                <Link href="/bundles?bulk=1">
                  <button className="inline-flex items-center gap-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground px-4 py-2.5 text-xs sm:text-sm font-semibold border border-border transition-colors cursor-pointer">
                    <Layers className="w-4 h-4 text-primary" />
                    Bulk Order
                  </button>
                </Link>
                <Link href="/orders">
                  <button className="inline-flex items-center gap-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground px-4 py-2.5 text-xs sm:text-sm font-semibold border border-border transition-colors cursor-pointer">
                    <Clock className="w-4 h-4 text-primary" />
                    Orders
                  </button>
                </Link>
                {!isAdmin && (
                  <>
                    <Link href="/store-manager">
                      <button className="inline-flex items-center gap-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground px-4 py-2.5 text-xs sm:text-sm font-semibold border border-border transition-colors cursor-pointer">
                        <Store className="w-4 h-4 text-primary" />
                        My Store
                      </button>
                    </Link>
                    <Link href="/verify-numbers">
                      <button className="inline-flex items-center gap-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground px-4 py-2.5 text-xs sm:text-sm font-semibold border border-border transition-colors cursor-pointer">
                        <BadgeCheck className="w-4 h-4 text-primary" />
                        Verify Numbers
                      </button>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Right: Deep-Navy Wallet & Status Panel */}
            <div className="lg:col-span-4 relative overflow-hidden bg-gradient-to-br from-[#0f1f3d] via-[#132952] to-[#0a1428] text-white p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-amber-400/20 blur-2xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">Wallet Balance</div>
                  <div className="text-3xl font-black tracking-tight mt-1">
                    GH₵{Number(wallet?.balance ?? 0).toFixed(2)}
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5 truncate max-w-[200px]">{user?.email}</div>
                </div>
                <span className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5 text-amber-300" />
                </span>
              </div>

              <div className="relative space-y-3">
                <Link href="/wallet">
                  <button className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2.5 text-sm font-bold shadow-md shadow-emerald-950/30 transition-colors cursor-pointer">
                    <PlusCircle className="w-4 h-4" />
                    Top Up Wallet
                  </button>
                </Link>
                <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1">
                  <span className="inline-flex items-center gap-1"><Zap className="w-3 h-3 text-amber-400" /> Auto-Delivery</span>
                  <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-400" /> Secure</span>
                  <span className="inline-flex items-center gap-1"><Headphones className="w-3 h-3 text-sky-400" /> 24/7</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Place New Order — Network Launcher */}
        <section className="bg-card border border-border rounded-3xl overflow-hidden shadow-sm">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#F5C518] via-[#E53935] via-[#0052CC] to-[#1B7A43]" />
          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-extrabold text-foreground tracking-tight">Place New Order</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Choose a network to view plans and send data</p>
              </div>
              <Link href="/bundles">
                <Button variant="ghost" size="sm" className="text-xs gap-1 text-primary font-semibold">
                  All Plans <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {enabledLaunchers.map((net) => (
                <Link href={`/bundles?network=${net.key}`} key={net.key}>
                  <div className={`group rounded-2xl border p-5 flex flex-col items-center text-center gap-3 transition-all duration-200 hover:-translate-y-1 hover:shadow-md cursor-pointer ${net.tileBg}`}>
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-lg shadow-lg group-hover:scale-105 transition-transform ${net.emblemBg}`}>
                      {net.badge}
                    </div>
                    <div>
                      <div className="font-extrabold text-sm text-foreground">{net.label}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">{net.sub}</div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Bold Daily Metrics Strip */}
        <section className="rounded-3xl bg-gradient-to-r from-[#0f1f3d] via-[#132952] to-[#0f1f3d] p-5 sm:p-6 text-white shadow-lg">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {primaryStats.map((stat) => (
              <Link href={stat.href} key={stat.label}>
                <div className="rounded-2xl bg-white/8 hover:bg-white/12 border border-white/10 p-4 flex flex-col gap-3 transition-all hover:-translate-y-0.5 cursor-pointer h-full">
                  <div className="w-10 h-10 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-md shadow-amber-500/20">
                    <stat.icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-black tracking-tight text-white">
                      {isLoading && stat.label !== "Wallet Balance" ? (
                        <div className="h-7 w-16 bg-white/15 animate-pulse rounded-lg" />
                      ) : (
                        stat.value
                      )}
                    </div>
                    <div className="text-xs font-bold text-amber-300 mt-0.5">{stat.label}</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">{stat.sub}</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Most Recent Order Highlight */}
        {lastOrder && (
          <div className="bg-card border border-border rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 shadow-sm ${NETWORK_COLORS[lastOrder.network ?? ""] ?? "bg-muted text-foreground"}`}>
                {(lastOrder.network ?? "?").slice(0, 3).toUpperCase()}
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground font-bold uppercase tracking-wider mb-0.5">Most Recent Order</div>
                <div className="font-extrabold text-foreground text-base">{lastOrder.bundleData}</div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                  <span className="flex items-center gap-1 font-mono"><Phone className="w-3 h-3" />{lastOrder.phoneNumber}</span>
                  <span>{new Date(lastOrder.createdAt).toLocaleString("en-GH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xl font-black text-foreground">GH₵{Number(lastOrder.price).toFixed(2)}</span>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold capitalize ${STATUS_COLORS[platformPhase(lastOrder as any)]}`}>
                {STATUS_ICONS[platformPhase(lastOrder as any)]}
                {platformPhase(lastOrder as any)}
              </span>
            </div>
          </div>
        )}

        {/* Recent Orders Table */}
        <section className="bg-card border border-border rounded-3xl overflow-hidden shadow-xs">
          <div className="flex items-center justify-between px-6 py-4 border-b border-border">
            <div>
              <h2 className="font-extrabold text-foreground">Recent Orders</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Live updates every 10 seconds</p>
            </div>
            <Link href="/orders">
              <Button variant="ghost" size="sm" className="gap-1 text-primary text-xs font-bold">
                View all <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>

          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map(i => <div key={i} className="h-12 rounded-xl bg-muted animate-pulse" />)}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-muted-foreground">
              <ShoppingCart className="w-10 h-10 mb-3 opacity-25" />
              <p className="text-sm font-semibold text-foreground mb-1">No orders yet</p>
              <p className="text-xs mb-4">Pick a network above to place your first data bundle order</p>
              <Link href="/bundles">
                <Button size="sm" data-testid="button-browse-empty">Browse Packages</Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="text-left px-6 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Bundle</th>
                    <th className="text-left px-6 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Phone</th>
                    <th className="text-left px-6 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Amount</th>
                    <th className="text-left px-6 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Status</th>
                    <th className="text-left px-6 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentOrders.map(order => (
                    <tr key={order.id} className="hover:bg-muted/25 transition-colors" data-testid={`row-order-${order.id}`}>
                      <td className="px-6 py-3.5 font-bold text-foreground">{order.bundleData}</td>
                      <td className="px-6 py-3.5 text-muted-foreground font-mono text-xs">{order.phoneNumber}</td>
                      <td className="px-6 py-3.5 font-extrabold text-foreground">GH₵{Number(order.price).toFixed(2)}</td>
                      <td className="px-6 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${STATUS_COLORS[platformPhase(order as any)]}`}>
                          {STATUS_ICONS[platformPhase(order as any)]}
                          {platformPhase(order as any)}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-muted-foreground text-xs">
                        {new Date(order.createdAt).toLocaleDateString("en-GH", { day: "numeric", month: "short", year: "numeric" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>

      <WhatsAppFloat />
    </div>
  );
}
