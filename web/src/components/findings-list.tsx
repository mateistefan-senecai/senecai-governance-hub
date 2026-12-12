import { requestConsultation } from "@/lib/actions/demo-requests";
import { Tag } from "@/components/ui/tag";
import { Citation } from "@/components/ui/citation";
import { Button } from "@/components/ui/button";
import type { Finding } from "@/lib/services/inventory";

const APPLIES_LABEL = { yes: "Applies", likely: "Likely applies", no: "Does not apply" } as const;

/** Findings of the applicability or other-laws check; laws SenecAI advises on offer a consultation request. */
export function FindingsList({ findings, client }: { findings: Finding[]; client: { id: string; name: string } }) {
  return (
              <ul className="divide-y divide-hairline-light">
                {findings.map((f) => (
                  <li key={f.regulation} className={`px-5 py-3.5 ${f.coveredInThisVersion || f.servicesAvailable ? "" : "opacity-75"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[13.5px] font-semibold text-ink">{f.name}</p>
                      <Tag tone={f.applies === "yes" ? (f.coveredInThisVersion ? "gold-fill" : "outline") : "muted"}>
                        {APPLIES_LABEL[f.applies]}
                      </Tag>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{f.summary}</p>
                    <Citation>{f.provision}</Citation>
                    {f.servicesAvailable && f.applies !== "no" && (
                      <details className="group mt-2">
                        <summary className="inline-flex cursor-pointer list-none items-center rounded-lg bg-ink px-3 py-2 text-left text-[12px] font-semibold leading-snug text-rail-text hover:bg-ink-hover">
                          Consult a SenecAI consultant to find out about applicability and obligations →
                        </summary>
                        <form action={requestConsultation.bind(null, client.id, f.regulation)} className="mt-2 space-y-2">
                          <label htmlFor={`msg-${f.regulation}`} className="sr-only">
                            Message
                          </label>
                          <textarea
                            id={`msg-${f.regulation}`}
                            name="message"
                            rows={3}
                            maxLength={2000}
                            placeholder="What would you like to know? (optional)"
                            className="block w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-[12.5px] text-ink"
                          />
                          <p className="text-[11.5px] text-muted">
                            A SenecAI consultant receives your name, email, {client.name} and your message, and will contact you.
                          </p>
                          <Button size="sm" variant="primary">
                            Send request
                          </Button>
                        </form>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
  );
}
