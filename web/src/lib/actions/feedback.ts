"use server";

import { getCtx } from "@/lib/session";
import { withPublic } from "@/lib/tenant";
import { FEEDBACK_TOPIC, QUESTIONNAIRE, createConsultationRequest, createQuestionnaireResponse } from "@/lib/services/demo-requests";
import { ValidationError } from "@/lib/services/classification";
import type { DemoRequesterType } from "@/generated/prisma/enums";
import { str } from "./run";

export type FeedbackState = { ok: boolean; error?: string };

const REQUESTER_OF_ORG: Record<string, DemoRequesterType> = { LAW_FIRM: "LAW_FIRM", CONSULTANCY: "CONSULTANCY", COMPANY: "COMPANY" };

/**
 * "Send feedback" from any screen of Actum. Sent by the user on purpose,
 * with their own name and email and the page they were on (a path, no
 * client data); it lands in SenecAI's request inbox.
 */
export async function sendFeedback(_prev: FeedbackState, form: FormData): Promise<FeedbackState> {
  const ctx = await getCtx();
  const message = str(form, "message");
  if (!message) return { ok: false, error: "Write what you would like us to know." };
  const page = str(form, "page").slice(0, 300);
  try {
    await withPublic((tx) =>
      createConsultationRequest(tx, {
        name: ctx.userName,
        email: ctx.email,
        organization: ctx.orgName,
        requesterType: REQUESTER_OF_ORG[ctx.orgType] ?? "OTHER",
        topic: `${FEEDBACK_TOPIC} ${page}`,
        message,
      }),
    );
  } catch (e) {
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    throw e;
  }
  return { ok: true };
}

export type QuestionnaireState = { ok: boolean; error?: string; values?: Record<string, string> };

/** Seconds a person needs at least to fill the questionnaire; faster is a bot. */
const MIN_QUESTIONNAIRE_SECONDS = 10;

/** Public: the feedback questionnaire at /feedback, sent by a signed-out visitor. */
export async function submitQuestionnaire(_prev: QuestionnaireState, form: FormData): Promise<QuestionnaireState> {
  const keys = ["name", "email", "organization", ...QUESTIONNAIRE.map((q) => q.key)];
  const values = Object.fromEntries(keys.map((k) => [k, str(form, k)]));
  // Honeypot and timing: a bot gets the same "thank you" and nothing is stored.
  const renderedAt = Number(str(form, "renderedAt"));
  if (str(form, "website") || !renderedAt || Date.now() - renderedAt < MIN_QUESTIONNAIRE_SECONDS * 1000) return { ok: true };
  const answers = Object.fromEntries(QUESTIONNAIRE.map((q) => [q.key, values[q.key]]));
  try {
    await withPublic((tx) =>
      createQuestionnaireResponse(tx, {
        name: values.name,
        email: values.email,
        organization: values.organization,
        consent: str(form, "consent") as "on",
        answers,
      }),
    );
  } catch (e) {
    if (e instanceof ValidationError) return { ok: false, error: e.message, values };
    throw e;
  }
  return { ok: true };
}
