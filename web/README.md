# Actum by SenecAI — AI Act (rebuild)

The product was called the Governance Hub until 1 Dec 2026; the repository and some code
still use that name.

The Governance Hub, rebuilt from the spec in `../docs/spec/`. EU AI Act only for now.
It replaced the earlier prototype on 12 Oct 2026.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind 4 · Prisma 7 · PostgreSQL · Auth.js.

## Run it locally

Needs Node 20+ and PostgreSQL.

```bash
npm install
cp .env.example .env            # set DATABASE_URL and AUTH_SECRET
npx prisma migrate deploy       # tables, row-level security, the hub_app role
npx prisma db seed              # legal content + demo data
npm run dev
```

Demo accounts (password `changeme123`):

| Email | Organisation | Role | Sees |
|---|---|---|---|
| `admin@senecai.dev` | SenecAI (consultancy) | Org admin | all SenecAI clients |
| `consultant@senecai.dev` | SenecAI | Reviewer | NovaBank only (assigned) |
| `client@novabank.dev` | SenecAI | Company user | NovaBank's own inventory |
| `lawyer@ionescu.law` | Ionescu & Asociații (law firm) + Vitalis Health | Org admin / Reviewer | their firm's client; switches org to review Vitalis |
| `it@vitalis.health` | Vitalis Health (company on its own) | Org admin | itself |

## Tests

```bash
npm test
```

- `tests/content.test.ts`: legal scenarios (credit scoring, CV screening, chatbots,
  Art. 6(3), prohibited practices, scope exclusions, Annex I), plus the content validator.
- `tests/tenant-isolation.test.ts`: tries to read, update and insert across tenants
  at the database level, and to tamper with the audit log.
- `tests/workflow.test.ts`: engine rules: the living register reopens the
  classification, overrides need a reason, a compliant status needs a rationale,
  and actions open and close with the assessment.
- `tests/documents.test.ts`: the PDF state machine: role rules, no approval without a
  named reviewer (also refused by the database), open points, outdated detection after a
  record or legal content change, old versions and their PDFs kept, every transition
  audited.
- `tests/demo-requests.test.ts`: a visitor can send a demo request but not read one;
  another firm can't read, update or delete them; the app can't make another
  organisation their receiver.
- `tests/invitations.test.ts`: who may invite whom, a link works once and only before it
  expires, renewing or withdrawing a link kills the old one, an existing account joins
  with its own password, invitations are invisible to another firm and to a visitor
  without the token, and SenecAI loses the right to re-invite a firm once it has joined.
- `tests/password-reset.test.ts`: a reset link works once and for an hour, using it cancels
  the account's other links, self-service requests are limited, and an admin cannot reset
  someone who also belongs to another organisation.
- `tests/evidence.test.ts`: the status proposed from the ratings, who may add, rate and
  remove evidence, file type and size checks, a change after assessment reopens it, and
  another firm sees neither the evidence nor its file.
- `tests/self-assessment.test.ts`: a company user's assessment is flagged as a
  self-assessment and confirmed by a reviewer's, it blocks approval as an open point, the
  flag leaves earlier snapshot hashes alone, the self-assessment PDF stores nothing and is
  audited, and the progress tracker's steps for a company user and a reviewer.

The last eight, and the document tests in `tests/tenant-isolation.test.ts`, need a
seeded database. The files run one after another (`--test-concurrency=1`): they share the
seeded demo client, and in parallel their rolled-back transactions could deadlock.

`npx tsx scripts/pdf-samples.ts <dir>` writes one sample PDF of each deliverable from
the demo data (rolled back afterwards). The current samples are in
`../docs/screenshots/pdf-samples/`.

## Deploying (Vercel + Neon)

The Vercel project's root directory is `web/`. Each build runs
`prisma migrate deploy`, builds Next.js, moves the data to Frankfurt if that is still to be
done (below), publishes the legal content, and seeds demo data **only into an empty
database**. Functions run in Frankfurt (`regions` in `vercel.json`). Environment variables:

| Variable | |
|---|---|
| `DATABASE_URL` | pooled connection (set by the Neon integration) |
| `DATABASE_URL_UNPOOLED` | direct connection, used by migrations (set by the Neon integration) |
| `DATABASE_FOR_ACTUM_DATABASE_URL`, `DATABASE_FOR_ACTUM_DATABASE_URL_UNPOOLED` | the Frankfurt database; used in production instead of the two above when set |
| `AUTH_SECRET` | long random string |
| `SEED_DEMO_DATA` | set to `false` once real clients use the platform |
| `DB_SCHEMA` | optional, defaults to `hub` |
| `ANTHROPIC_API_KEY` | optional; switches on the AI pre-fills: "Add an AI system" (one system from a page, pasted text or a PDF), "Find on the website" (the systems a site points to) and "About the company" (proposed answers). Without it they are hidden |
| `PREFILL_MODEL` | optional, defaults to `claude-opus-5-5` |

**Move to Frankfurt.** `scripts/move-to-eu.ts` copies the old database (N. Virginia) into the
Frankfurt one during the production build, in one transaction, and commits only if every table
matches row for row; otherwise the build fails and the live version stays on the old database.
It only reads the old database, and leaves the new one alone once the app has written to it.
Nobody should work in the app while that build runs. Once the old database is deleted,
reconnect the Frankfurt one without the prefix and remove the script and the `DATABASE_FOR_ACTUM_` variables.

The app keeps its tables in their own PostgreSQL schema (`hub`), so it can share a
database with other tables. The production database still holds the retired
prototype's tables in `public`; they are unused and can be dropped whenever convenient.

The connecting role needs `CREATEROLE` once, for the migration that creates the
`hub_app` role. Every request switches to `hub_app`, which cannot bypass row-level
security, so tenant isolation holds even if the login role could bypass it.

The legal content version in `content/ai-act/manifest.json` is immutable once
deployed: changing content without bumping the version fails the build on purpose.

## How it is built

**Tenancy (spec §2, concept note §3 and §11).** An organisation (consultancy, law
firm or company) is the tenant. It holds clients, the regulated companies it works for.
A user can hold a membership in several organisations, with one role in each:
`ORG_ADMIN`, `REVIEWER` or `COMPANY_USER`. Isolation is enforced by PostgreSQL
row-level security (`prisma/migrations/*_row_level_security`). Every request runs in a
transaction that switches to the `hub_app` role and sets `app.org_id`
(`src/lib/tenant.ts`). Without it, no tenant row is visible. Role checks inside an
organisation live in `src/lib/authz.ts`.

**Legal content is data (concept note §2).** `content/ai-act/*.json` holds the
applicability check, the classification questionnaire and its rules, the obligation
library (article, parties, condition, application date, plain-language summary, action,
expected evidence), the dates, and the vendor documents. `npm run content:validate`
checks every reference, and `npm run content:publish` stores the library as an
immutable `ContentVersion`. Classifications and obligations record the version they
were built on. To change content, edit the JSON, bump `manifest.json`'s version, and
publish.

**Deterministic engine.** `src/lib/content/engine.ts` evaluates the questionnaire
against the rules in order and records every rule that fired, with its citation and
rationale. That trail is the "legal reasoning" shown to the reviewer. AI does not
decide anything.

**The workflow.**

| Spec step | Where |
|---|---|
| Applicability check ("About the company") | `/clients/[id]/applicability`; a positive AI Act result opens the inventory. Other EU laws (GDPR, NIS2, DORA, CRA, Data Act) are an optional, separate questionnaire at `/clients/[id]/other-laws` |
| 1 Inventory + vendor register | `/clients/[id]/inventory` (the main workspace), system page. "Add an AI system" can be pre-filled by Claude from the client's website, pasted text or a PDF (`src/lib/prefill/`): it only proposes descriptive fields, never the classification; the person checks and saves; each run is in the audit log. Faster entry: "Save as incomplete" (only the name; `src/lib/inventory-completeness.ts`, blocks classification), "Duplicate", spreadsheet import (`/systems/import`, `src/lib/import/`) and "Find on the website" (`/systems/discover`) |
| 2 Classification | `/systems/[id]/classify`; reviewer confirms or overrides with a written reason |
| 3 Obligation mapping | `/clients/[id]/obligations`: regenerated automatically from the effective classification; company-wide and per system, with why each applies. The system page links here after classification |
| 4+5 Evidence & gap assessment (one step) | `/clients/[id]/gap-assessment`: every applicable obligation with its status and evidence (filters for missing evidence and evidence to rate); the reviewer assesses each one on its obligation page. `/evidence` redirects here |
| 6 Roadmap | `/clients/[id]/roadmap`: phases, owner, deadline, request implementation |
| PDFs (steps 1, 2, 3, 5, 6 + pack) | `/clients/[id]/documents`: generate, submit for review, approve, release, download; linked from the inventory and the roadmap |

Engine rules already enforced:
- editing a system's purpose, origin, supplier, deployment, use, autonomy or affected
  people marks the classification outdated and flags assessed obligations;
- an obligation is marked compliant only with a reviewer rationale (evidence from Stage 2);
- every gap or partial obligation has one action, closed only by a compliant assessment;
- the audit log is append-only (database trigger);
- any change to what a PDF prints (system record, vendor register, classification,
  obligations, assessments, owners, actions, enquiries, applicability, legal content
  version) marks that PDF outdated.

**PDF deliverables (spec §3–4, concept note §6–7).** `src/lib/documents/` and
`src/lib/services/documents.ts`.

- *Snapshot and input hash.* A document version stores the structured data it prints
  (`snapshot.ts`) and the SHA-256 of its canonical JSON, which includes the current legal
  content version. Each kind snapshots only what it prints, so an assessment outdates the
  gap assessment, roadmap and pack, but not the inventory. The services call
  `refreshDocuments` (`freshness.ts`) after every record change; the documents page calls
  it too, which catches a newly published content version. Approval re-checks the hash.
- *State machine.* draft → in review → approved → released, plus "send back" from review
  to draft with a comment. Only `REVIEWER` and `ORG_ADMIN` generate and move documents;
  `COMPANY_USER` sees and downloads released versions only (drafts are for reviewers,
  concept note §7). Approval records the reviewer's name and date. Every transition and
  every "marked outdated" goes to the audit log.
- *Immutability, in the database* (migration `documents`): a trigger rejects any change
  to the snapshot, illegal transitions, moving an outdated document forward, clearing the
  outdated flag, changing a signed approval, and deletes; a CHECK constraint rejects an
  approved or released row without a named reviewer. Regenerating creates a new version;
  old versions and their PDFs stay downloadable.
- *Storage.* One rendered PDF per state the document passes through (`DocumentFile`,
  insert-only), all from the same frozen snapshot, so the cover always shows the true
  state and reviewer. Bytes are in PostgreSQL under row-level security, behind
  `DocumentStore` (`store.ts`) so they can move to EU object storage with the Stage 2
  repository.
- *Rendering.* `@react-pdf/renderer` (`render.tsx`): pure JavaScript, runs in a Vercel
  function, no headless browser. Design "A · Data sheet" for every kind: the SenecAI
  Compliance logo (`assets/senecai-compliance-logo.png`), a ruled header with a document
  id, a system id and a spec-sheet table per AI system, ruled tables, bullet-point
  summaries with key words in bold. One typeface, Sora (OFL, latin + latin-ext for
  Romanian diacritics), embedded from `assets/fonts/`. Characters Sora lacks (≈, →) are
  mapped for printing only.
  The package is ESM-only, which is why `package.json` has `"type": "module"`.
- *Company-level obligations.* An obligation marked `level: "company"` in the content
  (AI literacy, Art. 4) is recorded once per client (`SystemObligation.systemId` null),
  active while any of its systems' classifications selects it
  (`syncCompanyObligations`). It appears in the gap assessment, roadmap and PDFs as
  "Company-wide", and its page is `/clients/[id]/systems/company/obligations/[id]`.
- *Narrative.* Short bullet points (key words in `**…**`, printed bold), filled from the deterministic data (rule rationales, obligation summaries,
  reviewer rationales), every statement with its citation (`narrative.ts`). An AI drafter
  can implement `NarrativeDrafter` later and is recorded in `Document.narrativeSource`;
  the review states stay the same. No model is called today.

Decisions taken where the spec is silent (conservative by default; to confirm):
- A reviewer cannot approve a deliverable with *open points*: a classification,
  obligation, gap, roadmap or pack PDF that contains an unreviewed, outdated or missing
  classification, or (gap, roadmap, pack) an unassessed or to-be-reassessed obligation.
  The inventory has none: it states what is recorded, including "not classified".
- No four-eyes rule: the reviewer who generated a document may approve it (a one-lawyer
  firm must be able to work). Both names are recorded.
- A released document that becomes outdated stays visible to the client, flagged
  outdated, until a new version is released.
- Only the latest version of a deliverable can move through the states.
- Generating when nothing changed since the latest current version is refused.
- The PDF cover keeps a small "Governance Hub" line and the hub name in the PDF metadata
  until the white-label question (spec §12) is decided. The logo prints once
  `Organization.brandLogo` holds a `data:image/…` URI (no network fetch at render time);
  branding settings are not built yet, so PDFs show the brand name or organisation name.
- Company users do not see draft documents in the audit log either.

**Step 1 feeds step 2.** Each AI system record carries structured facts (`areas`,
`affectedGroups`, `capabilities`, plus `origin`, `useType` and `stage`). They answer the
classification's "facts" questions (`fromSystem` in `content/ai-act/classification.json`,
see `src/lib/content/facts.ts`), so step 2 asks only what the record leaves open: the
role only for bought systems, scope exclusions only before production, the Art. 5 screen
only where the capabilities or affected groups show a pattern, Annex I/III only for the
matching areas, and Art. 50 only for what the record does not settle. The record is
authoritative: on submit its facts replace any answer to those questions. A system whose
record lacks the facts is asked to complete it before it can be classified. The client's
sector (applicability check) pre-fills a new system's area of use (`suggestsArea`).

**Notifications to the client.** Confirming or overriding a classification and releasing a
document write a `Notification` in the same transaction (`services/notifications.ts`). The
client's company users see them in the **Updates** panel on their inventory page ("Mark all
as read" stores `Membership.updatesSeenAt`), and they are emailed to those users after the
change commits (`notify-dispatch.ts`). Email is sent only when configured:

| Variable | |
|---|---|
| `EMAIL_PROVIDER` | `resend` |
| `RESEND_API_KEY` | API key |
| `EMAIL_FROM` | sender, e.g. `SenecAI Compliance <hub@senecai.eu>` (a verified domain) |
| `APP_URL` | optional; links in emails default to https://actum.senecai.eu in production and the deployment's own URL in previews |

Without them each notification records `skipped: no email provider configured`; the panel
works regardless.

**Address, public pages and demo requests.** Actum is at https://actum.senecai.eu. Its landing
page is maintained in the website repo (`senecai-first-website`, `governance-hub.html`), which
serves it at `/actum-landing` and `/actum-landing/ro`. Here, `src/proxy.ts` shows it at `/` to
signed-out visitors (signed-in ones go to `/home`) and at `/ro`, and `next.config.ts` passes the
page's `/assets/*` through to the website (`SITE_ORIGIN` and `LANDING_SOURCE` in `src/lib/site.ts`).
`/request-demo` is the landing page's form and stays in the app, public in `src/proxy.ts`. A visitor has no tenant, so a demo request is stored without one
(`withPublic` in `src/lib/tenant.ts`) and addressed to the single organisation with
`Organization.receivesDemoRequests` (SenecAI). Row-level security lets anyone insert a
new request and only that organisation read, update or delete them (migration
`demo_requests`). Its org admins see a "Demo requests" button on the clients page and
an inbox at `/demo-requests`, where they mark requests contacted or closed (audited) and
delete them for erasure or retention. Only a migration or the seed can set the flag. The
migration flags an existing organisation named "SenecAI" of type consultancy; if
production is ever rebuilt without demo data, set it with
`SET app.allow_vendor_flag = 'on'` in the same transaction as the update. Spam
protection is a hidden honeypot field and a minimum fill time; there is no rate limit
or email notification yet.

## Not built yet (Stage 1 remainder and later)

- AI drafting of narrative sections under reviewer approval (the PDFs carry a
  deterministic narrative; the drafter interface is in place).
- Reviewer comments and edits on a document beyond "send back with a comment"; the
  evidence index in the gap assessment lists expected evidence only (Stage 2).
- User invitations and branding settings (users are created by the seed for now), and
  MFA for reviewers and admins.
- A cross-tenant queue so SenecAI receives enquiries routed to it by other firms. Today
  an enquiry is stored in the sender's tenant.
- Email to SenecAI on new demo requests, and a rate limit on the public form.
- Stage 2: evidence repository, evidence-based gap assessment, templates. Stage 3:
  regulatory monitoring.

**Invitations and team.** Nobody signs up: people join by invitation
(`services/invitations.ts`, migration `invitations_pilot`). An org admin invites anyone
(from `/team` or a client's Team page); a reviewer invites company users for the clients
assigned to them; a company user invites colleagues for their own company. The link
(`/invite/<token>`, public in `src/proxy.ts`) carries a random token, of which only the
SHA-256 is stored; it works once and for 14 days, and a new link or a withdrawal kills the
old one. Before the invitee has an account there is no tenant, so a second row-level
security policy shows an invitation only to a transaction carrying its token's hash
(`withInviteToken` in `src/lib/tenant.ts`); accepting it then writes the account, the
membership and, for a reviewer, the client assignment in the invitation's organisation, in
one transaction. When email is configured (above) the link is emailed; otherwise the
inviter sees it with a "Copy link" button. Links use `APP_URL`, or https://actum.senecai.eu in production.

**Law firm workspaces.** SenecAI's admins open a workspace for a law firm at `/firms`
(`services/firms.ts`): it creates the organisation and invites its first admin. SenecAI keeps
only a `firm.created` event in its own audit log, and may send the admin a new link only
while nobody has joined the firm; after that the firm invites its own people and SenecAI
sees none of its data.

**Branding.** Admins set the name and logo printed on their PDFs at `/settings/branding`
(PNG or JPEG under 300 KB, stored on the organisation as a data URI). The top of every PDF
shows the organisation's logo; without one, SenecAI's logo for SenecAI and the firm's name
for a law firm.

**Pilot.** `Organization.pilot` (set when SenecAI opens a pilot firm) and `Client.pilot`
(set by SenecAI's admins on the client's Team page, or when adding the client) put a
"Pilot · Test version – not legal advice" band and watermark on every page of PDFs rendered
afterwards. The flag is read when a rendition is made, not stored in the snapshot, so it
does not change the input hash or mark documents outdated.

**Feedback.** A "Send feedback" button on every signed-in screen sends the message, the
user's name and email and the page path to SenecAI's request inbox (`/demo-requests`),
as a request whose topic starts with `Feedback:`.

**Self-assessment and progress (decided 12 Dec 2026).** Company users assess obligations
themselves on the obligation page (compliant / partial / gap, a rationale required for
compliant). It is saved with `SystemObligation.selfAssessed` and audited as
`obligation.selfAssessed`; it opens or closes roadmap actions like any assessment. A
reviewer's assessment of the same obligation confirms it and clears the flag, and until then
it is an open point: no gap assessment, roadmap or pack can be approved with a self-assessed
obligation in it. So nothing reaches the client as *approved* without a named reviewer.
Anyone with access to the client downloads the **self-assessment PDF**
(`/clients/<id>/documents/self-assessment`, `renderSelfAssessment` in
`services/documents.ts`): the gap assessment as it stands now, rendered on demand, with
"Self-assessment · not reviewed" on the cover, footer and watermark. It is not a document
version, never enters the review states, and is written to the audit log with its input hash.
**"Where did I leave off?"** (the gold button on the client rail) opens
`/clients/<id>/progress` (`services/progress.ts`): seven steps (company information, AI
systems, system records, classification, evidence and assessment, roadmap owners and
deadlines, the PDF), what is done in each, and a "Continue" button to the first open item.
For a reviewer, an unconfirmed classification or self-assessment is still open and the last
step is a released, current gap assessment; for a company user, the last step is a
self-assessment PDF generated from the current records.

**Password reset.** "Forgot your password?" on the sign-in page (`/forgot-password`) emails a
link valid once and for 60 minutes (at most three requests per account per hour; the page
never says whether the account exists). Without an email provider nothing is sent, so an org
admin can also make a link from `/team` ("Password reset link") and pass it on, for
members who belong to their organisation only: someone who also works in another
organisation can only reset their own password, so no admin can take over access to another
firm's data. The link opens `/reset-password/<token>`; only the token's SHA-256 is stored,
and row-level security (migration `password_resets`) shows a reset only to a transaction
carrying its token or its user. Setting a new password cancels the account's other links.
Sessions already open stay open until they expire.

**Evidence (step 4).** Built ahead of the spec's Stage 2 for the pilot (decided 30 Nov 2026),
in a lean form (`services/evidence.ts`, migration `evidence`). Each obligation lists the
evidence the legal content expects (`evidenceExpected`); anyone with access to the client adds
a file (up to 4 MB: PDF, Office, images, text), a link or a note against one of those items,
or "Other". Only a reviewer rates an item sufficient, partial or insufficient (a comment is
required unless sufficient); the person who added it or a reviewer may remove it, and the
audit log keeps the record. From the ratings the platform proposes the obligation's status
(compliant when every expected item has sufficient evidence, partial when anything usable is
on file, gap otherwise), shown on the obligation and in the gap assessment, where the reviewer
confirms it. Any change to the evidence after an assessment sets `needsReassessment`, and the
gap assessment PDF's evidence index lists what is on file. Evidence completeness (expected
items with evidence not rated insufficient) shows per system in the inventory and per
obligation on `/clients/<id>/evidence`. Files are stored in the database (`EvidenceFile`,
row-level security) and downloaded through `/clients/<id>/evidence/<id>/file` as
attachments only; server actions accept up to 4.4 MB (`next.config.ts`).
