import { redirect } from "next/navigation";

const FILTER = { missing: "missing", rating: "rating" } as const;

/** Evidence is part of the "Evidence & gap assessment" step since Dec 2026: old links land there. */
export default async function EvidencePage({ params, searchParams }: PageProps<"/clients/[clientId]/evidence">) {
  const { clientId } = await params;
  const show = String((await searchParams).show ?? "");
  const status = FILTER[show as keyof typeof FILTER];
  redirect(`/clients/${clientId}/gap-assessment${status ? `?status=${status}` : ""}`);
}
