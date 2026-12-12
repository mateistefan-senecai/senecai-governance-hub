# Backlog: parked items

Things agreed to deal with later. Check this list at the start of a session and raise any
item that has become relevant. Remove an item when it is done.

## Parked by the product owner

- **Email notifications to clients**: done (1 Dec 2026). Resend is configured in Vercel
  (production) with the verified sending domain `hub.senecai.eu`, EU region (Ireland);
  invitations, password resets and client notifications are emailed from
  `hub@hub.senecai.eu`. DNS lives in Vercel (records added by Resend's Vercel integration).
  Still to do: list Resend as a subprocessor in the platform's GDPR documents; decide
  whether SenecAI should also get an email on new demo or consultation requests.

- **Templates** (spec §7: AI use policy, AI literacy record, vendor documentation
  request, transparency notice, FRIA, risk management file, Annex IV skeleton, incident
  procedure, system record, classification memo) — on hold (30 Nov 2026). The product owner
  is looking at official templates (European Commission or other institutions) to use as
  the wording. Plan once they are chosen: the wording becomes versioned legal content with
  placeholders; the Hub fills them from the record without AI first, they go through the
  document review states, and an approved one is attached as evidence to its obligation.
  AI drafting is added once the AI provider is decided.

- **Product name: Actum** (1 Dec 2026): "Actum by SenecAI · Your AI Act compliance
  workspace". The app, emails and PDFs say Actum. Still to rename: the "Hub" wording in the
  legal content (`content/ai-act/applicability.json`, e.g. "Not covered by the Hub yet"),
  in the next content version; the spec documents; the Vercel project and the repository, if
  wanted. The app moved to https://actum.senecai.eu on 4 Dec 2026 (landing page at `/`, the
  platform behind it); the old `senecai-governance-hub.vercel.app` address is to redirect there
  once the domain is on the platform project.

## Open decisions (spec §12)

Left open on purpose (26 Nov 2026: "they don't need to be decided now"):

- Pricing model.
- White-labelling of PDFs (full, or a "powered by" line; PDFs currently keep a small
  "Governance Hub" mention).
- AI provider and hosting for AI drafting (no-training, EU processing). AI drafting of PDF
  narratives waits on this.
- Responsibility for approved documents and when a draft counts as legal work product.

## Decided on 26 Nov 2026 (to build)

- **Email provider: Resend.** Set up on 1 Dec 2026 (see above).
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

## Found in the first demo (8 Dec 2026)

- **Annex III recruitment systems classified without the Art. 6(4) duty.** Pilot client ReLoop.me
  has three systems used in HR and recruitment (Profile Intel, Role Intel API, Role Intel), all
  classified limited risk. The product owner's reading: all three fall under Annex III point 4
  (employment) and are not high-risk only through the Art. 6(3) derogation, so each must carry
  "Document the Art. 6(3) assessment and register the system" (Art. 6(4), Art. 49(2)). Only Role
  Intel got it; Profile Intel and Role Intel API have only their Art. 50 obligation. To do: open
  the two systems' classification answers and find why the Annex III point 4 test did not match
  (the client's answers, the question wording, or the area-to-purpose mapping in
  `content/ai-act/classification.json`); fix the content in a new version if the questionnaire
  is at fault, and reopen the classification of the affected systems. While there, check the
  profiling question for all three: an Annex III system that profiles people cannot use the
  derogation and is high-risk (Art. 6(3), last subparagraph). Profile Intel analyses a person's CV.
  Note: Role Intel API's record says it "reads roles, never people" and its terms prohibit using the
  output to rank, screen or reject candidates; its classification reads "Not listed in Annex III"
  with an Art. 7 flag for the reviewer. Weigh that when deciding whether it is an Annex III system.
  On hold (8 Dec 2026); reopened 12 Dec 2026, seen again in the Classmap demo (below).

- **Product owner's notes after the demo** (8 Dec 2026, not yet scheduled):
  - Remove the AI literacy obligation (Art. 4) from the per-system evaluation: it applies to the
    company as a whole and belongs at company level only.
  - Add a "Back" button on the AI system page (`/clients/[clientId]/systems/...`, the page with
    "Edit record" and "Reclassify") that returns to the client's AI inventory (confirmed 8 Dec 2026).
  - Where obligations are counted, also say for how many systems, e.g. "5 obligations across
    3 systems": the inventory's "Open obligations" figure and the Gap assessment page's
    "Obligations" figure (confirmed 8 Dec 2026).
  - Fold the applicability check into the AI inventory, which gets an "information about the
    company" part filled in before the first system.
  - Streamline collecting data about each AI system. Suggestion from the pilot client: gather
    relevant data from the company's website. If built, it may only pre-fill inventory fields
    for the user to confirm; classification stays on the user's answers (deterministic, no AI).
  - Streamline the evidence and gap-assessment steps.

## Found in the second demo (12 Dec 2026, Classmap)

Pilot client Classmap (Cristi Irimiea): an AI assistant for teachers that turns teachers'
recorded observations into reports on students; a wrapper over a third-party model. One system
entered; result: limited risk, provider, Art. 50 only. Feedback doc:
https://claude.ai/artifact/BewHbUdTpW5eWB8T7SvWui. The transcript covers only the first 30
minutes (Documents, PDF and Cristi's conclusion are missing).

- **Priority: Art. 6(3) duty missed again.** Classmap falls under Annex III point 3 (education)
  and is not high-risk only through the Art. 6(3) derogation (the product owner's reading; an
  Art. 6(3) memo was drafted with the client earlier), yet "Document the Art. 6(3) assessment and
  register the system" was not generated. Same failure as ReLoop.me above: treat both as one
  issue, no longer on hold. Unverified hypothesis: the client answered "no" to "Scores" under
  "What the system does", and the education options of Annex III may only be asked after certain
  capabilities, so the point 3 test never ran. Check `content/ai-act/classification.json`. Legal
  question for the product owner: do the reports on students amount to profiling? If so the
  derogation is unavailable (Art. 6(3), last subparagraph) and the system is high-risk. After the
  review the client uploads the Art. 6(3) memo and its other documents. Recommendation: no demos
  with Annex III systems until fixed.
- **Plain-language help for "AI system"** in the inventory: keep the legal definition, add a
  short explanation with examples (chatbot, scoring tool, wrapper over GPT).
- **Origin (built / embedded):** add a note that a product built on a third-party model's API
  is "built" and the company is the provider of the AI system.
- **Split "Who uses it or is affected by it"** into users and affected people, and add the
  client's staff (e.g. teachers) as an option. Also helps the Art. 26(7) logic. Content change:
  new content version.
- **Art. 5 screen:** keep the indirect wording; add a "Not sure" answer that flags the system
  for the reviewer. The client also asked that these questions follow on more closely from the
  inventory answers.
- **Navigation:** a "Next: evidence" button after classification; review where AI inventory
  sits in the menu (the client looked for it elsewhere).
- **Client self-assessment** (product owner's idea in the demo): the client may mark an
  obligation as met and upload a document, but this stays a proposed status until a named
  reviewer confirms it.
- **Positioning question (open, for the product owner):** the client saw the Hub as a tool for
  lawyers rather than founders; for limited-risk startups the result is one transparency duty.
  Not a spec change; raise when deciding the pitch.

## Before real clients use the platform

- **Move to the EU (found 7 Dec 2026):** the app runs in Vercel's `iad1` (Washington, D.C.) and the
  Neon database in AWS US East 1 (N. Virginia). Before any real client data: create a Neon database
  in Frankfurt (aws-eu-central-1) through Vercel Storage, connect it to the project, set the Function
  Region to Frankfurt (`fra1`), redeploy (an empty database gets migrations, content and demo data),
  then update the sub-processor table on the Security & data page (website repo,
  `actum-security.html`). Save the demo requests first; keep the old database a week as backup.
  Until then the pilot runs with test or fictitious data, as the Security & data page says.
- The Vercel project is on the Hobby plan, which is for non-commercial use; move to Pro (also
  gives Vercel's DPA). Turn on two-factor authentication for the Neon and Vercel accounts.
- Security & data page (actum.senecai.eu/security, published 7 Dec 2026) promises: a DPA on
  request (prepare it, listing Vercel, Neon and Resend), deletion within 30 days after the end
  of a subscription, database access limited to one member of SenecAI's technical team.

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
