import type { AiSystem } from "@/generated/prisma/client";
import type { Question } from "@/lib/content/types";
import { AUTONOMY_LABEL, ORIGIN_FORM_LABEL, STAGE_LABEL, USED_BY_LABEL, USE_TYPE_LABEL } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import type { SystemDraft } from "@/lib/prefill/draft";

/** What the form shows: a saved system, or values proposed by the pre-fill. */
export type FormValues = { [K in keyof SystemDraft]?: SystemDraft[K] | null } & { ownerName?: string; ownerRole?: string | null };

const input = "w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[13px] text-ink";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">{label}</span>
      {hint && <span className="block text-[12px] text-muted">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

function Choice({
  name,
  options,
  value,
  required = true,
  stacked,
}: {
  name: string;
  options: Record<string, string>;
  value?: string | null;
  required?: boolean;
  /** One option per line, for long labels. */
  stacked?: boolean;
}) {
  return (
    <span className={stacked ? "flex flex-col gap-1.5" : "flex flex-wrap gap-x-5 gap-y-1.5"}>
      {Object.entries(options).map(([v, label]) => (
        <span key={v} className="flex items-start gap-1.5 text-[13px] text-body">
          <input type="radio" id={`${name}-${v}`} name={name} value={v} defaultChecked={value === v} required={required} className="mt-0.5 accent-[var(--color-gold)]" />
          <label htmlFor={`${name}-${v}`}>{label}</label>
        </span>
      ))}
    </span>
  );
}

/** A labelled group of tick boxes (a label cannot wrap several inputs). */
function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="block">
      <legend className="font-narrow text-[10.5px] font-semibold uppercase tracking-micro-wide text-label">{label}</legend>
      {hint && <span className="block text-[12px] text-muted">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </fieldset>
  );
}

/** Tick boxes from the content library's fact questions (the classification reads them, step 2) or from a label list. */
function Ticks({ question, options, name, checked }: { question?: Question; options?: Record<string, string>; name: string; checked: string[] }) {
  const list = question ? question.options! : Object.entries(options ?? {}).map(([id, label]) => ({ id, label }));
  return (
    <span className="flex flex-wrap gap-2">
      {list.map((o) => (
        <label
          key={o.id}
          className="flex cursor-pointer items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 text-[12.5px] text-body transition-colors hover:border-gold has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-panel"
        >
          <input type="checkbox" name={name} value={o.id} defaultChecked={checked.includes(o.id)} className="sr-only" />
          {o.label}
        </label>
      ))}
    </span>
  );
}

/** Free text for an "other" tick. */
function OtherText({ name, value, placeholder }: { name: string; value?: string | null; placeholder: string }) {
  return (
    <label className="mt-3 block">
      <span className="block text-[12px] text-muted">If you ticked &ldquo;Someone else&rdquo; or &ldquo;Something else&rdquo;, describe it</span>
      <input name={name} defaultValue={value ?? ""} maxLength={300} placeholder={placeholder} className={`mt-1.5 ${input}`} />
    </label>
  );
}

export type FactQuestions = { areas: Question; affectedGroups: Question; capabilities: Question };

/** Inventory record fields (spec §4, step 1), shared by "add" and "edit". */
export function SystemForm({
  action,
  system,
  submitLabel,
  cancelHref,
  facts,
  suggestedAreas = [],
  prefill,
  allowIncomplete = false,
  copiedFrom,
}: {
  action: (form: FormData) => void | Promise<void>;
  system?: AiSystem;
  submitLabel: string;
  cancelHref: string;
  facts: FactQuestions;
  /** Pre-ticked areas for a new system, from the client's sector. */
  suggestedAreas?: string[];
  /** Values for a new system: proposed by the optional pre-fill, or copied from another system. The person checks them before saving. */
  prefill?: FormValues;
  /** Offer "Save as incomplete": for a new system, or one not classified yet. */
  allowIncomplete?: boolean;
  /** The system this new one is copied from (recorded in the audit trail). */
  copiedFrom?: string;
}) {
  const v: FormValues | undefined = system ?? prefill;
  return (
    <form action={action} className="max-w-3xl space-y-6">
      {copiedFrom && <input type="hidden" name="copiedFrom" value={copiedFrom} />}
      <details className="group rounded-xl border border-gold/30 bg-gold-tint/60 px-5 py-4 text-[13px] leading-relaxed text-body">
        <summary className="cursor-pointer list-none font-semibold text-ink">
          What counts as an AI system? <span className="font-normal text-gold-hover group-open:hidden">Read the short explanation →</span>
        </summary>
        <p className="mt-2">
          In the AI Act, an <strong>AI system</strong> is software that, from the input it receives, works out by itself how to produce
          outputs such as predictions, content, recommendations or decisions, with some degree of autonomy (Art. 3(1)). Fixed rules
          written by people (&ldquo;if the amount is over 1,000, ask for approval&rdquo;) are not AI.
        </p>
        <p className="mt-2">
          Typical examples: a chatbot or assistant; a tool that scores, ranks or screens people; a recommendation engine; a product you
          built on GPT, Claude or another model through its API; image, voice or text generation; fraud or anomaly detection. List each
          product or tool separately, even when several run on the same model.
        </p>
      </details>

      <section className="space-y-4 rounded-xl border border-hairline bg-surface p-6 shadow-sm">
        <h2 className="text-[15px] font-semibold text-ink">What it is</h2>
        <Field label="Name">
          <input name="name" required defaultValue={v?.name ?? ""} className={input} placeholder="e.g. Credit Scoring Engine" />
        </Field>
        <Field label="Intended purpose" hint="What the system is used for, in one or two sentences. This drives the classification.">
          <textarea name="purpose" required rows={2} defaultValue={v?.purpose ?? ""} className={input} />
        </Field>
        <Field
          label="How it works, technically"
          hint="In your own words: the model or technique, what goes in, what comes out, and where it runs. A few lines are enough."
        >
          <textarea
            name="description"
            required
            rows={3}
            defaultValue={v?.description ?? ""}
            className={input}
            placeholder="e.g. A web app that sends the teacher's notes to Claude through the API and returns a draft report the teacher edits."
          />
        </Field>
        <Field label="Link to the product or its documentation" hint="If there is one: a product page, a demo or public documentation.">
          <input name="productUrl" type="url" defaultValue={v?.productUrl ?? ""} className={input} placeholder="https://" />
        </Field>
        <Field label="Origin" hint="If you built your product on someone else's model, choose the second option: the company is still the provider of the system it offers.">
          <Choice name="origin" options={ORIGIN_FORM_LABEL} value={v?.origin} stacked />
        </Field>
        <Field label="Supplier" hint="For the second and third options: who supplies the model or the system. The vendor register lists what to request from them.">
          <input name="supplier" defaultValue={v?.supplier ?? ""} className={input} placeholder="e.g. Anthropic (Claude), OpenAI (GPT-4o)" />
        </Field>
      </section>

      <section className="space-y-4 rounded-xl border border-hairline bg-surface p-6 shadow-sm">
        <h2 className="text-[15px] font-semibold text-ink">Who and where</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Accountable owner">
            <input name="ownerName" required defaultValue={v?.ownerName} className={input} placeholder="Full name" />
          </Field>
          <Field label="Owner's role">
            <input name="ownerRole" defaultValue={v?.ownerRole ?? ""} className={input} placeholder="e.g. Head of Credit Risk" />
          </Field>
        </div>
        <Field label="Where it is deployed" hint="Departments, channels, countries.">
          <input name="deploymentContext" required defaultValue={v?.deploymentContext ?? ""} className={input} />
        </Field>
        <Field label="Use" hint="Together with the origin, this decides the company's role (provider or deployer).">
          <Choice name="useType" options={USE_TYPE_LABEL} value={v?.useType} />
        </Field>
        <Group label="Who uses it" hint="The people who work with the system or its output.">
          <Ticks options={USED_BY_LABEL} name="usedBy" checked={v?.usedBy ?? []} />
          <OtherText name="usedByOther" value={v?.usedByOther} placeholder="e.g. school principals, call-centre agents" />
        </Group>
      </section>

      <section className="space-y-5 rounded-xl border border-hairline bg-surface p-6 shadow-sm">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Where and on whom it is used</h2>
          <p className="text-[12.5px] text-muted">The classification reads these and does not ask them again. Tick all that apply.</p>
        </div>
        <Group label="Area of use" hint={system ? undefined : prefill?.areas ? "Proposed from the material you gave." : suggestedAreas.length ? "Pre-filled from the client's sectors." : undefined}>
          <Ticks question={facts.areas} name="areas" checked={v?.areas ?? suggestedAreas} />
        </Group>
        <Group label="Who is affected by it" hint="The people the system's output is about, or who are exposed to it.">
          <Ticks question={facts.affectedGroups} name="affectedGroups" checked={v?.affectedGroups ?? []} />
          <OtherText name="affectedOther" value={v?.affectedOther} placeholder="e.g. parents of students, suppliers" />
        </Group>
        <Field label="Who is affected, in a sentence" hint="Who the system's output is about, and roughly how many people.">
          <input
            name="affectedPersons"
            required
            defaultValue={v?.affectedPersons ?? ""}
            className={input}
            placeholder="e.g. about 2,000 students a year in 40 schools"
          />
        </Field>
        <Group label="What the system does">
          <Ticks question={facts.capabilities} name="capabilities" checked={v?.capabilities ?? []} />
          <OtherText name="capabilitiesOther" value={v?.capabilitiesOther} placeholder="e.g. optimises delivery routes, translates documents" />
        </Group>
      </section>

      <section className="space-y-4 rounded-xl border border-hairline bg-surface p-6 shadow-sm">
        <h2 className="text-[15px] font-semibold text-ink">Data and autonomy</h2>
        <Field label="Data used" hint="Comma-separated, e.g. CVs, transaction data, camera images, teachers' notes.">
          <input name="dataCategories" defaultValue={v?.dataCategories?.join(", ")} className={input} />
        </Field>
        <Field label="Autonomy">
          <Choice name="autonomy" options={AUTONOMY_LABEL} value={v?.autonomy} />
        </Field>
        <Field label="Stage">
          <Choice name="stage" options={STAGE_LABEL} value={v?.stage} />
        </Field>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" name="intent" value="complete">
          {submitLabel}
        </Button>
        {allowIncomplete && (
          <Button name="intent" value="incomplete" formNoValidate>
            Save as incomplete
          </Button>
        )}
        <Button href={cancelHref}>Cancel</Button>
      </div>
      {allowIncomplete && (
        <p className="-mt-3 max-w-[62ch] text-[12px] leading-relaxed text-muted">
          Don&rsquo;t have every answer yet? Save with just the name and finish later. An incomplete system can&rsquo;t be classified, and
          the inventory PDF lists it as incomplete.
        </p>
      )}
    </form>
  );
}
