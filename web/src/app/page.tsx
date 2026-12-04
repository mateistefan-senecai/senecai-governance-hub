import { redirect } from "next/navigation";

// src/proxy.ts shows signed-out visitors the landing page at "/" and sends signed-in
// ones to /home; this is only a fallback.
export default function RootPage() {
  redirect("/home");
}
