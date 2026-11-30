import { redirect } from "next/navigation";
import { LANDING_URL } from "@/lib/site";

// The landing page moved to senecai.eu/governance-hub. src/proxy.ts already sends
// signed-out visitors there and signed-in ones to /home; this is the fallback.
export default function RootPage() {
  redirect(LANDING_URL);
}
