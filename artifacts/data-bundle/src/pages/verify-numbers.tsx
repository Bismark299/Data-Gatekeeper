import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navbar } from "@/components/Navbar";
import { AnnouncementBar, WhatsAppFloat } from "@/components/AnnouncementBar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/AuthContext";
import { BadgeCheck, Upload, ClipboardList, Phone, Clock3, Check, X, ArrowUpRight, FileSpreadsheet, LoaderCircle } from "lucide-react";

type Verification = {
  id: number;
  agentId: number;
  agentName: string;
  phoneNumber: string;
  status: "pending" | "verified" | "rejected";
  submittedAt: string;
  note?: string | null;
};

const fmtDate = (date: string) => new Date(date).toLocaleString("en-GH", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const statusTone: Record<Verification["status"], string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  verified: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  rejected: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300",
};
const normalizeNumbers = (value: string) => [...new Set(value
  .split(/[\n,;\t]+/)
  .map(item => item.replace(/\D/g, ""))
  .filter(number => /^\d{10,15}$/.test(number)))];

export default function VerifyNumbersPage() {
  const { user } = useAuth();
  const [input, setInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading, isError, refetch } = useQuery<Verification[]>({
    queryKey: ["number-verifications", "my"],
    queryFn: async () => {
      const res = await fetch("/api/number-verifications/my", { credentials: "include" });
      if (!res.ok) throw new Error("Could not load your submissions.");
      const result = await res.json();
      return result.submissions.map((row: any) => ({
        ...row, agentId: row.userId, agentName: user?.name, submittedAt: row.createdAt, note: row.adminNote,
      })) as Verification[];
    },
  });
  const numbers = useMemo(() => normalizeNumbers(input), [input]);
  const counts = useMemo(() => ({
    pending: data?.filter(item => item.status === "pending").length ?? 0,
    verified: data?.filter(item => item.status === "verified").length ?? 0,
    rejected: data?.filter(item => item.status === "rejected").length ?? 0,
  }), [data]);

  const onFile = async (file?: File) => {
    if (!file) return;
    setSelectedFile(file);
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (extension === "csv" || extension === "tsv" || file.type.startsWith("text/")) {
      try {
        const text = await file.text();
        const found = normalizeNumbers(text).filter(token => /\d/.test(token));
        if (found.length) setInput(previous => [previous.trim(), found.join("\n")].filter(Boolean).join("\n"));
        else toast({ title: "No numbers found", description: "Check the file and paste numbers into the list." });
      } catch {
        toast({ title: "Could not read this file", variant: "destructive" });
      }
    } else if (extension === "xlsx" || extension === "xls") {
      try {
        const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const values = workbook.SheetNames.flatMap(name =>
          XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, raw: false }).flat()
        );
        const found = [...new Set(values.flatMap(value => {
          const text = String(value ?? "");
          return (text.match(/(?:\+?\d[\d\s().-]{8,}\d)/g) ?? [])
            .map(candidate => candidate.replace(/\D/g, ""))
            .filter(candidate => /^\d{10,15}$/.test(candidate));
        }))];
        if (found.length) {
          setInput(previous => [previous.trim(), found.join("\n")].filter(Boolean).join("\n"));
          toast({ title: `${found.length} phone numbers imported`, description: "Review the list before submitting." });
        } else toast({ title: "No phone numbers found", description: "The workbook did not contain cells with 10–15 digit numbers." });
      } catch {
        toast({ title: "Could not read workbook", description: "Try saving it as .xlsx or .csv.", variant: "destructive" });
      }
    } else {
      toast({ title: "Unsupported file", description: "Choose an Excel workbook, CSV or TSV file.", variant: "destructive" });
    }
  };

  const submit = async () => {
    if (!numbers.length || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/number-verifications", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numbers }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || "Submission failed. Please try again.");
      const submittedCount = result.submissions?.length ?? numbers.length;
      toast({ title: `${submittedCount} number${submittedCount === 1 ? "" : "s"} sent for review` });
      setInput("");
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await queryClient.invalidateQueries({ queryKey: ["number-verifications", "my"] });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Submission failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50/70 dark:bg-background text-foreground pb-16">
      <Navbar />
      <AnnouncementBar />
      <main className="mx-auto max-w-6xl px-4 pb-12 pt-6 sm:px-6 lg:px-8 space-y-6">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f1f3d] via-[#132952] to-[#0b172e] text-white p-6 sm:p-7 shadow-lg">
          <div className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-emerald-400/15 blur-3xl" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[.15em] text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> Agent workspace
              </div>
              <h1 className="font-black tracking-tight text-2xl sm:text-3xl">Number Verification</h1>
              <p className="mt-1.5 max-w-xl text-xs sm:text-sm text-slate-300">
                Send customer numbers to the team for a quick check. Every request stays tracked here with its latest status.
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 backdrop-blur-xs px-4 py-3 shrink-0">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-slate-950 font-black">
                {user?.name?.charAt(0)?.toUpperCase() ?? "A"}
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">Submitting as</p>
                <p className="text-sm font-bold text-white">{user?.name ?? "Agent"}</p>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex items-start justify-between border-b border-border px-5 py-4 sm:px-6">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <Phone className="h-4 w-4 text-primary" /> New Request
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">Add one number per line, or separate with commas.</p>
              </div>
              <div className="rounded-lg bg-muted px-2.5 py-1 font-mono text-xs font-bold text-foreground">GH · {numbers.length}</div>
            </div>
            <div className="p-5 sm:p-6">
              <label htmlFor="number-list" className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted-foreground">Phone numbers</label>
              <textarea
                id="number-list"
                value={input}
                onChange={event => setInput(event.target.value)}
                placeholder={"024 123 4567\n055 987 6543"}
                rows={7}
                className="w-full resize-y rounded-xl border border-border bg-muted/40 px-4 py-3 font-mono text-sm leading-7 text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                aria-describedby="number-help"
              />
              <div id="number-help" className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span>Numbers are sent securely to your admin team.</span>
                <span className="font-semibold text-foreground">{numbers.length} unique {numbers.length === 1 ? "number" : "numbers"}</span>
              </div>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.tsv" className="sr-only" aria-label="Choose Excel workbook or CSV file" onChange={event => void onFile(event.target.files?.[0])} />
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} className="h-11 justify-center gap-2 rounded-xl font-semibold">
                  <Upload className="h-4 w-4" /> Import workbook
                </Button>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={selectedFile?.name}>
                  {selectedFile ? `${selectedFile.name} · selected` : "Excel (.xlsx/.xls) or CSV supported"}
                </span>
                <Button type="button" disabled={numbers.length === 0 || submitting} onClick={() => void submit()} className="h-11 gap-2 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] px-5 text-white font-bold disabled:opacity-45">
                  {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowUpRight className="h-4 w-4 text-amber-400" />} Send for review
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-3 border-t border-border bg-muted/30 px-5 py-3.5 sm:px-6">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" />
              <p className="text-xs leading-5 text-muted-foreground">Excel workbooks and CSV/TSV files are parsed automatically — review the numbers above before submitting.</p>
            </div>
          </section>

          <aside className="rounded-2xl bg-gradient-to-br from-[#0f1f3d] to-[#162e5c] p-6 text-white sm:p-7 shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[.16em] text-amber-300">Your activity</div>
                  <div className="mt-1 text-sm text-slate-300">Live summary of your submissions.</div>
                </div>
                <ClipboardList className="h-5 w-5 text-amber-400" />
              </div>
              <div className="mt-7 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 text-center">
                  <p className="font-mono text-2xl font-black text-amber-300">{counts.pending}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">Pending</p>
                </div>
                <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 text-center">
                  <p className="font-mono text-2xl font-black text-emerald-300">{counts.verified}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">Verified</p>
                </div>
                <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 text-center">
                  <p className="font-mono text-2xl font-black text-rose-300">{counts.rejected}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">Rejected</p>
                </div>
              </div>
            </div>
            <div className="mt-7 border-t border-white/15 pt-5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Clock3 className="h-4 w-4" /> What happens next?
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-300">
                Your admin reviews each number. Once checked, the result and any note appear in your submission history below.
              </p>
            </div>
          </aside>
        </div>

        <section className="pt-2">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-muted-foreground">Record book</p>
              <h2 className="mt-0.5 text-xl font-black tracking-tight text-foreground">Submission History</h2>
            </div>
            <span className="font-mono text-xs text-muted-foreground">{data?.length ?? 0} records</span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            {isLoading ? (
              <div className="space-y-3 p-5" aria-label="Loading history">
                {[1, 2, 3].map(i => <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />)}
              </div>
            ) : isError ? (
              <div className="p-10 text-center">
                <p className="font-bold text-foreground">History did not load.</p>
                <p className="mt-1 text-sm text-muted-foreground">Check your connection, then try again.</p>
                <Button variant="outline" onClick={() => void refetch()} className="mt-4">Try again</Button>
              </div>
            ) : !data?.length ? (
              <div className="px-5 py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                  <BadgeCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-bold text-foreground">No requests yet</h3>
                <p className="mt-1 text-sm text-muted-foreground">Numbers you send for review will show up here.</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.map(item => (
                  <div key={item.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center sm:px-6 hover:bg-muted/30 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Phone className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-mono text-sm font-bold text-foreground">{item.phoneNumber}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">Request #{item.id}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{fmtDate(item.submittedAt)}</p>
                      {item.note && <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">{item.note}</p>}
                    </div>
                    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold capitalize ${statusTone[item.status]}`}>
                      {item.status === "verified" ? <Check className="h-3 w-3" /> : item.status === "rejected" ? <X className="h-3 w-3" /> : <Clock3 className="h-3 w-3" />}
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
      <WhatsAppFloat />
    </div>
  );
}
