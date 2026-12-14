import { useQuery } from "@tanstack/react-query";
import { Zap, Clock, CheckCircle2, RefreshCw, Activity } from "lucide-react";

interface RecentDelivery {
  id: number;
  network: string | null;
  bundleData: string;
  placedAt: string;
  deliveredAt: string;
  durationMinutes: number;
}

interface DeliverySpeedResponse {
  network: string | null;
  checkedAt: string;
  averageMinutes: number | null;
  sampleCount: number;
  recent: RecentDelivery[];
}

const NETWORK_BADGE: Record<string, string> = {
  mtn: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300",
  telecel: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  "at-ishare": "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  "at-bigtime": "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
};

const NETWORK_NAME: Record<string, string> = {
  mtn: "MTN",
  telecel: "Telecel",
  "at-ishare": "AT iShare",
  "at-bigtime": "AT Big-Time",
};

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString("en-GH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function fmtDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function DeliverySpeedCard({
  network,
  compact = false,
}: {
  network?: string;
  compact?: boolean;
}) {
  const { data, isLoading, isFetching, refetch } = useQuery<DeliverySpeedResponse>({
    queryKey: ["delivery-speed", network ?? "all"],
    queryFn: async () => {
      const qs = network ? `?network=${encodeURIComponent(network)}` : "";
      const res = await fetch(`/api/orders/delivery-speed${qs}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load delivery speed");
      return res.json();
    },
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const avg = data?.averageMinutes ?? null;
  const isFast = avg !== null && avg <= 15;
  const isModerate = avg !== null && avg > 15 && avg <= 45;
  const netTitle = network ? `${NETWORK_NAME[network] ?? network.toUpperCase()} Delivery` : "Live Delivery Progress";

  const headline =
    avg === null
      ? "No recent confirmed deliveries in the last 48 hours"
      : isFast
        ? `${network ? `${NETWORK_NAME[network] ?? network} delivering` : "Delivering"} fast — avg ${fmtDuration(avg)}`
        : isModerate
          ? `Steady delivery — avg ${fmtDuration(avg)}`
          : `Delivery queue slower than usual — avg ${fmtDuration(avg)}`;

  const toneWrap =
    avg === null
      ? "bg-slate-50 border-slate-200 dark:bg-slate-900/40 dark:border-slate-800"
      : isFast
        ? "bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/60"
        : isModerate
          ? "bg-blue-50/70 border-blue-200 dark:bg-blue-950/30 dark:border-blue-900/60"
          : "bg-amber-50/70 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900/60";

  const headlineTone =
    avg === null
      ? "text-slate-700 dark:text-slate-300"
      : isFast
        ? "text-emerald-800 dark:text-emerald-300"
        : isModerate
          ? "text-blue-800 dark:text-blue-300"
          : "text-amber-800 dark:text-amber-300";

  return (
    <div className={`rounded-2xl border p-4 sm:p-5 transition-colors ${toneWrap}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-white/80 dark:bg-black/20 flex items-center justify-center shrink-0 shadow-xs">
            {isFast ? (
              <Zap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            )}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {netTitle}
            </div>
            <div className={`text-sm font-bold truncate ${headlineTone}`}>
              {isLoading ? "Checking recent deliveries…" : headline}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label="Refresh delivery speed"
          className="p-2 rounded-xl bg-white/80 dark:bg-black/20 text-muted-foreground hover:text-foreground transition-colors shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
        </button>
      </div>

      {!isLoading && data && data.recent.length > 0 && (
        <div className={`grid gap-2 ${compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
          {data.recent.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-white/90 dark:bg-card/80 border border-black/5 dark:border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-xs font-bold text-foreground">
                    {item.bundleData} · {fmtDuration(item.durationMinutes)}
                  </span>
                  {item.network && !network && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${NETWORK_BADGE[item.network] ?? "bg-muted text-foreground"}`}>
                      {NETWORK_NAME[item.network] ?? item.network}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  Placed {fmtTime(item.placedAt)} → Delivered {fmtTime(item.deliveredAt)}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 font-mono text-[11px] font-bold shrink-0">
                #{item.id}
              </span>
            </div>
          ))}
        </div>
      )}

      {data?.checkedAt && (
        <div className="flex items-center gap-1.5 mt-3 text-[11px] text-muted-foreground">
          <Clock className="w-3 h-3" />
          <span>
            Last checked {new Date(data.checkedAt).toLocaleTimeString("en-GH", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true })}
            {data.sampleCount > 0 ? ` · Based on last ${data.sampleCount} delivered order${data.sampleCount !== 1 ? "s" : ""}` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
