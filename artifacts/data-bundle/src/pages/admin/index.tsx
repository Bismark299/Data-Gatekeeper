import { useState, useMemo, useCallback, useEffect } from "react";
import { Link } from "wouter";
import {
  useAdminGetStats,
  useAdminListOrders,
  useAdminUpdateOrderStatus,
  useAdminListDeposits,
  getAdminListOrdersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AdminSidebar } from "@/components/AdminSidebar";
import { AdminFinancialSummary } from "@/components/AdminFinancialSummary";
import { BulkCompleteDialog } from "@/components/BulkCompleteDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Menu, Users, ShoppingCart, DollarSign, Package, Clock,
  CheckCircle2, AlertTriangle, ChevronLeft, ChevronRight,
  Search, X, RefreshCw, Wallet,
  XCircle, Copy, Zap, AlertCircle, Trash2, Store, TrendingUp,
} from "lucide-react";
import { platformPhase, storePhase, awaitingDispatch } from "@/lib/orderPhase";

const PAGE_SIZE = 10;

const STATUS_COLORS: Record<string, string> = {
  pending:    "bg-amber-100 text-amber-800 dark:bg-amber-900/20 dark:text-amber-400",
  paid:       "bg-violet-100 text-violet-800 dark:bg-violet-900/20 dark:text-violet-400",
  processing: "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400",
  completed:  "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-400",
  failed:     "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400",
  cancelled:  "bg-gray-100 text-gray-600 dark:bg-gray-800/40 dark:text-gray-400",
  refunded:   "bg-rose-100 text-rose-700 dark:bg-rose-900/20 dark:text-rose-400",
};

const STATUS_DOT: Record<string, string> = {
  pending: "bg-amber-400", paid: "bg-violet-400", processing: "bg-blue-400",
  completed: "bg-emerald-400", failed: "bg-red-400", cancelled: "bg-gray-400",
  refunded: "bg-rose-400",
};

const ORDER_STATUSES = ["all", "pending", "processing", "completed", "failed", "refunded"] as const;

const NETWORKS = [
  { value: "mtn",         label: "MTN",         dot: "bg-yellow-400", badge: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400" },
  { value: "telecel",     label: "Telecel",      dot: "bg-red-500",    badge: "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400" },
  { value: "at-ishare",   label: "AT iShare",    dot: "bg-blue-500",   badge: "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400" },
  { value: "at-bigtime",  label: "AT Big-Time",  dot: "bg-green-600",  badge: "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400" },
] as const;

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("en-GH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });

function StatCard({
  icon: Icon, label, value, moneyValue, dataValue, sub, colorClass, bgClass, accent, pulse,
}: {
  icon: React.ElementType; label: string; value: string | number;
  moneyValue?: string; dataValue?: string; sub: string; colorClass: string; bgClass: string; accent?: boolean; pulse?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-5 flex flex-col gap-3 shadow-xs transition-shadow hover:shadow-sm
        ${accent ? "bg-gradient-to-br from-[#0f1f3d] via-[#132952] to-[#0b172e] text-white border-[#1b3566]" : "bg-card border-border"}`}
      data-testid={`stat-${label.toLowerCase().replace(/\s+/g, "-")}`}
    >
      {accent && <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-amber-400/20 blur-2xl" />}
      <div className="relative flex items-center justify-between">
        <span className={`text-xs font-bold uppercase tracking-widest ${accent ? "text-amber-300" : "text-muted-foreground"}`}>
          {label}
        </span>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${accent ? "bg-amber-400/20" : bgClass}`}>
          <Icon className={`w-4 h-4 ${accent ? "text-amber-300" : colorClass}`} />
        </div>
      </div>
      <div className="relative">
        <div className={`text-3xl font-black tracking-tight ${accent ? "text-white" : "text-foreground"}`}>
          {value}
        </div>
        {moneyValue && (
          <div className={`text-sm font-bold mt-0.5 ${accent ? "text-emerald-300" : "text-emerald-600 dark:text-emerald-400"}`}>
            {moneyValue}
            {dataValue && (
              <span className={`ml-2 ${accent ? "text-slate-300" : "text-sky-600 dark:text-sky-400"}`}>
                · {dataValue}
              </span>
            )}
          </div>
        )}
        <div className={`text-xs mt-1 flex items-center gap-1.5 ${accent ? "text-slate-300" : "text-muted-foreground"}`}>
          {pulse && (
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
            </span>
          )}
          {sub}
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <ProtectedRoute adminOnly>
      <AdminDashboardContent />
    </ProtectedRoute>
  );
}

function AdminDashboardContent() {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [statusTab, setStatusTab]     = useState<typeof ORDER_STATUSES[number]>("all");
  const [networkFilter, setNetworkFilter] = useState<string>("all");
  const [phoneSearch, setPhoneSearch] = useState("");
  const [orderIdSearch, setOrderIdSearch] = useState("");
  const [dateFrom, setDateFrom]       = useState(todayStr);
  const [dateTo, setDateTo]           = useState(todayStr);
  const [pageView, setPageView]       = useState<"platform" | "store">("platform");
  const [page, setPage]               = useState(1);
  const [pageSize, setPageSize]       = useState(10);
  const [completing, setCompleting]   = useState(false);
  const [refunding, setRefunding]     = useState<number | null>(null);
  const [storeActionId, setStoreActionId] = useState<number | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useAdminGetStats({
    refetchInterval: 30000,
    staleTime: 15_000,
  } as Parameters<typeof useAdminGetStats>[0]);
  const { data: deposits } = useAdminListDeposits({});
  const { data: allOrders, refetch: refetchOrders } = useAdminListOrders({}, {
    refetchInterval: 30000,
    staleTime: 15_000,
  } as any);
  const updateStatus = useAdminUpdateOrderStatus();

  // Server-side search across ALL orders (debounced). Kept separate from `allOrders`
  // so the pending-fulfillment counts / stat cards stay on the operational set.
  const searchTerm = phoneSearch.trim() || orderIdSearch.trim();
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [debouncedStorePhone, setDebouncedStorePhone] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedStorePhone(phoneSearch.trim()), 300);
    return () => clearTimeout(t);
  }, [phoneSearch]);
  const { data: searchResults } = useAdminListOrders(
    debouncedSearch ? { search: debouncedSearch } : {},
    { query: { enabled: !!debouncedSearch } } as any,
  );

  const { data: storeOrders, refetch: refetchStoreOrders } = useQuery<any[]>({
    queryKey: ["adminStoreOrdersDash"],
    queryFn: async () => {
      const r = await fetch("/api/admin/store-orders", { credentials: "include" });
      if (!r.ok) return [];
      const data = await r.json();
      return Array.isArray(data) ? data : [];
    },
    refetchInterval: 5000,
    staleTime: 0,
  });

  const invalidateOrders = useCallback(() => {
    // No args -> bare prefix key ["/api/admin/orders"], which prefix-matches BOTH
    // the operational list ({}) and the active search list ({ search }) queries.
    queryClient.invalidateQueries({ queryKey: getAdminListOrdersQueryKey() });
  }, [queryClient]);

  const {
    data: storePhoneResults,
    isFetching: storePhoneFetching,
    isError: storePhoneError,
  } = useQuery<any[]>({
    queryKey: ["adminStoreOrdersDash", "phone", debouncedStorePhone],
    queryFn: async () => {
      const params = new URLSearchParams({ phone: debouncedStorePhone });
      const r = await fetch(`/api/admin/store-orders?${params}`, { credentials: "include" });
      if (!r.ok) throw new Error("Could not search store orders");
      const data = await r.json();
      if (!Array.isArray(data)) throw new Error("Invalid store orders response");
      return data;
    },
    enabled: pageView === "store" && !!debouncedStorePhone,
    refetchInterval: 5000,
    staleTime: 0,
  });

  const handleStatusChange = (orderId: number, status: string) => {
    updateStatus.mutate({ id: orderId, data: { status } }, {
      onSuccess: () => { toast({ title: `Order #${orderId} → ${status}` }); invalidateOrders(); refetchStats(); },
      onError:   () => toast({ title: "Error updating status", variant: "destructive" }),
    });
  };

  const handleRefundOrder = async (orderId: number, price: number) => {
    setRefunding(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/refund`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error();
      toast({ title: `Order #${orderId} cancelled & GH₵${price.toFixed(2)} refunded to wallet` });
      invalidateOrders(); refetchStats();
    } catch {
      toast({ title: "Refund failed", variant: "destructive" });
    } finally {
      setRefunding(null);
    }
  };

  const handleCompleteAll = async () => {
    setCompleting(true);
    try {
      const inRange = (o: any) => {
        const d = new Date(o.createdAt);
        if (dateFrom && d < new Date(dateFrom)) return false;
        if (dateTo) { const to = new Date(dateTo); to.setHours(23, 59, 59, 999); if (d > to) return false; }
        return true;
      };
      const processingStoreOrders = (Array.isArray(storeOrders) ? storeOrders : []).filter((o: any) => o.delivered === "processing" && inRange(o));
      const [platformRes] = await Promise.all([
        fetch("/api/admin/orders/complete-processing", {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dateFrom, dateTo }),
        }),
        ...processingStoreOrders.map((o: any) =>
          fetch(`/api/admin/store-orders/${o.id}/complete`, { method: "PATCH", credentials: "include" })
        ),
      ]);
      const json = await platformRes.json();
      const total = json.updated + processingStoreOrders.length;
      toast({ title: `Completed ${total} processing order${total !== 1 ? "s" : ""}` });
      refetchOrders(); refetchStats(); refetchStoreOrders();
    } catch {
      toast({ title: "Error completing orders", variant: "destructive" });
    } finally {
      setCompleting(false);
    }
  };

  const networkPendingCounts = useMemo(() => {
    type NormOrder = { id: number; phoneNumber: string; bundleData: string; status: string; delivered: string | null; network: string; isStore: boolean };
    const platform: NormOrder[] = (allOrders ?? []).map(o => ({
      id: o.id, phoneNumber: o.phoneNumber, bundleData: o.bundleData ?? "",
      status: o.status, delivered: (o as any).delivered ?? null, network: (o as any).network ?? "", isStore: false,
    }));
    const store: NormOrder[] = (Array.isArray(storeOrders) ? storeOrders : []).map((o: any) => ({
      id: o.id, phoneNumber: o.customerPhone, bundleData: o.bundleData ?? "",
      status: o.status, delivered: o.delivered ?? null, network: o.bundleNetwork ?? "", isStore: true,
    }));
    const all = [...platform, ...store];
    return NETWORKS.map(n => ({
      ...n,
      count: all.filter(o => awaitingDispatch(o) && o.network === n.value).length,
      orders: all.filter(o => awaitingDispatch(o) && o.network === n.value),
    }));
  }, [allOrders, storeOrders]);

  const handleNetworkCopy = async (network: typeof networkPendingCounts[number]) => {
    if (network.count === 0) return;
    const numericDataSize = (s: string) => {
      const m = s.trim().match(/^(\d+(?:\.\d+)?)\s*(?:GB|MB|TB)?$/i);
      return m?.[1] ?? s.trim();
    };
    const text = network.orders
      .map(o => `${o.phoneNumber}\t${numericDataSize(o.bundleData ?? "")}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `Copied ${network.count} ${network.label} pending orders` });
      const platformIds = network.orders.filter(o => !(o as any).isStore).map(o => o.id);
      const storeIds    = network.orders.filter(o =>  (o as any).isStore).map(o => o.id);
      const tasks: Promise<any>[] = [];
      if (platformIds.length > 0) tasks.push(fetch("/api/admin/orders/bulk-status", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: platformIds, status: "processing" }), credentials: "include",
      }));
      if (storeIds.length > 0) tasks.push(fetch("/api/admin/store-orders/bulk-status", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: storeIds, status: "processing" }), credentials: "include",
      }));
      await Promise.all(tasks);
      invalidateOrders(); refetchStats(); refetchStoreOrders();
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  };

  // Orders filtered only by date (for stat cards — not affected by status/phone/ID search)
  const dayOrders = useMemo(() => {
    let src = allOrders ?? [];
    if (networkFilter !== "all") src = src.filter(o => (o.network ?? "") === networkFilter);
    if (dateFrom) src = src.filter(o => new Date(o.createdAt) >= new Date(dateFrom));
    if (dateTo) { const to = new Date(dateTo); to.setHours(23, 59, 59, 999); src = src.filter(o => new Date(o.createdAt) <= to); }
    return src;
  }, [allOrders, networkFilter, dateFrom, dateTo]);

  const sumPrice = (orders: typeof dayOrders) =>
    `GH₵${orders.reduce((s, o) => s + Number(o.price), 0).toFixed(2)}`;

  // Parse a bundle-data string (e.g. "5GB", "500MB", "1TB") into GB.
  // Strict: only a clean "<number><unit>" string counts; anything else is 0.
  const toGB = (raw: string): number => {
    const m = String(raw ?? "").trim().match(/^(\d+(?:\.\d+)?)\s*(TB|GB|MB)?$/i);
    if (!m) return 0;
    const n = parseFloat(m[1]);
    if (!Number.isFinite(n)) return 0;
    const unit = (m[2] ?? "GB").toUpperCase();
    return unit === "TB" ? n * 1024 : unit === "MB" ? n / 1024 : n;
  };

  // Total data volume of a set of orders, formatted (e.g. "500MB", "54GB", "1.5TB").
  const sumData = (orders: Array<{ bundleData?: string | null }>) => {
    const totalGB = orders.reduce((s, o) => s + toGB(o.bundleData ?? ""), 0);
    if (totalGB >= 1024) return `${(totalGB / 1024).toFixed(totalGB % 1024 === 0 ? 0 : 1)}TB`;
    if (totalGB > 0 && totalGB < 1) {
      const mb = totalGB * 1024;
      return `${Number.isInteger(mb) ? mb : mb.toFixed(0)}MB`;
    }
    return `${Number.isInteger(totalGB) ? totalGB : totalGB.toFixed(1)}GB`;
  };

  const dayPending    = dayOrders.filter(o => platformPhase(o as any) === "pending");
  const dayCompleted  = dayOrders.filter(o => platformPhase(o as any) === "completed");
  const dayProcessing = dayOrders.filter(o => platformPhase(o as any) === "processing");
  const dayFailed     = dayOrders.filter(o => { const p = platformPhase(o as any); return p === "failed" || p === "refunded"; });

  const dayStoreOrders = useMemo(() => {
    let src = Array.isArray(storeOrders) ? storeOrders : [];
    if (networkFilter !== "all") src = src.filter((o: any) => (o.bundleNetwork ?? "") === networkFilter);
    if (dateFrom) src = src.filter((o: any) => new Date(o.createdAt) >= new Date(dateFrom));
    if (dateTo) { const to = new Date(dateTo); to.setHours(23, 59, 59, 999); src = src.filter((o: any) => new Date(o.createdAt) <= to); }
    return src;
  }, [storeOrders, networkFilter, dateFrom, dateTo]);

  // Search separately from the operational list used by stats and bulk actions.
  const storeSearchMatches = useMemo(() => {
    let src = phoneSearch.trim() ? (storePhoneResults ?? []) : (storeOrders ?? []);
    if (networkFilter !== "all") src = src.filter(o => o.bundleNetwork === networkFilter);
    if (phoneSearch.trim()) src = src.filter(o => String(o.customerPhone ?? "").includes(phoneSearch.trim()));
    if (orderIdSearch.trim()) src = src.filter(o => String(o.id).includes(orderIdSearch.trim()));
    return src;
  }, [storeOrders, storePhoneResults, phoneSearch, orderIdSearch, networkFilter]);

  const filteredStoreOrders = useMemo(() => {
    let src = storeSearchMatches;
    if (dateFrom) src = src.filter(o => new Date(o.createdAt) >= new Date(dateFrom));
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59, 999);
      src = src.filter(o => new Date(o.createdAt) <= to);
    }
    return src;
  }, [storeSearchMatches, dateFrom, dateTo]);

  const storeSearchLoading = !!phoneSearch.trim() &&
    (debouncedStorePhone !== phoneSearch.trim() || storePhoneFetching);
  const storeMatchesOutsideDates = !!phoneSearch.trim() && !storeSearchLoading &&
    !storePhoneError && filteredStoreOrders.length === 0 && storeSearchMatches.length > 0;

  const widenStoreDates = () => {
    const dates = storeSearchMatches.map(o => new Date(o.createdAt).getTime());
    if (!dates.length) return;
    const from = new Date(Math.min(...dates)).toISOString().slice(0, 10);
    const to = new Date(Math.max(...dates)).toISOString().slice(0, 10);
    setDateFrom(prev => prev && prev < from ? prev : from);
    setDateTo(prev => prev && prev > to ? prev : to);
    setPage(1);
  };

  const totalOrderCount = dayOrders.length + dayStoreOrders.length;
  const totalCompleted  = dayCompleted.length + dayStoreOrders.filter((o: any) => storePhase(o) === "completed").length;
  // "paid" = payment confirmed, awaiting dispatch — counts alongside pending for admin attention
  const storePendingCount = dayStoreOrders.filter((o: any) => { const p = storePhase(o); return p === "pending" || p === "paid"; }).length;
  const totalPending    = dayPending.length + storePendingCount;
  const totalProcessing = dayProcessing.length + dayStoreOrders.filter((o: any) => storePhase(o) === "processing").length;
  const totalFailed     = dayFailed.length    + dayStoreOrders.filter((o: any) => { const p = storePhase(o); return p === "failed" || p === "cancelled" || p === "refunded"; }).length;

  const statCards = useMemo(() => stats ? [
    { icon: Wallet,       label: "Wallet Balance",  value: `GH₵${((stats as { totalWalletBalance?: number }).totalWalletBalance ?? 0).toFixed(2)}`, sub: "Total user wallet funds",              colorClass: "text-emerald-600", bgClass: "bg-emerald-100 dark:bg-emerald-900/20", accent: true },
    { icon: ShoppingCart, label: "Total Orders",    value: totalOrderCount, moneyValue: sumPrice(dayOrders), dataValue: sumData([...dayOrders, ...dayStoreOrders]), sub: `${dayOrders.length} direct · ${dayStoreOrders.length} store`, colorClass: "text-violet-600",  bgClass: "bg-violet-100 dark:bg-violet-900/20" },
    { icon: Clock,        label: "Pending",         value: totalPending,    sub: `${dayPending.length} direct · ${storePendingCount} store`,   colorClass: "text-amber-600",   bgClass: "bg-amber-100 dark:bg-amber-900/20",   pulse: totalPending > 0 },
    { icon: CheckCircle2, label: "Completed",       value: totalCompleted,  moneyValue: sumPrice(dayCompleted), dataValue: sumData([...dayCompleted, ...dayStoreOrders.filter((o: any) => storePhase(o) === "completed")]), sub: `${dayCompleted.length} direct · ${dayStoreOrders.filter((o: any) => storePhase(o) === "completed").length} store`, colorClass: "text-teal-600",    bgClass: "bg-teal-100 dark:bg-teal-900/20" },
    { icon: Zap,          label: "Processing",      value: totalProcessing, sub: `${dayProcessing.length} direct · ${dayStoreOrders.filter((o: any) => storePhase(o) === "processing").length} store`, colorClass: "text-sky-600", bgClass: "bg-sky-100 dark:bg-sky-900/20", pulse: totalProcessing > 0 },
    { icon: AlertCircle,  label: "Failed",          value: totalFailed,     sub: `${dayFailed.length} direct · ${dayStoreOrders.filter((o: any) => { const p = storePhase(o); return p === "failed" || p === "cancelled" || p === "refunded"; }).length} store`, colorClass: "text-red-600",     bgClass: "bg-red-100 dark:bg-red-900/20" },
  ] : [], [stats, dayOrders, dayStoreOrders, dayPending, dayCompleted, dayProcessing, dayFailed, totalOrderCount, totalCompleted, totalPending, storePendingCount, totalProcessing, totalFailed, dateFrom, dateTo]);

  const pendingDeposits = useMemo(() => (deposits ?? []).filter(d => d.status === "pending"), [deposits]);

  const filteredOrders = useMemo(() => {
    const searching = !!(phoneSearch.trim() || orderIdSearch.trim());
    let src = searching ? (searchResults ?? []) : (allOrders ?? []);
    // Date range ALWAYS applies — including during phone/ID search — so the
    // table never silently falls back to all-history results.
    if (dateFrom) src = src.filter(o => new Date(o.createdAt) >= new Date(dateFrom));
    if (dateTo) { const to = new Date(dateTo); to.setHours(23, 59, 59, 999); src = src.filter(o => new Date(o.createdAt) <= to); }
    if (networkFilter !== "all") src = src.filter(o => (o.network ?? "") === networkFilter);
    if (statusTab !== "all") src = src.filter(o => platformPhase(o as any) === statusTab);
    if (phoneSearch.trim()) src = src.filter(o => o.phoneNumber.includes(phoneSearch.trim()));
    if (orderIdSearch.trim()) src = src.filter(o => String(o.id).includes(orderIdSearch.trim()));
    return src;
  }, [allOrders, searchResults, networkFilter, statusTab, phoneSearch, orderIdSearch, dateFrom, dateTo]);

  // When a phone/ID search finds nothing inside the current date range but
  // matches exist outside it, surface a one-click "widen dates" affordance.
  const outsideRangeMatches = useMemo(() => {
    const searching = !!(phoneSearch.trim() || orderIdSearch.trim());
    if (!searching || filteredOrders.length > 0) return null;
    let src = searchResults ?? [];
    if (networkFilter !== "all") src = src.filter(o => (o.network ?? "") === networkFilter);
    if (statusTab !== "all") src = src.filter(o => platformPhase(o as any) === statusTab);
    if (phoneSearch.trim()) src = src.filter(o => o.phoneNumber.includes(phoneSearch.trim()));
    if (orderIdSearch.trim()) src = src.filter(o => String(o.id).includes(orderIdSearch.trim()));
    if (src.length === 0) return null;
    const times = src.map(o => new Date(o.createdAt).getTime());
    return {
      count: src.length,
      from: new Date(Math.min(...times)).toISOString().slice(0, 10),
      to:   new Date(Math.max(...times)).toISOString().slice(0, 10),
    };
  }, [filteredOrders, searchResults, networkFilter, statusTab, phoneSearch, orderIdSearch]);

  const widenDatesToMatches = () => {
    if (!outsideRangeMatches) return;
    setDateFrom(prev => (prev && prev < outsideRangeMatches.from ? prev : outsideRangeMatches.from));
    setDateTo(prev => (prev && prev > outsideRangeMatches.to ? prev : outsideRangeMatches.to));
    setPage(1);
  };

  const statusCounts = useMemo(() => {
    // Status counts from date-filtered orders (dayOrders)
    return Object.fromEntries(
      ORDER_STATUSES.map(s => [s, s === "all" ? dayOrders.length : dayOrders.filter(o => platformPhase(o as any) === s).length])
    );
  }, [dayOrders]);

  // Store order actions
  const handleStoreOrderComplete = async (id: number) => {
    setStoreActionId(id);
    try {
      const res = await fetch(`/api/admin/store-orders/${id}/complete`, { method: "PATCH", credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      toast({ title: `Store order #${id} completed — profit credited` });
      refetchStoreOrders(); refetchStats();
    } catch (e: unknown) {
      toast({ title: (e as Error).message || "Error completing order", variant: "destructive" });
    } finally { setStoreActionId(null); }
  };

  const handleStoreOrderCancel = async (id: number, isPaid: boolean, amount: number) => {
    if (isPaid) {
      const ok = window.confirm(
        `Cancel store order #${id}?\n\nGH₵${amount.toFixed(2)} will be refunded to the store owner's wallet — they settle with their customer directly.`
      );
      if (!ok) return;
    }
    setStoreActionId(id);
    try {
      const res = await fetch(`/api/admin/store-orders/${id}/cancel`, { method: "PATCH", credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      toast({ title: isPaid ? `Store order #${id} cancelled — GH₵${amount.toFixed(2)} refunded to store owner` : `Store order #${id} cancelled` });
      refetchStoreOrders();
    } catch (e: unknown) {
      toast({ title: (e as Error).message || "Error cancelling order", variant: "destructive" });
    } finally { setStoreActionId(null); }
  };

  const totalPages  = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const pagedOrders = useMemo(() => filteredOrders.slice((page - 1) * pageSize, page * pageSize), [filteredOrders, page, pageSize]);

  const changeTab = (t: typeof ORDER_STATUSES[number]) => { setStatusTab(t); setPage(1); };

  const today = new Date().toLocaleDateString("en-GH", { weekday: "long", day: "numeric", month: "long", year: "numeric" });


  return (
    <div className="flex h-screen bg-slate-50/70 dark:bg-background overflow-hidden">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col overflow-y-auto">
        <header className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border px-3 sm:px-6 py-4 flex items-center gap-3 flex-wrap">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setSidebarOpen(true)} data-testid="button-sidebar-toggle">
            <Menu className="w-5 h-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-foreground">Admin Dashboard</h1>
            <p className="text-xs text-muted-foreground">{today}</p>
          </div>
          <AdminFinancialSummary />
          <div className="flex items-center gap-2">
            {pendingDeposits.length > 0 && (
              <Link href="/admin/deposits">
                <Button variant="destructive" size="sm" className="gap-1.5" data-testid="alert-pending-deposits">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {pendingDeposits.length} Pending
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 space-y-6">

          {/* Stat Cards */}
          {statsLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-32 rounded-2xl bg-muted animate-pulse" />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {statCards.map(c => <StatCard key={c.label} {...c} />)}
            </div>
          )}

          {/* Network pending buttons */}
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Pending by Network:</span>
            {networkPendingCounts.map(n => (
              <button
                key={n.value}
                onClick={() => handleNetworkCopy(n)}
                disabled={n.count === 0}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${n.badge} hover:opacity-80`}
                title={n.count > 0 ? `Click to copy ${n.count} pending ${n.label} orders` : `No pending ${n.label} orders`}
              >
                <span className={`w-2 h-2 rounded-full ${n.dot}`} />
                {n.label}
                <span className="font-extrabold">({n.count})</span>
                {n.count > 0 && <Copy className="w-3 h-3 ml-0.5 opacity-70" />}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-2">
              <BulkCompleteDialog onDone={() => { invalidateOrders(); refetchOrders(); refetchStats(); refetchStoreOrders(); }} />
              {totalProcessing > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-emerald-500 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-900/20"
                  onClick={handleCompleteAll}
                  disabled={completing}
                  data-testid="button-complete-all"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Complete all processing ({totalProcessing})
                </Button>
              )}
            </div>
          </div>

          {/* Orders Table */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-border space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <h2 className="font-bold text-foreground">Orders</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {pageView === "platform" ? `${filteredOrders.length} platform order${filteredOrders.length !== 1 ? "s" : ""}` : `${filteredStoreOrders.length} store order${filteredStoreOrders.length !== 1 ? "s" : ""}`}
                    {" "}for {dateFrom === dateTo ? dateFrom : `${dateFrom} → ${dateTo}`}
                  </p>
                </div>
                <div className="flex items-center rounded-xl border border-border bg-muted/40 p-1 gap-1">
                  <button onClick={() => setPageView("platform")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pageView === "platform" ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                    <ShoppingCart className="w-3.5 h-3.5" /> Platform
                  </button>
                  <button onClick={() => setPageView("store")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pageView === "store" ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                    Store
                    {(dayStoreOrders ?? []).filter((o: any) => o.delivered === "processing").length > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-bold">
                        {dayStoreOrders.filter((o: any) => o.delivered === "processing").length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
              {/* Date range + search filters */}
              <div className="flex flex-wrap gap-2 items-center">
                <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }}
                  className="h-8 rounded-lg border border-border bg-background px-2 text-xs" title="From" />
                <span className="text-xs text-muted-foreground">to</span>
                <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1); }}
                  className="h-8 rounded-lg border border-border bg-background px-2 text-xs" title="To" />
                <button onClick={() => { setDateFrom(todayStr); setDateTo(todayStr); setPage(1); }}
                  className="text-xs text-primary hover:underline px-1">Today</button>
                <Select value={networkFilter} onValueChange={v => { setNetworkFilter(v); setPage(1); }}>
                  <SelectTrigger className="h-8 text-xs w-36" data-testid="select-network-filter">
                    <SelectValue placeholder="All networks" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All networks</SelectItem>
                    {NETWORKS.map(n => (
                      <SelectItem key={n.value} value={n.value}>
                        <span className="flex items-center gap-2"><span className={`w-2 h-2 rounded-full ${n.dot}`} />{n.label}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input type="tel" inputMode="numeric" maxLength={10} placeholder="Phone…" value={phoneSearch}
                    onChange={e => { setPhoneSearch(e.target.value.replace(/\D/g, "").slice(0, 10)); setPage(1); }}
                    className="pl-8 h-8 text-xs w-36" data-testid="input-phone-search" />
                  {phoneSearch && <button className="absolute right-2 top-1/2 -translate-y-1/2" onClick={() => { setPhoneSearch(""); setPage(1); }}><X className="w-3 h-3 text-muted-foreground" /></button>}
                </div>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input placeholder="Order ID…" value={orderIdSearch}
                    onChange={e => { setOrderIdSearch(e.target.value); setPage(1); }}
                    className="pl-8 h-8 text-xs w-28" data-testid="input-orderid-search" />
                  {orderIdSearch && <button className="absolute right-2 top-1/2 -translate-y-1/2" onClick={() => { setOrderIdSearch(""); setPage(1); }}><X className="w-3 h-3 text-muted-foreground" /></button>}
                </div>
              </div>
            </div>

            {/* Status tabs — platform only */}
            {pageView === "platform" && (
            <div className="flex items-center gap-1 px-6 py-2.5 border-b border-border overflow-x-auto">
              {ORDER_STATUSES.map(s => (
                <button
                  key={s}
                  onClick={() => changeTab(s)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                    statusTab === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                  }`}
                  data-testid={`tab-${s}`}
                >
                  {s !== "all" && <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[s]}`} />}
                  {s} <span className="opacity-60">({statusCounts[s]})</span>
                </button>
              ))}
            </div>
            )}

            {/* ── Store Orders View ── */}
            {pageView === "store" && (
              phoneSearch.trim() && storePhoneError ? (
                <div role="alert" className="py-16 text-center text-sm text-destructive">
                  Could not search store orders. Please try again.
                </div>
              ) : storeSearchLoading && filteredStoreOrders.length === 0 ? (
                <div role="status" className="py-16 text-center text-sm text-muted-foreground">
                  Searching store orders…
                </div>
              ) : filteredStoreOrders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <Store className="w-10 h-10 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">No store orders match these filters</p>
                  {storeMatchesOutsideDates && (
                    <>
                      <p className="text-sm text-muted-foreground">
                        {storeSearchMatches.length} matching store order{storeSearchMatches.length !== 1 ? "s" : ""} outside this date range
                      </p>
                      <Button variant="outline" size="sm" onClick={widenStoreDates}>
                        Widen dates to show matches
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/20">
                        {[["#","hidden sm:table-cell"],["Store",""],["Agent","hidden md:table-cell"],["Data",""],["Network","hidden sm:table-cell"],["Phone","hidden sm:table-cell"],["Revenue","hidden sm:table-cell"],["Sys. Profit","hidden sm:table-cell"],["Status",""],["Date","hidden sm:table-cell"],["Actions",""]].map(([h, cls]) => (
                          <th key={h} className={`text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap ${cls}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredStoreOrders.map((o: any) => {
                        const phase = storePhase(o);
                        const statusColor = STATUS_COLORS[phase] ?? "bg-gray-100 text-gray-700";
                        const isActioning = storeActionId === o.id;
                        const canAct = phase !== "completed" && phase !== "cancelled" && phase !== "refunded";
                        const nConf = NETWORKS.find(n => n.value === o.bundleNetwork);
                        return (
                          <tr key={o.id} className="hover:bg-muted/20 transition-colors">
                            <td className="hidden sm:table-cell px-3 py-2.5 font-mono text-xs text-muted-foreground">#{o.id}</td>
                            <td className="px-3 py-2.5">
                              <div className="text-xs font-semibold text-foreground truncate max-w-[150px]" title={o.storeName}>{o.storeName}</div>
                              <div className="text-[10px] text-muted-foreground font-mono">/{o.storeSlug}</div>
                            </td>
                            <td className="hidden md:table-cell px-3 py-2.5 text-xs text-foreground max-w-[130px]"><span className="truncate block" title={o.ownerName ?? undefined}>{o.ownerName ?? "—"}</span></td>
                            <td className="px-3 py-2.5 font-bold text-foreground text-xs">{o.bundleData}</td>
                            <td className="hidden sm:table-cell px-3 py-2.5">
                              {nConf ? <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${nConf.badge}`}>{nConf.label}</span>
                                : <span className="text-xs text-muted-foreground">{o.bundleNetwork}</span>}
                            </td>
                            <td className="hidden sm:table-cell px-3 py-2.5 font-mono text-xs">{o.customerPhone}</td>
                            <td className="hidden sm:table-cell px-3 py-2.5 font-semibold text-xs">GH₵{o.sellingPrice.toFixed(2)}</td>
                            <td className="hidden sm:table-cell px-3 py-2.5 font-semibold text-xs">
                              {o.systemProfit != null
                                ? <span className="text-emerald-600">+GH₵{o.systemProfit.toFixed(2)}</span>
                                : <span className="text-muted-foreground italic text-[10px]">—</span>}
                            </td>
                            <td className="px-3 py-2.5"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusColor}`}>{phase}</span></td>
                            <td className="hidden sm:table-cell px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{fmtDate(o.createdAt)}</td>
                            <td className="px-3 py-2.5">
                              {canAct ? (
                                <div className="flex items-center gap-1.5">
                                  <button onClick={() => handleStoreOrderComplete(o.id)} disabled={isActioning}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 disabled:opacity-50 transition-colors">
                                    <CheckCircle2 className="w-3 h-3" />{isActioning ? "…" : "Complete"}
                                  </button>
                                  <button onClick={() => handleStoreOrderCancel(o.id, o.status === "paid", o.sellingPrice)} disabled={isActioning}
                                    title={o.status === "paid" ? "Cancel this order and refund the full amount to the store owner's wallet" : "Cancel this unpaid order"}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 disabled:opacity-50 transition-colors">
                                    <XCircle className="w-3 h-3" />{isActioning ? "…" : o.status === "paid" ? "Cancel & Refund" : "Cancel"}
                                  </button>
                                </div>
                              ) : <span className="text-xs text-muted-foreground/40 italic">—</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {/* ── Platform Orders Table ── */}
            {pageView === "platform" && (
            <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/20">
                    {([["Date","hidden sm:table-cell"],["Agent","hidden md:table-cell"],["Order ID","hidden sm:table-cell"],["Phone",""],["Network","hidden sm:table-cell"],["Data",""],["Amount",""],["Status",""],["Update","hidden md:table-cell"],["Actions",""]] as [string,string][]).map(([h,cls]) => (
                      <th key={h} className={`text-left px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap ${cls}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pagedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="text-center py-14 text-muted-foreground text-sm">
                        <ShoppingCart className="w-8 h-8 mx-auto mb-2 opacity-20" />
                        No orders match your filters
                        {outsideRangeMatches && (
                          <div className="mt-2 text-xs" data-testid="hint-outside-range">
                            <span className="text-foreground font-medium">
                              {outsideRangeMatches.count} match{outsideRangeMatches.count !== 1 ? "es" : ""} outside this date range
                            </span>
                            {" — "}
                            <button
                              type="button"
                              className="text-primary font-semibold underline underline-offset-2"
                              onClick={widenDatesToMatches}
                              data-testid="button-widen-dates"
                            >
                              Widen dates to show {outsideRangeMatches.count !== 1 ? "them" : "it"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : pagedOrders.map(order => (
                    <tr key={order.id} className="hover:bg-muted/20 transition-colors" data-testid={`row-order-${order.id}`}>
                      <td className="hidden sm:table-cell px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{fmtDate(order.createdAt)}</td>
                      <td className="hidden md:table-cell px-3 py-2.5 text-xs text-foreground max-w-[130px]"><span className="truncate block" title={(order as any).userName ?? undefined}>{(order as any).userName ?? "—"}</span></td>
                      <td className="hidden sm:table-cell px-3 py-2.5 text-xs font-mono text-muted-foreground">#{order.id}</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">{order.phoneNumber}</td>
                      <td className="hidden sm:table-cell px-3 py-2.5">
                        {(order as { network?: string | null }).network ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold ${
                            (order as { network?: string }).network === "mtn" ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400" :
                            (order as { network?: string }).network === "telecel" ? "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400" :
                            (order as { network?: string }).network === "at-ishare" ? "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400" :
                            "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                          }`}>
                            {NETWORKS.find(n => n.value === (order as { network?: string }).network)?.label ?? (order as { network?: string }).network}
                          </span>
                        ) : <span className="text-muted-foreground/40 text-xs">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-foreground text-xs">{(order as { bundleData?: string }).bundleData ?? "—"}</td>
                      <td className="px-3 py-2.5 font-bold text-foreground text-xs">GH₵{Number(order.price).toFixed(2)}</td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_COLORS[order.status]}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[order.status]}`} />
                          {order.status}
                        </span>
                      </td>
                      <td className="hidden md:table-cell px-3 py-2.5">
                        <Select defaultValue={platformPhase(order as any)} onValueChange={v => handleStatusChange(order.id, v)}>
                          <SelectTrigger
                            className={`w-32 h-7 text-xs font-semibold rounded-lg border-0 ${STATUS_COLORS[platformPhase(order as any)] ?? "bg-muted text-foreground"}`}
                            data-testid={`select-status-${order.id}`}
                          >
                            <span className="flex items-center gap-1.5 capitalize">
                              <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[platformPhase(order as any)] ?? "bg-gray-400"}`} />
                              <SelectValue />
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            {(["pending", "paid", "processing", "completed", "failed"] as const).map(s => (
                              <SelectItem key={s} value={s}>
                                <span className="flex items-center gap-2 capitalize">
                                  <span className={`w-2 h-2 rounded-full ${STATUS_DOT[s]}`} />
                                  {s}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-3 py-2.5">
                        {order.status === "paid" && (!(order as any).delivered || (order as any).delivered === "processing") && (
                          <button
                            onClick={() => handleRefundOrder(order.id, Number(order.price))}
                            disabled={refunding === order.id}
                            title="Cancel order & refund wallet"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors border border-red-200 dark:border-red-800"
                            data-testid={`button-refund-${order.id}`}
                          >
                            {refunding === order.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Trash2 className="w-3 h-3" />
                            )}
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredOrders.length > 0 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-border text-xs text-muted-foreground">
                <div className="flex items-center gap-3">
                  <span>Showing {Math.min((page - 1) * pageSize + 1, filteredOrders.length)}–{Math.min(page * pageSize, filteredOrders.length)} of {filteredOrders.length}</span>
                  <div className="flex items-center gap-1.5">
                    <span>Per page:</span>
                    <Select value={String(pageSize)} onValueChange={v => { setPageSize(Number(v)); setPage(1); }}>
                      <SelectTrigger className="h-6 w-16 text-xs px-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[10, 25, 50, 100].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                    .reduce<(number | "…")[]>((acc, p, idx, arr) => {
                      if (idx > 0 && (p as number) - (arr[idx - 1] as number) > 1) acc.push("…");
                      acc.push(p); return acc;
                    }, [])
                    .map((p, i) => p === "…" ? <span key={`e${i}`} className="px-2">…</span> : (
                      <button key={p} onClick={() => setPage(p as number)}
                        className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors ${page === p ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                        {p}
                      </button>
                    ))
                  }
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
