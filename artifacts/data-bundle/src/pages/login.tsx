import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wifi, Eye, EyeOff, LogIn, Zap, ShieldCheck, Store } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const WA_CHANNEL = "https://whatsapp.com/channel/0029Vb8GspW4CrfcOKiWBX1u";

const loginSchema = z.object({
  email: z.string().email("Valid email required"),
  password: z.string().min(1, "Password required"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const loginMutation = useLogin();
  const [showPass, setShowPass] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = (data: LoginForm) => {
    loginMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          queryClient.setQueryData(getGetMeQueryKey(), res.user);
          void queryClient.invalidateQueries();
          toast({ title: "Welcome back!", description: `Logged in as ${res.user.name}` });
          if (res.user.role === "admin") {
            setLocation("/admin");
          } else {
            setLocation("/dashboard");
          }
        },
        onError: () => {
          toast({ title: "Login failed", description: "Invalid email or password", variant: "destructive" });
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
                Fast Ghana data bundles, built for everyday speed.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Top up your wallet, send single or bulk data orders across every major network, and run your own branded storefront.
              </p>
            </div>

            {/* Network Pills */}
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                { label: "MTN", dot: "bg-[#FACC15]" },
                { label: "Telecel", dot: "bg-[#EF4444]" },
                { label: "AT iShare", dot: "bg-[#3B82F6]" },
                { label: "AT Big-Time", dot: "bg-[#22C55E]" },
              ].map((n) => (
                <span
                  key={n.label}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-bold text-white"
                >
                  <span className={`w-2 h-2 rounded-full ${n.dot}`} />
                  {n.label}
                </span>
              ))}
            </div>
          </div>

          <div className="relative space-y-3 pt-8 border-t border-white/10 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Automated delivery with live order tracking</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Instant Paystack &amp; MoMo wallet top-ups</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Store className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Launch your own agent store in seconds</span>
            </div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          <div className="mb-7">
            <div className="flex lg:hidden items-center gap-2.5 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-[#0f1f3d] text-amber-400 flex items-center justify-center shadow-sm">
                <Wifi className="w-5 h-5" />
              </div>
              <span className="text-lg font-black tracking-tight text-foreground">DataBundle</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">Welcome back</h1>
            <p className="text-muted-foreground text-sm mt-1">Sign in to your DataBundle account to continue</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11 rounded-xl"
                {...register("email")}
                data-testid="input-email"
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="h-11 rounded-xl pr-10"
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

            <Button
              type="submit"
              className="w-full h-11 rounded-xl bg-[#0f1f3d] hover:bg-[#162b52] text-white font-bold gap-2 shadow-sm"
              disabled={loginMutation.isPending}
              data-testid="button-submit-login"
            >
              {loginMutation.isPending ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <LogIn className="w-4 h-4 text-amber-400" />
              )}
              {loginMutation.isPending ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Don't have an account?{" "}
            <Link href="/register" className="text-primary font-bold hover:underline" data-testid="link-register">
              Create one
            </Link>
          </p>

          <div className="mt-5 pt-5 border-t border-border">
            <a
              href={WA_CHANNEL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2.5 w-full py-2.5 rounded-xl bg-[#25D366]/10 hover:bg-[#25D366]/20 transition-colors text-[#128C4A] dark:text-[#4ade80] font-semibold text-sm"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              Join our WhatsApp Channel
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
