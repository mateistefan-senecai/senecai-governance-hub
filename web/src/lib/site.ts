// Actum lives at one address: the landing page at "/" (and "/ro") for signed-out visitors,
// the platform everywhere else.
export const APP_ORIGIN = "https://actum.senecai.eu";

// The landing page itself is maintained in the SenecAI website repo (senecai-first-website,
// governance-hub.html). That site serves it, unredirected, at /actum-landing and
// /actum-landing/ro, and the Security & data page at /actum-landing/security; src/proxy.ts
// shows them here at "/", "/ro" and "/security", and next.config.ts passes
// its images, video and fonts (/assets/*) through.
export const SITE_ORIGIN = "https://www.senecai.eu";
export const LANDING_SOURCE = `${SITE_ORIGIN}/actum-landing`;

export const LANDING_URL = "/";
