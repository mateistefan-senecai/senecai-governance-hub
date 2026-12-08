import type { Metadata } from "next";
import { MarketingShell } from "@/components/marketing-shell";
import { FeedbackQuestionnaireForm } from "@/components/feedback-questionnaire-form";

export const metadata: Metadata = {
  title: "Feedback · Actum by SenecAI",
  description: "Spune-ne cum ți s-a părut Actum.",
  robots: { index: false },
};

/** Public feedback questionnaire for pilot users; answers land in SenecAI's request inbox. */
export default function FeedbackPage() {
  return (
    <MarketingShell>
      <div lang="ro" className="mx-auto max-w-[820px] px-4 pt-10 sm:px-10 lg:pt-16">
        <p className="text-[10.5px] font-bold tracking-[0.2em] text-[#A67C1A]">FEEDBACK</p>
        <h1 className="mt-3 font-extrabold leading-[1.08] tracking-[-0.03em] text-balance" style={{ fontSize: "clamp(30px, 4.4vw, 46px)" }}>
          Cum ți s-a părut Actum?
        </h1>
        <div className="mt-4 max-w-[62ch] space-y-3 text-[16px] leading-[1.6] text-[#7C766B]">
          <p>
            Îți mulțumim că ai testat Actum! Feedback-ul tău din timpul demo-ului ne-a ajutat deja, iar acum am vrea să
            te mai întrebăm câteva lucruri.
          </p>
          <p>
            Sunt nouă întrebări și durează în jur de cinci minute. Te rugăm să nu incluzi date personale sau confidențiale.
          </p>
        </div>
        <div className="mt-8">
          <FeedbackQuestionnaireForm />
        </div>
      </div>
    </MarketingShell>
  );
}
