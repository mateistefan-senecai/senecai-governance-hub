"use client";

import { useActionState } from "react";
import type { ImportState } from "@/lib/actions/import";
import { missingSentence } from "@/lib/inventory-completeness";

const card = "max-w-4xl rounded-xl border border-hairline bg-surface p-6 shadow-sm";
const kicker = "font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide";

/**
 * Spreadsheet import (data entry, Dec 2026): download the template, upload it,
 * check the rows, import. Rows with missing fields are saved as incomplete.
 */
export function ImportSystemsForm({
  templateHref,
  previewAction,
  confirmAction,
}: {
  templateHref: string;
  previewAction: (prev: ImportState, form: FormData) => Promise<ImportState>;
  confirmAction: (form: FormData) => void | Promise<void>;
}) {
  const [state, read, pending] = useActionState(previewAction, {});
  const rows = state.rows ?? [];
  const complete = rows.filter((r) => !r.missing.length).length;

  return (
    <div className="space-y-6">
      <section className={card}>
        <p className={`${kicker} text-gold-hover`}>1 · Template</p>
        <h2 className="text-[15px] font-semibold text-ink">Download and fill in the template</h2>
        <p className="mt-1 max-w-[70ch] text-[12.5px] leading-relaxed text-muted">
          One row per AI system, with the same fields as the form. Only the name is required: rows with missing fields are saved as
          incomplete and finished later. The &ldquo;Options&rdquo; sheet lists the values the choice columns accept; for several values in one
          cell, separate them with a semicolon.
        </p>
        <a
          href={templateHref}
          className="mt-3 inline-flex rounded-[10px] border border-ink/15 bg-white/60 px-4 py-2 text-[12.5px] font-semibold text-ink hover:border-ink/40"
        >
          Download the template (.xlsx)
        </a>
      </section>

      <section className={card}>
        <p className={`${kicker} text-gold-hover`}>2 · Upload</p>
        <h2 className="text-[15px] font-semibold text-ink">Upload the filled-in file</h2>
        <form action={read} className="mt-3 flex flex-wrap items-center gap-3">
          <input
            name="file"
            type="file"
            required
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="block text-[12.5px] text-body"
          />
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg border border-transparent bg-ink px-4 py-2 text-[12.5px] text-panel shadow-sm hover:bg-ink-hover disabled:opacity-60"
          >
            {pending ? "Reading…" : "Read the file"}
          </button>
          <span className="text-[12px] text-muted">.xlsx or .csv, up to 2 MB and 200 systems. Nothing is saved yet.</span>
        </form>
        {state.error && (
          <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">
            {state.error}
          </p>
        )}
      </section>

      {rows.length > 0 && (
        <form key={state.runId} action={confirmAction} className={card}>
          <p className={`${kicker} text-gold-hover`}>3 · Check</p>
          <h2 className="text-[15px] font-semibold text-ink">
            {rows.length} system{rows.length === 1 ? "" : "s"} found in {state.fileName}
          </h2>
          <p role="status" className="mt-1 text-[12.5px] text-muted">
            {complete} complete, {rows.length - complete} to be saved as incomplete. Untick a row to leave it out.
          </p>
          {state.warning && <p className="mt-2 text-[12.5px] text-gold-deep">{state.warning}</p>}
          <input type="hidden" name="payload" value={JSON.stringify(rows.map((r) => r.input))} />
          <input type="hidden" name="fileName" value={state.fileName} />
          <div className="mt-4 overflow-hidden rounded-lg border border-hairline">
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-panel">
                <tr className={`${kicker} text-label`}>
                  <th className="w-10 px-3 py-2">Import</th>
                  <th className="w-12 px-2 py-2">Row</th>
                  <th className="px-3 py-2">AI system</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-light">
                {rows.map((r, i) => (
                  <tr key={i} className="align-top">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        name="include"
                        value={i}
                        defaultChecked={!r.duplicate}
                        aria-label={`Import ${r.input.name}`}
                        className="accent-[var(--color-gold)]"
                      />
                    </td>
                    <td className="px-2 py-2.5 tabular-nums text-muted">{r.line}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-ink">{r.input.name}</p>
                      {r.input.purpose && <p className="line-clamp-2 text-[12px] text-muted">{r.input.purpose}</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.missing.length ? (
                        <p className="text-gold-deep">
                          <span className="font-semibold">Incomplete</span>: {missingSentence(r.missing)} missing
                        </p>
                      ) : (
                        <p className="font-semibold text-ink">Complete</p>
                      )}
                      {r.duplicate && <p className="text-[12px] text-gold-deep">A system with this name already exists: unticked.</p>}
                      {r.issues.map((x, j) => (
                        <p key={j} className="text-[12px] text-muted">
                          {x}
                        </p>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="rounded-[10px] border border-transparent bg-ink px-4 py-2 text-[12.5px] font-semibold text-rail-text shadow-sm hover:bg-ink-hover">
              Import the ticked systems
            </button>
            <span className="text-[12px] text-muted">Each system is then classified on its own, from its record.</span>
          </div>
        </form>
      )}
    </div>
  );
}
