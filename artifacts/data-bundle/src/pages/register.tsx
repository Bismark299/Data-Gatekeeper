import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { useRegister } from "@workspace/api-client-react";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wifi, Eye, EyeOff, UserPlus, Zap, Wallet, Store } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Valid email required"),
  phone: z.string().regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: z.string(),
}).refine(d => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function Register() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const registerMutation = useRegister();
  const [showPass, setShowPass] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = (data: RegisterForm) => {
    registerMutation.mutate(
      { data: { name: data.name, email: data.email, password: data.password, phone: data.phone } },
      {
        onSuccess: (res) => {
          queryClient.setQueryData(getGetMeQueryKey(), res.user);
          void queryClient.invalidateQueries();
          toast({ title: "Account created!", description: "Welcome to DataBundle." });
          setLocation("/dashboard");
        },
        onError: (err: unknown) => {
          const msg = (err as { data?: { error?: string } })?.data?.error ?? "Registration failed";
          toast({ title: "Error", description: msg, variant: "destructive" });
        },
      }
    );
  };

  return (
    <div className="min-h-screen bg-slate-100/80 dark:bg-background flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-border bg-card shadow-2xl">
        {/* Left Brand Showcase Panel */}
        <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-gradient-to-br from-[#0f1f3d] via-[#132952] to-[#0a1428] text-white p-8 flex-col justify-between">
          <div className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-amber-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -left-12 -bottom-16 h-52 w-52 rounded-full bg-emerald-400/15 blur-3xl" />

          <div className="relative space-y-6">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-md">
                <Wifi className="w-5 h-5" />
              </div>
              <span className="text-xl font-black tracking-tight">DataBundle</span>
            </div>

            <div className="space-y-3 pt-2">
              <h2 className="text-3xl font-black leading-tight tracking-tight">
                Start buying &amp; reselling data in minutes.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Create your free DataBundle account for instant wallet checkout, bulk ordering, and your own branded storefront.
              </p>
            </div>

            <div className="space-y-3 pt-2 text-xs text-slate-200">
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 flex items-start gap-3">
                <Wallet className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-white">Easy Wallet Funding</div>
                  <div className="text-slate-300 mt-0.5">Fund via Paystack or MoMo with your unique deposit reference.</div>
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 flex items-start gap-3">
                <Zap className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-white">All 4 Ghana Networks</div>
                  <div className="text-slate-300 mt-0.5">MTN, Telecel, AT iShare, and AT Big-Time under one roof.</div>
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 flex items-start gap-3">
                <Store className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-white">Branded Agent Store</div>
                  <div className="text-slate-300 mt-0.5">Set your own prices and withdraw profits straight to MoMo.</div>
                </div>
              </div>
            </div>
          </div>

          <div className="relative text-[11px] text-slate-400 pt-6 border-t border-white/10">
            Secured sessions · Real-time order tracking
          </div>
        </div>

        {/* Right Sign-Up Form */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <div className="flex lg:hidden items-center gap-2.5 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-[#0f1f3d] text-amber-400 flex items-center justify-center shadow-sm">
                <Wifi className="w-5 h-5" />
              </div>
              <span className="text-lg font-black tracking-tight text-foreground">DataBundle</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">Create account</h1>
            <p className="text-muted-foreground text-sm mt-1">Join DataBundle and stay connected</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input id="name" autoComplete="name" placeholder="Kwame Mensah" className="h-10 rounded-xl" {...register("name")} data-testid="input-name" />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email address</Label>
                <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" className="h-10 rounded-xl" {...register("email")} data-testid="input-email" />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone number</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="0XXXXXXXXX"
                  maxLength={10}
                  className="h-10 rounded-xl font-mono"
                  {...register("phone")}
                  onChange={(e) => {
                    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
                    register("phone").onChange(e);
                  }}
                  data-testid="input-phone"
                />
                {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPass ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Min. 6 characters"
                    className="h-10 rounded-xl pr-10"
                    {...register("password")}
                    data-testid="input-password"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => setShowPass(!showPass)}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Confirm password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repeat password"
                  className="h-10 rounded-xl"
                  {...register("confirmPassword")}
                  data-testid="input-confirm-password"
                />
                {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>}
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-11 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] text-white font-bold gap-2 mt-2 shadow-sm"
              disabled={registerMutation.isPending}
              data-testid="button-submit-register"
            >
              {registerMutation.isPending ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4 text-amber-400" />
              )}
              {registerMutation.isPending ? "Creating account..." : "Create Account"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Already have an account?{" "}
            <Link href="/login" className="text-primary font-bold hover:underline" data-testid="link-login">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
