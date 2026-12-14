import { useState } from "react";
import { Megaphone, X, MessageCircle, ArrowUpRight } from "lucide-react";

const WA_CHANNEL = "https://whatsapp.com/channel/0029Vb8GspW4CrfcOKiWBX1u";
const DISMISS_KEY = "databundle_announcement_dismissed_v1";

export function AnnouncementBar() {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="bg-[#0f1f3d] text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-amber-400/15 text-amber-400 flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-white truncate">
              Instant reseller updates &amp; live network alerts
            </p>
            <p className="text-[11px] text-slate-300 hidden sm:block">
              Follow our official WhatsApp Channel for price updates, promos, and delivery notices.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={WA_CHANNEL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#0f1f3d] hover:bg-amber-300 px-3.5 py-1.5 text-xs font-bold transition-colors shadow-sm"
          >
            Join channel
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss announcement"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function WhatsAppFloat() {
  return (
    <a
      href={WA_CHANNEL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Join our WhatsApp Channel"
      className="fixed bottom-5 left-5 z-40 group flex items-center gap-2.5 rounded-full bg-[#25D366] text-white pl-3.5 pr-4 py-2.5 shadow-lg shadow-[#25D366]/30 hover:bg-[#20bd5a] hover:scale-105 active:scale-95 transition-all"
    >
      <span className="relative flex h-6 w-6 items-center justify-center">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white/40 opacity-75" />
        <MessageCircle className="relative w-5 h-5 fill-current" />
      </span>
      <span className="text-xs font-bold tracking-tight hidden sm:inline">WhatsApp Channel</span>
    </a>
  );
}
