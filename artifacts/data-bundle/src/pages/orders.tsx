import React, { useState, useMemo, useEffect } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Navbar } from "@/components/Navbar";
import { AnnouncementBar, WhatsAppFloat } from "@/components/AnnouncementBar";
import { DeliverySpeedCard } from "@/components/DeliverySpeedCard";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ShoppingCart, Search, CheckCircle2, Clock, AlertCircle, Wifi, RefreshCw,
} from "lucide-react";
import { platformPhase } from "@/lib/orderPhase";

const STATUS_TABS = [
  { key: "all",        label: "All" },
  { key: "pending",    label: "Pending" },
  { key: "processing", label: "Processing" },
  { key: "completed",  label: "Completed" },
  { key: "failed",     label: "Failed" },
  { key: "refunded",   label: "Refunded" },
] as const;

type StatusKey = (typeof STATUS_TABS)[number]["key"];

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  paid:     "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  pending:  "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  failed:   "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  refunded: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
};

const PAYMENT_STATUS_ICONS: Record<string, React.ReactNode> = {
  paid:     <CheckCircle2 className="w-3 h-3" />,
  pending:  <Clock className="w-3 h-3" />,
  failed:   <AlertCircle className="w-3 h-3" />,
  refunded: <AlertCircle className="w-3 h-3" />,
};

const DELIVERY_STATUS_COLORS: Record<string, string> = {
  delivered:  "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  processing: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  pending:    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  failed:     "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  refunded:   "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
};

const DELIVERY_STATUS_ICONS: Record<string, React.ReactNode> = {
  delivered:  <CheckCircle2 className="w-3 h-3" />,
  processing: <Wifi className="w-3 h-3" />,
  pending:    <Clock className="w-3 h-3" />,
  failed:     <AlertCircle className="w-3 h-3" />,
  refunded:   <AlertCircle className="w-3 h-3" />,
};

function getDeliveryState(order: MyOrder): { key: string; label: string } {
  if (order.status === "refunded") return { key: "refunded", label: "Refunded" };
  if (order.status === "failed") return { key: "failed", label: "Failed" };
  if (order.delivered === "delivered") return { key: "delivered", label: "Delivered" };
  if (order.delivered === "processing") return { key: "processing", label: "Processing" };
  if (order.delivered === "failed") return { key: "failed", label: "Failed" };
  return { key: "pending", label: "Pending" };
}

const NETWORK_LABELS: Record<string, string> = {
  mtn:          "MTN",
  telecel:      "Telecel",
  "at-ishare":  "AT iShare",
  "at-bigtime": "AT Big-Time",
};

const NETWORK_COLORS: Record<string, string> = {
  mtn:          "bg-[#F5C518] text-gray-950",
  telecel:      "bg-[#E53935] text-white",
  "at-ishare":  "bg-[#0052CC] text-white",
  "at-bigtime": "bg-[#1B7A43] text-white",
};

const todayStr = new Date().toISOString().slice(0, 10);

const PAGE_SIZE = 50;

type MyOrder = {
  id: number;
  status: string;
  delivered?: string | null;
  price: number;
  phoneNumber: string;
  network?: string | null;
  createdAt: string;
  bundleData?: string;
  delivery?: { status?: string; date?: string; time?: string } | null;
};

interface StatusCount { status: string; delivered: string | null; count: number; }

interface OrdersPage {
  total: number;
  page: number;
  pageSize: number;
  statusCounts: StatusCount[];
  data: MyOrder[];
}

async function fetchOrdersPage(params: {
  status: string; phone: string; dateFrom: string; dateTo: string; page: number;
}): Promise<OrdersPage> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== "all") qs.set("status", params.status);
  if (params.phone) qs.set("phone", params.phone);
  if (params.dateFrom) qs.set("dateFrom", params.dateFrom);
  if (params.dateTo) qs.set("dateTo", params.dateTo);
  qs.set("page", String(params.page));
  qs.set("pageSize", String(PAGE_SIZE));
  const res = await fetch(`/api/orders?${qs.toString()}`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch orders");
  return res.json();
}

export default function Orders() {
  return (
    <ProtectedRoute>
      <OrdersContent />
    </ProtectedRoute>
  );
}

function OrdersContent() {
  const [activeStatus, setActiveStatus] = useState<StatusKey>("all");
  const [phoneSearch, setPhoneSearch] = useState("");
  const [dateFrom, setDateFrom]       = useState(todayStr);
  const [dateTo, setDateTo]           = useState(todayStr);

  const [debouncedPhone, setDebouncedPhone] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedPhone(phoneSearch.trim()), 300);
    return () => clearTimeout(t);
  }, [phoneSearch]);

  const queryParams = useMemo(
    () => ({ status: activeStatus, phone: debouncedPhone, dateFrom, dateTo }),
    [activeStatus, debouncedPhone, dateFrom, dateTo],
  );

  const {
    data, isLoading, isFetching, refetch, fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["my-orders", queryParams],
    queryFn: ({ pageParam }) => fetchOrdersPage({ ...queryParams, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.pageSize < lastPage.total ? lastPage.page + 1 : undefined,
    placeholderData: (prev) => prev,
    refetchInterval: 10_000,
    staleTime: 0,
  });

  const filtered = useMemo<MyOrder[]>(
    () => (data?.pages ?? []).flatMap(p => p.data),
    [data],
  );

  const total = data?.pages[0]?.total ?? 0;

  const counts = useMemo(() => {
    const raw = data?.pages[0]?.statusCounts ?? [];
    const c = { all: 0, pending: 0, processing: 0, completed: 0, failed: 0, refunded: 0 };
    for (const { status, delivered, count } of raw) {
      const phase = platformPhase({ status, delivered });
      c.all += count;
      c[phase] += count;
    }
    return c;
  }, [data]);

  const totalSpent = useMemo(
    () => filtered.filter(o => platformPhase(o) === "completed").reduce((s, o) => s + o.price, 0),
    [filtered]
  );

  const clearFilters = () => {
    setActiveStatus("all");
    setPhoneSearch("");
    setDateFrom(todayStr);
    setDateTo(todayStr);
  };

  const hasActiveFilters =
    activeStatus !== "all" || phoneSearch.trim() !== "" ||
    dateFrom !== todayStr || dateTo !== todayStr;

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-background pb-16">
      <Navbar />
      <AnnouncementBar />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">Purchase History</h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Track your data orders · {total} order{total !== 1 ? "s" : ""} · GH₵{totalSpent.toFixed(2)} delivered
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5 rounded-xl"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Link href="/bundles">
              <Button size="sm" className="gap-1.5 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] text-white font-bold">
                <ShoppingCart className="w-4 h-4 text-amber-400" /> Buy Bundle
              </Button>
            </Link>
          </div>
        </div>

        {/* Live Delivery Progress Card */}
        <DeliverySpeedCard />

        {/* Filters panel */}
        <div className="bg-card border border-border rounded-3xl p-4 sm:p-5 space-y-4 shadow-xs">
          {/* Status tabs */}
          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveStatus(tab.key)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  activeStatus === tab.key
                    ? "bg-[#0f1f3d] text-white border-[#0f1f3d] shadow-xs"
                    : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
                data-testid={`filter-${tab.key}`}
              >
                {tab.label}
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  activeStatus === tab.key ? "bg-amber-400 text-slate-950" : "bg-muted"
                }`}>
                  {counts[tab.key]}
                </span>
              </button>
            ))}
          </div>

          {/* Secondary filters row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Phone Number</Label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Search phone e.g. 0244xxxxxx"
                  className="pl-8 h-9 text-xs rounded-xl"
                  value={phoneSearch}
                  onChange={e => setPhoneSearch(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  data-testid="input-filter-phone"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Date From</Label>
              <Input
                type="date"
                className="h-9 text-xs rounded-xl"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
                data-testid="input-filter-date-from"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Date To</Label>
              <Input
                type="date"
                className="h-9 text-xs rounded-xl"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
                data-testid="input-filter-date-to"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-muted-foreground">
              {dateFrom === dateTo
                ? `Showing ${total} order${total !== 1 ? "s" : ""} for ${dateFrom === todayStr ? "today" : dateFrom}`
                : `Showing ${total} order${total !== 1 ? "s" : ""} — ${dateFrom} to ${dateTo}`}
            </span>
            {hasActiveFilters && (
              <button
                className="text-xs text-primary font-bold hover:underline cursor-pointer"
                onClick={clearFilters}
              >
                Reset to today
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="bg-card border border-border rounded-3xl overflow-hidden shadow-xs">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map(i => <div key={i} className="h-12 rounded-xl bg-muted animate-pulse" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground px-4 text-center">
              <div className="w-14 h-14 rounded-2xl bg-muted/70 flex items-center justify-center mb-3">
                <ShoppingCart className="w-6 h-6 opacity-40" />
              </div>
              {!hasActiveFilters && total === 0 ? (
                <>
                  <p className="text-sm font-bold text-foreground mb-1">No orders yet</p>
                  <p className="text-xs mb-4">Purchase your first data bundle to get started</p>
                  <Link href="/bundles">
                    <Button size="sm" data-testid="button-shop-now">Browse Packages</Button>
                  </Link>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-foreground mb-1">No orders for this period</p>
                  <p className="text-xs mb-4">
                    {dateFrom === todayStr ? "No orders today." : `Nothing from ${dateFrom} to ${dateTo}.`}
                  </p>
                  <div className="flex gap-2">
                    <button
                      className="text-xs px-3.5 py-2 rounded-xl bg-[#0f1f3d] text-white font-bold cursor-pointer"
                      onClick={() => { setDateFrom(""); setDateTo(""); setActiveStatus("all"); setPhoneSearch(""); }}
                    >
                      Show all orders
                    </button>
                    {(dateFrom !== todayStr || dateTo !== todayStr) && (
                      <button className="text-xs text-primary font-bold px-3 py-2 cursor-pointer" onClick={clearFilters}>
                        Back to today
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Date</th>
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Order ID</th>
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Phone</th>
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Data</th>
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Network</th>
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Amount</th>
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Status</th>
                    <th className="text-left px-5 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wide">Delivery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map(order => {
                    const netColor = NETWORK_COLORS[order.network ?? ""] ?? "bg-muted text-foreground";
                    const netLabel = NETWORK_LABELS[order.network ?? ""] ?? (order.network ?? "—");
                    const del = order.delivery ?? null;
                    const paymentStatus = order.status || "pending";
                    const deliveryState = getDeliveryState(order);
                    return (
                      <tr
                        key={order.id}
                        className="hover:bg-muted/25 transition-colors"
                        data-testid={`row-order-${order.id}`}
                      >
                        <td className="px-5 py-3.5 text-muted-foreground text-xs whitespace-nowrap">
                          {new Date(order.createdAt).toLocaleString("en-GH", {
                            day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
                          })}
                        </td>
                        <td className="px-5 py-3.5 text-muted-foreground text-xs font-mono">#{order.id}</td>
                        <td className="px-5 py-3.5 text-foreground font-mono text-xs font-semibold">{order.phoneNumber}</td>
                        <td className="px-5 py-3.5 font-bold text-foreground text-xs">{order.bundleData ?? "—"}</td>
                        <td className="px-5 py-3.5">
                          <span className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-extrabold ${netColor}`}>
                            {netLabel}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-extrabold text-foreground">GH₵{Number(order.price).toFixed(2)}</td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${PAYMENT_STATUS_COLORS[paymentStatus] ?? "bg-muted text-foreground"}`}
                            data-testid={`status-order-${order.id}`}
                          >
                            {PAYMENT_STATUS_ICONS[paymentStatus] ?? <Clock className="w-3 h-3" />}
                            {paymentStatus}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-col items-start gap-0.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${DELIVERY_STATUS_COLORS[deliveryState.key] ?? "bg-muted text-foreground"}`}
                              data-testid={`delivery-order-${order.id}`}
                            >
                              {DELIVERY_STATUS_ICONS[deliveryState.key] ?? <Clock className="w-3 h-3" />}
                              {deliveryState.label}
                            </span>
                            {(del?.date || del?.time) && (
                              <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                                {[del.date, del.time].filter(Boolean).join(" ")}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filtered.length > 0 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-border text-xs text-muted-foreground">
              <span>Showing {filtered.length} of {total}</span>
              {hasNextPage && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  data-testid="button-load-more"
                >
                  {isFetchingNextPage ? "Loading…" : "Load more"}
                </Button>
              )}
            </div>
          )}
        </div>

      </div>

      <WhatsAppFloat />
    </div>
  );
}
