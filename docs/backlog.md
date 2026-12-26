# Backlog: parked items

Things agreed to deal with later. Check this list at the start of a session and raise any
item that has become relevant. Remove an item when it is done.

## To do now (product owner, 13 Dec 2026; updated 24 Dec)

1. **Move to Frankfurt: done (24 Dec 2026).** The database copy runs in the production build
   (`scripts/move-to-eu.ts`, PR #42) and functions run in `fra1`; the deploy of 24 Dec succeeded,
   which means the copy matched row for row. The product owner checked the pilot clients' data in the app. Left: after a week (from 31 Dec) delete the old N. Virginia database, reconnect the Frankfurt
   one without the `DATABASE_FOR_ACTUM_` prefix, remove the script and those variables.
2. **Anthropic as a subprocessor: done on the Security & data page** (website PR #52, 24 Dec 2026,
   with the Frankfurt region). Still to do: the DPA and the GDPR documents.
3. **Set `ANTHROPIC_API_KEY` in Vercel** and redeploy (postponed by the product owner, 24 Dec:
   the Anthropic account needs prepaid credits first; $5–20 is plenty for the pilot, bought as the
   company with its VAT number, auto-reload off). It switches on all three AI pre-fills: one
   system, "Find on the website" and "About the company". None of them has run against the real
   API yet (tested against a local mock only): try each once after the key is set.
4. **Reclassify the pilot systems** (the product owner does it) at ReLoop.me (Profile Intel, Role Intel API, Role Intel) and
   Classmap, so they pick up the Art. 6(4) rule of content draft.9.
5. **Next.js upgraded to 16.5.3 (24 Dec 2026)**, which fixes the critical advisories of 16.3.2.
   `npm audit` still lists high advisories in exceljs (its streaming reader, unused: the import
   only loads files in memory) and in the `prisma` CLI's own dependencies (build-time only, not in
   the running app); their fixes need major-version changes, so they wait for the next upgrade round.

## Data entry (product owner, 24 Dec 2026)

Agreed and built (branch `claude/friendly-curie-wisngj`, not deployed yet):
- **Save as incomplete**: only the name is required; the record shows "Incomplete" with what is
  missing, cannot be classified until complete, and the inventory PDF lists it as
  "Incomplete: data missing". A classified system's record must stay complete.
- **Duplicate** a system (system page): the form opens filled in from it, without the name; the
  classification is never copied. No client-level defaults (product owner: duplicate is enough).
- **Spreadsheet import** (.xlsx template or CSV): every row is shown before saving; rows with
  missing fields are saved as incomplete; names already in the inventory are unticked.
- **Find AI systems on the website** (needs the Anthropic key): reads the home page and up to five
  product pages, Claude proposes a list, the person ticks what to keep; kept ones are saved as
  incomplete (the owner is never proposed).
- **Pre-fill "About the company"** (needs the Anthropic key): Claude proposes answers from the
  website or materials; only unanswered questions are filled; the applicability result still
  comes from the rules.
- Proposed but not chosen for now: a catalogue of common tools (ChatGPT, Copilot, …) as content
  data; delegating one system to a colleague.

- **Roadmap as a task layer** (external review, 26 Dec 2026; product owner: add to the backlog).
  Built today: one action per gap with an owner, a due date, a status (open, in progress, done),
  a phase as priority, an effort and a type; urgent actions first; evidence sits on the
  obligation, and the action closes when a reviewer marks the obligation compliant. Missing:
  - **Several actions per obligation**: today the database allows one (`Action` is unique per
    `systemObligationId`), so a large gap (e.g. human oversight) cannot be split into tasks for
    different people or departments.
  - **Dependencies** between actions (one cannot start before another is done).
  - **Reviewer sign-off on an action**: an action marked done waits for a reviewer to confirm
    it, separately from the obligation's status, with the evidence of implementation attached.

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
  workspace". The app, emails and PDFs say Actum. Still to rename: the spec documents
  (the legal content says Actum since draft.9); the Vercel project and the repository, if
  wanted. The app moved to https://actum.senecai.eu on 4 Dec 2026 (landing page at `/`, the
  platform behind it); the old `senecai-governance-hub.vercel.app` address is to redirect there
  once the domain is on the platform project.

## Open decisions (spec §12)

Left open on purpose (26 Nov 2026: "they don't need to be decided now"):

- Pricing model.
- White-labelling of PDFs (full, or a "powered by" line; PDFs currently keep a small
  "Governance Hub" mention).
- AI provider and hosting for AI drafting (no-training, EU processing). AI drafting of PDF
  narratives waits on this. For the inventory pre-fill the product owner chose Claude
  (12 Dec 2026); EU-only processing is still open (see the pilot feedback section).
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

## Decided on 12 Dec 2026 (built)

- **Self-assessment by company users.** The product owner: users assess obligations
  themselves and generate the PDF themselves, and get a button showing where they left off.
  Agreed form: a company user's assessment is a *self-assessment* that the reviewer confirms
  or changes; the self-generated PDF is the gap assessment marked "Self-assessment · not
  reviewed"; the approved deliverables still go through the reviewer. The progress tracker
  covers every step through to the roadmap and the PDF. Built (see `web/README.md`).
  Still to do: reflect it in the spec documents (the permission matrix in the concept note
  §3 and the gap-assessment step in the product spec) in their Word files.
- **The combined pack becomes the "AI Act Compliance Report", the central deliverable.**
  It is organised by AI system (an overview listing each system once, one chapter per system
  with record, classification and obligations with assessment and evidence, then the
  roadmap), listed first and highlighted on the Documents page; the five PDFs remain as
  "individual modules". Built. Still to do: rename "combined pack" in the spec's Word files
  (product spec §4 table and build stages).
- **Rename and delete a client.** Org admin only, from the client's Settings page (also
  linked from the client list). Deleting needs the client's name typed, removes all its data
  and the audit entries about it, and leaves one entry: the client's name, who deleted it and
  when. Built. Still to do: add it to the permission matrix (concept note §3).

## Pilot feedback, decided on 12 Dec 2026

Consolidated in `docs/feedback/2026-12-feedback-consolidat.md` (demos with ReLoop.me and
Classmap, Ștefan's notes, the product owner's notes).

Built (content draft.9 and the app):
- **Art. 6(3) rule:** a system used in an Annex III area that is not high-risk carries the
  Art. 6(4) duty (document the assessment, register under Art. 49(2)), in every Annex III area;
  the exception is a system used only to detect financial fraud. Annex III options have
  plain-language examples and a "Not sure" option; the Art. 5 questions offer "Not sure"; a
  flagged prohibited practice shows the full reason and the article link.
  **To do after deploy:** reclassify the pilot systems at ReLoop.me (Profile Intel, Role Intel
  API, Role Intel) and Classmap so they pick up the rule (the rule only applies on
  reclassification). Still open, for the legal review: whether Classmap and Profile Intel profile
  people (an Annex III system that profiles cannot use the derogation), and whether Role Intel
  API ("reads roles, never people") is an Annex III system at all.
- **Inventory form:** "what counts as an AI system" explainer; origin as three written-out
  options; "who uses it" separate from "who is affected", with client staff and "other";
  "how it works, technically" required; product link; several sectors per company.
- **Optional pre-fill with Claude (2.10, pilot):** "Add an AI system" can be pre-filled from a
  web page, pasted text or a PDF. It proposes descriptive fields only (never the classification),
  the person checks and saves, each run is in the audit log, 30 runs per organisation per hour.
  Shown only when `ANTHROPIC_API_KEY` is set. **To do:** set the key in Vercel; list Anthropic
  as a subprocessor (Security & data page, DPA, GDPR documents); note that the Claude API offers
  US or global processing, not EU-only, so it does not yet meet spec §12's EU-processing point
  (no training on API data under Anthropic's commercial terms) — decide whether that is
  acceptable for the pilot or wait for an EU option (e.g. Claude through a cloud provider's EU
  region). Pilot clients should be told before they use it.
  **Decided (12 Dec 2026):** the product owner accepts this for the pilot; Anthropic is to be
  listed as a subprocessor (Security & data page in the website repo, `actum-security.html`, the
  DPA and the GDPR documents), alongside the move of the database and Vercel to Frankfurt (see
  "Before real clients use the platform").
- **Steps:** About the company (separate step) → AI inventory (central) → classification →
  Obligation mapping (new page, with "Next") → Evidence & gap assessment (merged) → roadmap.
  "Back to the inventory" on the system page; counts read "X obligations across Y systems";
  Art. 4 AI literacy is company-level only.
- **Other EU laws:** GDPR, NIS2, DORA, CRA and the Data Act moved out of the applicability check
  into an optional questionnaire, "Find out which other EU laws apply to you".

On hold (product owner, 12 Dec 2026):
- 2.9 help texts on vague questions (importer, public body, influence).
- 3.5 shorter classification sections 1 and 2 ("we need to think about how").
- 2.11 Ștefan's recorded onboarding.
- The legislative monitor, as a module inside the platform (not a separate product).
- Product and positioning changes from the mentoring session.

Rejected: a data-governance section and a limitations field on the inventory (2.5, 2.6),
materials at intake (2.12), a quarterly reminder (3.9).

## Before real clients use the platform

- **Move to the EU (found 7 Dec 2026):** the app runs in Vercel's `iad1` (Washington, D.C.) and the
  Neon database in AWS US East 1 (N. Virginia). Before any real client data: create a Neon database
  in Frankfurt (aws-eu-central-1) through Vercel Storage, connect it to the project, set the Function
  Region to Frankfurt (`fra1`), redeploy (an empty database gets migrations, content and demo data; copy the pilot clients' data over, see "To do now"),
  then update the sub-processor table on the Security & data page (website repo,
  `actum-security.html`), adding Anthropic (Claude, for the inventory pre-fill). Save the demo requests first; keep the old database a week as backup.
  Until then the pilot runs with test or fictitious data, as the Security & data page says.
- The Vercel project is on the Hobby plan, which is for non-commercial use; move to Pro (also
  gives Vercel's DPA). Turn on two-factor authentication for the Neon and Vercel accounts.
- Security & data page (actum.senecai.eu/security, published 7 Dec 2026) promises: a DPA on
  request (prepare it, listing Vercel, Neon, Resend and Anthropic), deletion within 30 days after the end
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
