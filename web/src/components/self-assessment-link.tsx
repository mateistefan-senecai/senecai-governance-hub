/**
 * Downloads the self-assessment PDF (the gap assessment as it stands now,
 * marked "not reviewed"). A plain link, not next/link: the route renders a
 * PDF and writes to the audit log, so it must never be prefetched.
 */
export function SelfAssessmentLink({ clientId, variant = "gold", label = "Download self-assessment PDF" }: { clientId: string; variant?: "gold" | "ghost"; label?: string }) {
  const classes =
    variant === "gold"
      ? "border-transparent bg-gold text-white shadow-md hover:bg-gold-hover hover:shadow-lg"
      : "border-ink/15 bg-white/60 text-ink hover:border-ink/40 hover:bg-white";
  return (
    <a
      href={`/clients/${clientId}/documents/self-assessment`}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] border px-4 py-2 text-[12.5px] font-semibold transition-colors ${classes}`}
    >
      {label} ↓
    </a>
  );
}
