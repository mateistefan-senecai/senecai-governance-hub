"use client";

import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/home";
  const resetDone = searchParams.get("reset") === "done";
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const formData = new FormData(e.currentTarget);
    const result = await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirect: false,
    });
    setLoading(false);
    if (result?.error) {
      setError("Invalid email or password.");
      return;
    }
    window.location.href = callbackUrl;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="email" className="block font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="mt-1.5 block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[14px] text-ink"
        />
      </div>
      <div>
        <label htmlFor="password" className="block font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="mt-1.5 block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[14px] text-ink"
        />
      </div>
      {resetDone && !error && (
        <p role="status" className="text-[13px] text-ink">
          Your password was changed. Sign in with the new one.
        </p>
      )}
      {error && <p className="text-[13px] text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-lg bg-[#c9a227] px-4 py-2.5 text-[14px] font-semibold text-[#17160f] shadow-[0_8px_20px_-10px_rgba(138,106,31,0.7)] transition-colors hover:bg-[#d5aa4b] disabled:opacity-50"
      >
        {loading ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-[12.5px]">
        <Link href="/forgot-password" className="text-muted underline-offset-2 hover:text-ink hover:underline">
          Forgot your password?
        </Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back. Use the email your workspace invited."
      footer={
        <>
          New to Actum?{" "}
          <Link href="/request-demo" className="font-semibold text-[#8a6a1f] underline-offset-2 hover:underline">
            Request a demo
          </Link>
        </>
      }
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
