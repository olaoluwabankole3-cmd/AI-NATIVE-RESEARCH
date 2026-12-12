"use client";

import { CommunicationIcon } from "@/components/communication-icon";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type CallStatus = { configured: boolean; active: boolean };

export function TopicCallButton({ topicId, mobile }: { topicId: string; mobile?: boolean }) {
  const [status, setStatus] = useState<CallStatus | null>(null);
  const [error, setError] = useState(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/topics/" + topicId + "/call", {
        cache: "no-store", signal,
      });
      if (!response.ok) throw new Error("Call status unavailable.");
      const result = await response.json() as CallStatus;
      if (signal?.aborted) return;
      setStatus(result);
      setError(false);
    } catch {
      if (!signal?.aborted) setError(true);
    }
  }, [topicId]);

  useEffect(() => {
    const controller = new AbortController();
    const view = window.matchMedia(mobile ? "(max-width: 767px)" : "(min-width: 768px)");
    const refreshVisible = () => { if (view.matches) void refresh(controller.signal); };
    refreshVisible();
    view.addEventListener("change", refreshVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshVisible();
    }, 20000);
    const onFocus = refreshVisible;
    window.addEventListener("focus", onFocus);
    return () => {
      controller.abort();
      view.removeEventListener("change", refreshVisible);
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, mobile]);

  const label = error ? "Call status unavailable" : !status ? "Checking call availability" :
    !status.configured ? "Topic calls unavailable" : status.active ? "Join topic call" : "Start topic call";
  const buttonClass = "relative inline-grid size-11 shrink-0 place-items-center rounded-full text-emerald-200";
  const icon = <CommunicationIcon name="phone" className="size-5" />;
  if (!status?.configured) {
    return <button type="button" disabled aria-label={label} title={label} className={buttonClass}>{icon}</button>;
  }
  return <Link href={"/topics/" + encodeURIComponent(topicId) + "/call"} aria-label={label} title={label} className={buttonClass}>
    {icon}
    {status.active && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-600" />}
  </Link>;
}

