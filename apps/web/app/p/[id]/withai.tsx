"use client";
import { useEffect } from "react";

/** The plan's current step can be finished in another window, by an AI connected to onplan: move the page on when it is. */
export function WatchTask({ id, now }: { id: string; now: string }) {
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      const typed = document.querySelector<HTMLTextAreaElement>("textarea[name=result]")?.value.trim();
      try {
        const r = typed ? undefined : await fetch(`/api/projects/${id}/status`, { cache: "no-store" });
        if (r?.ok && (await r.json()).turn !== now) return location.replace(location.pathname);
      } catch {
        // offline: try again
      }
      if (!stopped) timer = setTimeout(check, 4000);
    }
    timer = setTimeout(check, 4000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [id, now]);
  return null;
}
