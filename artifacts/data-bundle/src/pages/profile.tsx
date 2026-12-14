import { useState } from "react";
import { useGetMe, getGetMeQueryKey, useGetWalletBalance } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Navbar } from "@/components/Navbar";
import { AnnouncementBar, WhatsAppFloat } from "@/components/AnnouncementBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import {
  User, Lock, Save, Wallet, Copy, Check, ShieldCheck,
  Phone, Mail, Calendar, Sparkles, ArrowRight,
} from "lucide-react";

async function patchMe(body: Record<string, string>) {
  const res = await fetch("/api/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Failed to update profile");
  return data;
}

export default function Profile() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}

function getInitials(name?: string | null) {
  if (!name) return "DB";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ProfileContent() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const { data: wallet } = useGetWalletBalance();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingInfo, setSavingInfo] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = async () => {
    if (!user?.depositCode) return;
    await navigator.clipboard.writeText(user.depositCode);
    setCopiedCode(true);
    toast({ title: "Reference code copied" });
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleSaveInfo = async () => {
    if (!name.trim() && phone === "") return;
    setSavingInfo(true);
    try {
      const body: Record<string, string> = {};
      if (name.trim()) body.name = name.trim();
      if (phone !== "") body.phone = phone;
      await patchMe(body);
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({ title: "Profile updated" });
      setName("");
      setPhone("");
    } catch (e: unknown) {
      toast({ title: (e as Error).message, variant: "destructive" });
    } finally {
      setSavingInfo(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) return;
    if (newPassword !== confirmPassword) {
      toast({ title: "Passwords do not match", variant: "destructive" });
      return;
    }
    setSavingPassword(true);
    try {
      await patchMe({ currentPassword, newPassword });
      toast({ title: "Password updated successfully" });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (e: unknown) {
      toast({ title: (e as Error).message, variant: "destructive" });
    } finally {
      setSavingPassword(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50/70 dark:bg-background">
        <Navbar />
        <AnnouncementBar />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-5">
          <div className="h-44 rounded-3xl bg-muted animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="h-72 rounded-2xl bg-muted animate-pulse" />
            <div className="h-72 rounded-2xl bg-muted animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  const joinedLabel = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString("en-GH", { month: "short", year: "numeric" })
    : null;

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-background pb-16">
      <Navbar />
      <AnnouncementBar />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Account Identity Hero */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f1f3d] via-[#132952] to-[#0b172e] text-white shadow-lg">
          <div className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -left-10 -bottom-16 h-44 w-44 rounded-full bg-emerald-400/10 blur-3xl" />

          <div className="relative p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 font-black text-xl sm:text-2xl flex items-center justify-center shadow-md shrink-0">
                {getInitials(user?.name)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight truncate">{user?.name}</h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                    <ShieldCheck className="w-3 h-3" />
                    {user?.role ?? "user"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    {user?.email}
                  </span>
                  {user?.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {user.phone}
                    </span>
                  )}
                  {joinedLabel && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      Member since {joinedLabel}
                    </span>
                  )}
                </div>

                {user?.depositCode && (
                  <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5">
                    <span className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">Deposit Ref</span>
                    <span className="font-mono text-xs sm:text-sm font-black text-amber-300">{user.depositCode}</span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      {copiedCode ? <><Check className="w-3 h-3 text-emerald-300" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Wallet Balance Mini Card */}
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs p-4 min-w-[210px] shrink-0">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Wallet className="w-3.5 h-3.5 text-amber-300" />
                  Wallet Balance
                </span>
              </div>
              <div className="text-2xl font-black tracking-tight mt-1">
                GH₵{Number(wallet?.balance ?? 0).toFixed(2)}
              </div>
              <Link href="/wallet">
                <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer">
                  <Sparkles className="w-3.5 h-3.5" />
                  Top Up Wallet
                  <ArrowRight className="w-3 h-3" />
                </span>
              </Link>
            </div>
          </div>
        </section>

        {/* Two-column forms */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Personal Information */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-border flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                <User className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-bold text-foreground text-base">Personal Information</h2>
                <p className="text-xs text-muted-foreground">Update your display name or phone number</p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm p-4 bg-muted/40 border border-border/60 rounded-xl">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold mb-0.5">Current Name</div>
                  <div className="font-semibold text-foreground truncate">{user?.name}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold mb-0.5">Phone</div>
                  <div className="font-semibold text-foreground">{user?.phone ?? "Not set"}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold mb-0.5">Email Address</div>
                  <div className="font-semibold text-foreground truncate">{user?.email}</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>New Name</Label>
                <Input
                  placeholder={user?.name ?? "Enter your name"}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  data-testid="input-profile-name"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Phone Number</Label>
                <Input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder={user?.phone ?? "0244xxxxxx"}
                  value={phone}
                  onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  data-testid="input-profile-phone"
                />
              </div>
              <Button
                onClick={handleSaveInfo}
                disabled={savingInfo || (!name.trim() && phone === "")}
                className="w-full sm:w-auto gap-2 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] text-white font-bold"
                data-testid="button-save-profile"
              >
                <Save className="w-4 h-4" />
                {savingInfo ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>

          {/* Security & Password */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-border flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-bold text-foreground text-base">Security & Password</h2>
                <p className="text-xs text-muted-foreground">Keep your DataBundle account protected</p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <Label>Current Password</Label>
                <Input
                  type="password"
                  placeholder="Enter current password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  data-testid="input-current-password"
                />
              </div>
              <div className="space-y-1.5">
                <Label>New Password</Label>
                <Input
                  type="password"
                  placeholder="At least 6 characters"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  data-testid="input-new-password"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Confirm New Password</Label>
                <Input
                  type="password"
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  data-testid="input-confirm-password"
                />
              </div>
              <Button
                onClick={handleChangePassword}
                disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
                variant="outline"
                className="w-full sm:w-auto gap-2 rounded-xl font-bold"
                data-testid="button-change-password"
              >
                <Lock className="w-4 h-4" />
                {savingPassword ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <WhatsAppFloat />
    </div>
  );
}
