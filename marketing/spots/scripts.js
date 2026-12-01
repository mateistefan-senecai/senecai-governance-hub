// The three 30-second spots. Times in seconds. In captions and titles, *word* is gold
// and ~word~ is struck through. Zoom regions are fractions of the screenshot: x, y of
// the top-left corner and s, the share of its width shown at the end of the shot.
const Z = {
  applicability: { to: { x: 0.55, y: 0.18, s: 0.45 } },
  inventory: { to: { x: 0.2, y: 0.28, s: 0.78 } },
  classification: { to: { x: 0.2, y: 0.4, s: 0.56 } },
  // The inventory's systems and their risk classes, all five classified.
  inventoryRisk: { from: { x: 0.19, y: 0.27, s: 0.8 }, to: { x: 0.205, y: 0.4, s: 0.56 } },
  obligations: { to: { x: 0.19, y: 0.08, s: 0.6 } },
  evidence: { to: { x: 0.2, y: 0.04, s: 0.8 } },
  evidenceOb: { to: { x: 0.2, y: 0.12, s: 0.62 } },
  gap: { to: { x: 0.19, y: 0.04, s: 0.8 } },
  roadmap: { to: { x: 0.2, y: 0.07, s: 0.8 } },
  lawClients: { from: { x: 0, y: 0, s: 1 }, to: { x: 0, y: 0, s: 0.7 } },
  lawDocs: { to: { x: 0.18, y: 0.05, s: 0.8 } },
  pdfName: { from: { x: 0, y: 0, s: 1 }, to: { x: 0.04, y: 0.04, s: 0.62 } },
  pdfApproved: { from: { x: 0.03, y: 0.15, s: 0.94 }, to: { x: 0.04, y: 0.27, s: 0.72 } },
};

window.SCRIPTS = {
  // A · "The Clock": urgency.
  A: {
    duration: 30,
    scenes: [
      { type: "title", start: 0, end: 3.1, lines: ["High-risk AI rules apply from", "*2 December 2027.*"], sub: "Is every AI system you use ready?" },
      { type: "screen", start: 3.1, end: 6.2, caption: "Which of yours are *high-risk?*", img: "s-inventory.jpg", zoom: Z.inventory },
      { type: "screen", start: 6.2, end: 10.2, caption: "Actum knows. *And shows why.*", img: "s-classification.jpg", zoom: Z.classification },
      { type: "screen", start: 10.2, end: 14.2, caption: "Every obligation. Every article. *Every date.*", img: "s-obligations.jpg", zoom: Z.obligations },
      { type: "screen", start: 14.2, end: 18.2, caption: "Prove it. *Don't promise it.*", img: "s-evidence-ob.jpg", zoom: Z.evidenceOb },
      { type: "screen", start: 18.2, end: 23, caption: "From gaps to *a plan.*", imgs: ["s-gap.jpg", "s-roadmap.jpg"], zooms: [Z.gap, Z.roadmap] },
      { type: "paper", start: 23, end: 26.2, caption: "Signed off by a consultant. *On record.*", img: "pdf-novabank.jpg", zoom: Z.pdfApproved },
      { type: "end", start: 26.2, end: 30, last: true },
    ],
  },

  // B · "Seven Steps": the whole workflow, one beat per step. Used on the website.
  B: {
    duration: 30,
    scenes: [
      { type: "title", start: 0, end: 3, lines: ["AI Act compliance used to take", "months of ~spreadsheets.~"] },
      { type: "screen", start: 3, end: 5.2, kicker: "Step 0", caption: "Does the AI Act *apply?*", img: "s-applicability.jpg", zoom: Z.applicability },
      { type: "screen", start: 5.2, end: 8, kicker: "Step 1", caption: "Every AI system. *In one place.*", img: "s-inventory.jpg", zoom: Z.inventory },
      { type: "screen", start: 8, end: 11, kicker: "Step 2", caption: "Every risk, *classified.*", img: "s-inventory.jpg", zoom: Z.inventoryRisk },
      { type: "screen", start: 11, end: 14, kicker: "Step 3", caption: "Every obligation, *mapped.*", img: "s-obligations.jpg", zoom: Z.obligations },
      { type: "screen", start: 14, end: 17, kicker: "Step 4", caption: "Every proof, *on file.*", img: "s-evidence.jpg", zoom: Z.evidence },
      { type: "screen", start: 17, end: 20, kicker: "Step 5", caption: "Every gap, *found.*", img: "s-gap.jpg", zoom: Z.gap },
      { type: "screen", start: 20, end: 23, kicker: "Step 6", caption: "One *roadmap.*", img: "s-roadmap.jpg", zoom: Z.roadmap },
      { type: "grid", start: 23, end: 26.2, caption: "Seven steps. One workspace. *A consultant signs it off.*",
        imgs: ["s-applicability.jpg", "s-inventory.jpg", "s-classification.jpg", "s-obligations.jpg", "s-evidence.jpg", "s-gap.jpg", "s-roadmap.jpg"] },
      { type: "end", start: 26.2, end: 30, last: true },
    ],
  },

  // L · For law firms: your clients, your lawyers, your name.
  L: {
    duration: 30,
    scenes: [
      { type: "title", start: 0, end: 3, lines: ["Every client will ask you", "about the *AI Act.*"] },
      { type: "title", start: 3, end: 6, lines: ["Answer with more than", "a ~memo~ and a ~spreadsheet.~"] },
      { type: "screen", start: 6, end: 9, caption: "All your AI Act clients. *One workspace.*", img: "s-law-clients.jpg", zoom: Z.lawClients },
      { type: "screen", start: 9, end: 13, caption: "Classifications that *cite the article.*", img: "s-classification.jpg", zoom: Z.classification },
      { type: "screen", start: 13, end: 16.5, caption: "Evidence, collected *and rated.*", img: "s-evidence-ob.jpg", zoom: Z.evidenceOb },
      { type: "paper", start: 16.5, end: 20.5, caption: "Your firm's name *on every report.*", img: "pdf-lawfirm.jpg", zoom: Z.pdfName },
      { type: "screen", start: 20.5, end: 23.8, caption: "Your lawyers review. *Your lawyers sign.*", img: "s-law-documents.jpg", zoom: Z.lawDocs },
      { type: "title", start: 23.8, end: 26.6, lines: ["Your clients' data", "stays *yours.*"], sub: "Each firm is isolated in the database itself. Not even SenecAI sees it." },
      { type: "end", start: 26.6, end: 30, last: true, tag: "The AI Act workspace for law firms", aud: "Your AI Act compliance workspace" },
    ],
  },
};
