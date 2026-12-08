// The public feedback questionnaire at /feedback: its questions and choices.
// Plain data, shared by the form (client) and the service that stores answers.

/**
 * The questions of the public feedback questionnaire, in the order shown. Each
 * answer is stored under its question in the request's message, so the
 * inbox shows them as they were asked.
 */
export const QUESTIONNAIRE = [
  { key: "overall", question: "În câteva propoziții, care e impresia ta generală despre Actum?", required: true },
  { key: "wouldUse", question: "Ai folosi o platformă de acest tip? Dacă da, în ce context?" },
  { key: "mostUseful", question: "Care a fost cea mai utilă funcționalitate?" },
  { key: "leastUseful", question: "Care a fost cea mai puțin utilă?" },
  { key: "reports", question: "Rapoartele PDF ți se par complete și utile? Ce ai mai adăuga în ele?" },
  { key: "streamline", question: "Cum am putea simplifica introducerea datelor despre companie și despre sistemele AI?" },
  { key: "inputMethod", question: "Cum ai prefera să introduci datele despre sistemul tău AI?" },
  { key: "inputMethodNote", question: "Câteva cuvinte despre alegerea ta (opțional)" },
  { key: "payContext", question: "În ce context ai plăti pentru o astfel de platformă?" },
  { key: "price", question: "Ce preț pe lună ți s-ar părea rezonabil?" },
  { key: "toPay", question: "Ce ar trebui să facă în plus platforma ca să devii client plătitor?" },
  { key: "consultant", question: "Cât de implicat ai vrea să fie consultantul?" },
  { key: "consultantNote", question: "Câteva cuvinte despre alegerea ta (opțional)" },
] as const;

export const INPUT_METHODS = [
  "Text scris, ca acum",
  "Interviu vocal: un agent AI îmi pune întrebări și eu vorbesc despre sistem",
  "Precompletare din site-ul companiei și linkuri publice, pe care doar le confirm",
  "Citirea codului sistemului",
] as const;

export const CONSULTANT_MODES = [
  "Self-service: lucrez singur în platformă, cu cât mai puțin consultant",
  "Platformă + consultant la nevoie, care îmi răspunde la întrebări",
  "Consultant implicat activ pe tot parcursul",
] as const;
