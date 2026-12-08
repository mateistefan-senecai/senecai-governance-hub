"use client";

import { useActionState, useState, type ReactNode } from "react";
import { submitQuestionnaire, type QuestionnaireState } from "@/lib/actions/feedback";
import { CONSULTANT_MODES, INPUT_METHODS, QUESTIONNAIRE } from "@/lib/feedback-questionnaire";

const LABEL = "block text-[12.5px] font-bold text-[#3F3B34]";
const INPUT =
  "mt-1.5 block w-full rounded-xl border border-[#D8CDB4] bg-white px-3.5 py-2.5 text-[15px] text-[#1C1A17] outline-none focus:border-[#A67C1A] focus:ring-[3px] focus:ring-[#F2E6C8]";
const OPTION =
  "flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#D8CDB4] bg-white px-3.5 py-2.5 text-[14.5px] leading-[1.45] has-[:checked]:border-[#A67C1A] has-[:checked]:bg-[#F7EEDA]";
const OPTIONAL = <span className="font-semibold text-[#8A8378]">(opțional)</span>;

const Q = Object.fromEntries(QUESTIONNAIRE.map((q) => [q.key, q.question])) as Record<(typeof QUESTIONNAIRE)[number]["key"], string>;

function Question({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className={n === 1 ? "" : "border-t border-[#EBE3D2] pt-6"}>
      <h2 className="flex gap-3 text-[16.5px] font-bold leading-[1.4] tracking-[-0.01em] text-[#1C1A17]">
        <span className="mt-[1px] inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F2E6C8] text-[12.5px] font-extrabold text-[#8A6512]">
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-3 space-y-3 sm:pl-9">{children}</div>
    </section>
  );
}

function Area({ name, value, label, placeholder, rows = 3 }: { name: string; value?: string; label?: ReactNode; placeholder?: string; rows?: number }) {
  return (
    <div>
      {label && <label htmlFor={name} className={LABEL}>{label}</label>}
      <textarea
        id={name}
        name={name}
        rows={rows}
        maxLength={2000}
        defaultValue={value}
        placeholder={placeholder}
        aria-label={label ? undefined : Q[name as keyof typeof Q]}
        className={INPUT}
      />
    </div>
  );
}

function Choices({ name, options, value }: { name: string; options: readonly string[]; value?: string }) {
  return (
    <fieldset>
      <legend className="sr-only">{Q[name as keyof typeof Q]}</legend>
      <div className="grid gap-2">
        {options.map((o) => (
          <label key={o} className={OPTION}>
            <input type="radio" name={name} value={o} defaultChecked={value === o} className="mt-[5px] accent-[#A67C1A]" />
            {o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FeedbackQuestionnaireForm() {
  const [state, action, pending] = useActionState<QuestionnaireState, FormData>(submitQuestionnaire, { ok: false });
  // Set once on mount: the server rejects forms sent faster than a person can type.
  const [renderedAt] = useState(() => Date.now());
  const v = state.values ?? {};

  if (state.ok) {
    return (
      <div role="status" className="rounded-2xl border border-[#EBE3D2] bg-[#FFFDF8] p-8 text-center">
        <p className="text-[11px] font-bold tracking-[0.2em] text-[#A67C1A]">RĂSPUNSURI TRIMISE</p>
        <h2 className="mt-3 text-[24px] font-extrabold tracking-[-0.02em]">Mulțumim pentru feedback!</h2>
        <p className="mx-auto mt-3 max-w-[44ch] text-[15px] leading-[1.55] text-[#7C766B]">
          Răspunsurile tale ne ajută să decidem ce construim mai departe în Actum.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-6 rounded-2xl border border-[#EBE3D2] bg-[#FFFDF8] p-6 sm:p-8">
      <input type="hidden" name="renderedAt" value={renderedAt} />
      {/* Honeypot: hidden from people and screen readers, filled in by bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Question n={1} title={Q.overall}>
        <Area name="overall" value={v.overall} rows={4} />
      </Question>

      <Question n={2} title={Q.wouldUse}>
        <Area name="wouldUse" value={v.wouldUse} />
      </Question>

      <Question n={3} title="Care a fost cea mai utilă funcționalitate? Dar cea mai puțin utilă?">
        <div className="grid gap-4 sm:grid-cols-2">
          <Area name="mostUseful" value={v.mostUseful} label="Cea mai utilă" />
          <Area name="leastUseful" value={v.leastUseful} label="Cea mai puțin utilă" />
        </div>
      </Question>

      <Question n={4} title={Q.reports}>
        <Area name="reports" value={v.reports} />
      </Question>

      <Question n={5} title={Q.streamline}>
        <Area name="streamline" value={v.streamline} />
      </Question>

      <Question n={6} title={Q.inputMethod}>
        <Choices name="inputMethod" options={INPUT_METHODS} value={v.inputMethod} />
        <Area name="inputMethodNote" value={v.inputMethodNote} label={<>De ce? {OPTIONAL}</>} rows={2} />
      </Question>

      <Question n={7} title="În ce context ai plăti pentru o astfel de platformă? Ce preț pe lună ți s-ar părea rezonabil?">
        <Area name="payContext" value={v.payContext} label="Contextul" />
        <div className="sm:max-w-[320px]">
          <label htmlFor="price" className={LABEL}>Preț rezonabil pe lună</label>
          <input id="price" name="price" maxLength={200} defaultValue={v.price} placeholder="de exemplu 100 EUR" className={INPUT} />
        </div>
      </Question>

      <Question n={8} title={Q.toPay}>
        <Area name="toPay" value={v.toPay} />
      </Question>

      <Question n={9} title={Q.consultant}>
        <Choices name="consultant" options={CONSULTANT_MODES} value={v.consultant} />
        <Area name="consultantNote" value={v.consultantNote} label={<>De ce? {OPTIONAL}</>} rows={2} />
      </Question>

      <section className="border-t border-[#EBE3D2] pt-6">
        <h2 className="text-[16.5px] font-bold tracking-[-0.01em]">Despre tine</h2>
        <div className="mt-3 grid gap-5 sm:grid-cols-3">
          <div>
            <label htmlFor="name" className={LABEL}>Nume</label>
            <input id="name" name="name" required maxLength={120} autoComplete="name" defaultValue={v.name} className={INPUT} />
          </div>
          <div>
            <label htmlFor="email" className={LABEL}>Email</label>
            <input id="email" name="email" type="email" required maxLength={200} autoComplete="email" defaultValue={v.email} className={INPUT} />
          </div>
          <div>
            <label htmlFor="organization" className={LABEL}>Companie</label>
            <input id="organization" name="organization" required maxLength={200} autoComplete="organization" defaultValue={v.organization} className={INPUT} />
          </div>
        </div>
      </section>

      <label className="flex items-start gap-3 text-[13.5px] leading-[1.5] text-[#5E594F]">
        <input type="checkbox" name="consent" required className="mt-1 accent-[#A67C1A]" />
        <span>
          SenecAI poate folosi aceste răspunsuri ca să îmbunătățească Actum și mă poate contacta în legătură cu ele. Vezi{" "}
          <a href="https://www.senecai.eu/privacy-policy" className="font-semibold text-[#A67C1A] underline-offset-2 hover:underline">
            politica de confidențialitate
          </a>
          .
        </span>
      </label>

      {state.error && (
        <p role="alert" className="rounded-xl bg-[#FBEAE5] px-4 py-3 text-[14px] font-semibold text-[#8A2B16]">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center rounded-full bg-[#A67C1A] px-[30px] py-[15px] text-base font-bold text-white shadow-[0_4px_14px_rgba(120,88,16,0.25)] transition-colors hover:bg-[#8A6512] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A67C1A] focus-visible:outline-offset-2 disabled:opacity-60 sm:w-auto"
      >
        {pending ? "Se trimite…" : "Trimite răspunsurile"}
      </button>
    </form>
  );
}
