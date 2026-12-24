"use client";

const input = "w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[13px] text-ink";
const label = "font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label";

/**
 * The material box shared by the pre-fills: a web address, pasted text or a
 * PDF, sent to the given server action. It only proposes; nothing is saved.
 */
export function PrefillPanel({
  action,
  pending,
  error,
  values,
  open,
  title,
  description,
  urlHint,
  button,
  pendingNote = "This can take up to a minute.",
  kicker = "Optional",
}: {
  action: (form: FormData) => void;
  pending: boolean;
  error?: string;
  values?: { url: string; notes: string };
  open: boolean;
  title: string;
  description: string;
  urlHint: string;
  button: string;
  pendingNote?: string;
  kicker?: string;
}) {
  return (
    <details open={open} className="group max-w-3xl rounded-xl border border-hairline bg-surface p-6 shadow-sm">
      <summary className="cursor-pointer list-none">
        <span className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-gold-hover">{kicker}</span>
        <span className="block text-[15px] font-semibold text-ink">
          {title} <span className="text-[12.5px] font-normal text-muted group-open:hidden">Show →</span>
        </span>
        <span className="block text-[12.5px] text-muted">{description}</span>
      </summary>
      <form action={action} className="mt-4 space-y-4">
        <label className="block">
          <span className={label}>Web address</span>
          <span className="block text-[12px] text-muted">{urlHint}</span>
          <input name="url" type="url" defaultValue={values?.url} placeholder="https://" className={`mt-1.5 ${input}`} />
        </label>
        <label className="block">
          <span className={label}>Or paste text</span>
          <span className="block text-[12px] text-muted">A product description, an internal note, a pitch deck&rsquo;s text.</span>
          <textarea name="notes" rows={3} defaultValue={values?.notes} maxLength={30000} className={`mt-1.5 ${input}`} />
        </label>
        <label className="block">
          <span className={label}>Or upload a PDF</span>
          <span className="block text-[12px] text-muted">Up to 4 MB, e.g. a company presentation or product sheet.</span>
          <input name="file" type="file" accept="application/pdf,.pdf" className="mt-1.5 block text-[12.5px] text-body" />
        </label>
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg border border-transparent bg-ink px-4 py-2 text-[12.5px] text-panel shadow-sm hover:bg-ink-hover disabled:opacity-60"
          >
            {pending ? "Reading the material…" : button}
          </button>
          {pending && <span className="text-[12px] text-muted">{pendingNote}</span>}
        </div>
        <p className="text-[11.5px] leading-relaxed text-muted">
          The material is sent to Claude (Anthropic) only to propose these answers, under terms that do not allow training on it. AI never
          decides a legal result: that is worked out from your answers by fixed rules.
        </p>
      </form>
    </details>
  );
}
