# Backlog: parked items

Things agreed to deal with later. Check this list at the start of a session and raise any
item that has become relevant. Remove an item when it is done.

## Parked by the product owner

- **Email notifications to clients** (parked 24 Nov 2026: "we will deal with the email
  aspect later on"). The code is in place: confirming or overriding a classification and
  releasing a document create a `Notification`, shown in the client's Updates panel and
  emailed after commit. Emails are only sent once a provider is configured in Vercel:
  `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` (verified sending domain), see
  `web/README.md`. Until then each notification records `skipped: no email provider
  configured`. To decide: the provider (Resend or another; EU processing and listing it
  as a subprocessor in the platform's GDPR documentation), the sending address, and
  whether SenecAI should also get an email on new demo or consultation requests.

- **Templates** (spec §7: AI use policy, AI literacy record, vendor documentation
  request, transparency notice, FRIA, risk management file, Annex IV skeleton, incident
  procedure, system record, classification memo) — on hold (30 Nov 2026). The product owner
  is looking at official templates (European Commission or other institutions) to use as
  the wording. Plan once they are chosen: the wording becomes versioned legal content with
  placeholders; the Hub fills them from the record without AI first, they go through the
  document review states, and an approved one is attached as evidence to its obligation.
  AI drafting is added once the AI provider is decided.

## Open decisions (spec §12)

Left open on purpose (26 Nov 2026: "they don't need to be decided now"):

- Pricing model: **proposed by the product owner on 30 Nov 2026**, details still open
  (see "Pricing (proposed 30 Nov 2026)" below).
- White-labelling of PDFs (full, or a "powered by" line; PDFs currently keep a small
  "Governance Hub" mention).
- AI provider and hosting for AI drafting (no-training, EU processing). AI drafting of PDF
  narratives waits on this.
- Responsibility for approved documents and when a draft counts as legal work product.

## Pricing (proposed 30 Nov 2026)

- **Law firms / lawyers:** EUR 190/month for up to 5 clients, then EUR 70/month for each
  further client.
- **Regulated companies (direct, SenecAI clients):** EUR 250 one-off onboarding, which
  includes support from a SenecAI consultant who reviews the documents; then EUR 60/month.

Open points to settle before it goes on the website or into the app:
- What counts as a client for the lawyer plan (any client in the workspace, or only active
  ones; archived clients; billed monthly on the peak or the end-of-month count).
- The 6th client costs EUR 70 while the first five average EUR 38, and a firm's client
  could sign up directly for EUR 60 with a consultant included: channel conflict to check.
- What the EUR 60/month covers after onboarding: consultant review of new systems and
  documents (spec §2 says consultant access is included in the subscription), and any cap
  (number of AI systems, review hours) on onboarding and on the monthly plan.
- Prices with or without VAT; monthly vs annual billing; the pilot period.
- Nothing in the app yet: no billing, no client-count limit. Spec §12 still lists pricing
  as open until the Word file is updated.

## Decided on 26 Nov 2026 (to build)

- **Email provider: Resend.** The product owner is opening the account. Needs a verified
  sending domain (EU region) and `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` in Vercel.
- **User invitations.** The org admin invites anyone; a reviewer invites users for the
  clients assigned to them; a company user invites colleagues for their own company only.
  The invitee gets an email link to set a password; until Resend is configured the
  inviter sees the link to copy and send by hand.
- **Approval by the author is allowed**, without restriction: one reviewer may generate,
  submit and approve the same document (the spec only requires a named human reviewer).
- **Legal review of the content library** is done by the product owner, **inside the
  app** (a content-review screen to build). Annex I Section B (machinery) stays as now,
  marked open until that review.
- **PDF logo:** the logo of the reviewing organisation: a law firm's own logo for its
  clients, SenecAI's logo for SenecAI's clients.
- **No company works without a reviewer** (spec §2 and concept note updated). Ways in: an
  existing SenecAI client is offered the platform; a company **signs up by itself**,
  becomes a SenecAI client and is assigned a SenecAI consultant (included in its
  subscription); or a law firm brings it in. To build: self sign-up that creates the
  client under SenecAI and queues it for consultant assignment; move the demo company
  Vitalis Health under SenecAI as a self-signed-up client with an assigned consultant.
- **MFA:** code by email (needs Resend), optional during the pilot, mandatory for
  reviewers and admins before real clients.
- **EUR-Lex links:** checked by the product owner, they land on the right article.
- **Pilot with demo clients:** each pilot client chooses whether to enter real or
  fictitious data, covered by a short test agreement. Before the pilot: a watermark on
  PDFs ("Test version – not legal advice") and a "Send feedback" button.

## Before real clients use the platform

- Built on 26 Nov 2026 for the pilot: user invitations (with law firm workspaces opened
  by SenecAI at `/firms`), the pilot flag with its PDF watermark, the "Send feedback"
  button, and branding (logo on PDFs). Built on 30 Nov 2026: password reset (by email, or
  a link made by an org admin). Still to build: the content-review screen and MFA.
- Signing out everywhere after a password reset (sessions are JWTs and stay valid until
  they expire).
- AI drafting of PDF narratives (waits on the AI-provider decision).
- Annex I Section B (machinery) treatment: confirm or change during the content review.
- Legal review of the content library (still `DRAFT`): question wording, area-to-purpose
  mapping, NIS2/DORA/CRA/Data Act screening.
- Remove the pilot watermark; set `SEED_DEMO_DATA=false` in Vercel. Kept for now (26 Nov):
  the demo accounts and the test clients ("Test Matei 1.0", "Test 2",
  "Prințesa Puiuț SRL"); decide after the pilot.

## Next build stages

- Stage 2, started early (30 Nov 2026, the product owner: "build evidence right now"): a lean
  evidence step is built (files, links and notes per expected item, reviewer ratings, a
  proposed status, completeness, reassessment on change, the evidence index in the gap PDF).
  Still to build from Stage 2: templates with AI drafting (waits on the AI provider), file
  versions, owners, review and expiry dates, automatic links to vendor documents, one file
  supporting several obligations, private folders for lawyers' notes, and closing a
  roadmap action only with completion evidence.
- Before real clients upload evidence: move evidence files from the database to object
  storage in the EU (signed URLs), add a virus scan, set retention per client, and cover
  evidence files in the platform's GDPR documents. In the pilot, files sit in the EU database,
  4 MB each; the pilot agreement should say how test files are deleted at the end.
