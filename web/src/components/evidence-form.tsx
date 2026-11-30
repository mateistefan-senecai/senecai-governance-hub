"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

const LABEL = "block font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label";
const INPUT = "mt-1.5 block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[13px] text-ink";

const KINDS = [
  { value: "FILE", label: "Upload a file" },
  { value: "LINK", label: "Link to it" },
  { value: "NOTE", label: "Write a note" },
] as const;

/** Add a file, link or note against one of the expected evidence items. */
export function EvidenceForm({
  action,
  requirements,
  accept,
  initialRequirement,
}: {
  action: (form: FormData) => void | Promise<void>;
  requirements: string[];
  accept: string;
  initialRequirement?: string;
}) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("FILE");
  return (
    <form action={action} encType="multipart/form-data" className="space-y-3">
      <div>
        <label htmlFor="ev-req" className={LABEL}>Evidence for</label>
        <select id="ev-req" name="requirement" defaultValue={initialRequirement ?? requirements[0]} className={INPUT}>
          {requirements.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
          <option value="Other">Other evidence for this obligation</option>
        </select>
      </div>
      <fieldset>
        <legend className={LABEL}>How</legend>
        <div className="mt-1.5 inline-flex rounded-lg border border-hairline bg-panel p-0.5">
          {KINDS.map((k) => (
            <label
              key={k.value}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-[12.5px] font-semibold ${kind === k.value ? "bg-ink text-rail-text" : "text-ink"}`}
            >
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="sr-only" />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>
      {kind === "FILE" && (
        <div>
          <label htmlFor="ev-file" className={LABEL}>File</label>
          <input id="ev-file" name="file" type="file" required accept={accept} className="mt-1.5 block text-[13px]" />
          <p className="mt-1 text-[12px] text-muted">Up to 4 MB: PDF, Word, Excel, PowerPoint, images or text. For anything larger, add a link.</p>
        </div>
      )}
      {kind === "LINK" && (
        <div>
          <label htmlFor="ev-url" className={LABEL}>Web address</label>
          <input id="ev-url" name="url" type="url" required placeholder="https://…" className={INPUT} />
          <p className="mt-1 text-[12px] text-muted">Where the document is kept, e.g. your intranet or the vendor&rsquo;s portal. The reviewer needs access to it.</p>
        </div>
      )}
      {kind === "NOTE" && (
        <div>
          <label htmlFor="ev-note" className={LABEL}>Note</label>
          <textarea id="ev-note" name="note" required minLength={20} maxLength={4000} rows={4} className={INPUT} placeholder="How it is done in practice, who does it, since when…" />
        </div>
      )}
      <div>
        <label htmlFor="ev-title" className={LABEL}>Title {kind === "NOTE" ? "" : "(optional)"}</label>
        <input id="ev-title" name="title" maxLength={200} required={kind === "NOTE"} placeholder="e.g. AI literacy training deck, March 2026" className={INPUT} />
      </div>
      <Submit />
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="inline-flex items-center rounded-[10px] border border-transparent bg-gold px-4 py-2 text-[12.5px] font-semibold text-white shadow-sm hover:bg-gold-hover disabled:opacity-50"
    >
      {pending ? "Adding…" : "Add evidence"}
    </button>
  );
}
