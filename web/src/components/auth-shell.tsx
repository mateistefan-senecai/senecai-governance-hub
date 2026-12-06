import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

// Frame of the public account pages (sign in, invitation, password reset): Actum's brand
// panel on the left, in the colours of the landing page, and the form on cream on the right.
// Below the lg breakpoint the brand panel shrinks to a header.

const POINTS = [
  "Every classification traced to its article",
  "Every report signed off by a named reviewer",
  "Each firm's data kept apart in the database",
];

export const AUTH_BUTTON =
  "rounded-lg bg-[#c9a227] px-4 py-2.5 text-[14px] font-semibold text-[#17160f] shadow-[0_8px_20px_-10px_rgba(138,106,31,0.7)] transition-colors hover:bg-[#d5aa4b] disabled:opacity-50";

function Lockup({ large = false }: { large?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-3.5 rounded focus-visible:outline-2 focus-visible:outline-[#d5aa4b]">
      <Image src="/images/senecai-mark.png" alt="" width={56} height={58} className={large ? "h-12 w-auto" : "h-9 w-auto"} priority />
      <span className="flex flex-col">
        <span className={`font-display font-bold leading-none tracking-[-0.03em] text-[#faf3e3] ${large ? "text-[34px]" : "text-[24px]"}`}>
          Actum <span className={`font-sans font-medium tracking-normal text-[#faf3e3]/60 ${large ? "text-[15px]" : "text-[12.5px]"}`}>by SenecAI</span>
        </span>
        <span className={`mt-1.5 font-semibold text-[#d5aa4b] ${large ? "text-[14px]" : "text-[12px]"}`}>Your AI Act Compliance Workspace</span>
      </span>
    </Link>
  );
}

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen flex-1 grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-1">
      <aside className="relative overflow-hidden bg-[#17160f] px-6 py-6 sm:px-10 lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-32 h-[520px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(213,170,75,0.16),transparent)]" />
        <div className="relative lg:hidden"><Lockup /></div>
        <div className="relative hidden lg:block"><Lockup large /></div>
        <div className="relative hidden lg:block">
          <p className="font-display text-[40px] font-bold leading-[1.05] tracking-[-0.035em] text-[#faf3e3]">
            AI Act compliance, <em className="not-italic text-[#d5aa4b]">reviewed</em> and on record.
          </p>
          <ul className="mt-8 space-y-3.5">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[15px] text-[#faf3e3]/75">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d5aa4b]" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative hidden text-[12.5px] text-[#faf3e3]/45 lg:block">
          © 2026 SenecAI Compliance S.R.L. ·{" "}
          <Link href="/" className="hover:text-[#d5aa4b]">actum.senecai.eu</Link>
        </p>
      </aside>
      <main className="flex items-center justify-center bg-[#faf3e3] px-4 py-12 sm:px-8">
        <div className="w-full max-w-[400px]">
          <h1 className="font-display text-[32px] font-bold leading-tight tracking-[-0.03em] text-[#201e1d]">{title}</h1>
          {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-[#4a453e]">{subtitle}</p>}
          <div className="mt-7 rounded-2xl border border-[#ebe1c8] bg-white p-6 shadow-[0_24px_60px_-30px_rgba(23,22,15,0.35)] sm:p-7">{children}</div>
          {footer && <div className="mt-6 text-center text-[13.5px] text-[#4a453e]">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
