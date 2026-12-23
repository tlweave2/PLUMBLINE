import { redirect } from "next/navigation";

/** The plan moved to /p/[id]. */
export default async function OldPlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const q = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  redirect(`/p/${id}${q.size ? `?${q}` : ""}`);
}
