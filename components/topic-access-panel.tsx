"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Entry = { topic_id: string; title: string; request_status: string | null };
type Request = { topic_id: string; title: string; user_id: string; display_name: string };

export function TopicAccessPanel({ communityId, moderate }: { communityId: string; moderate: boolean }) {
  const db = useMemo(createClient, []);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const directory = await db.rpc("private_topic_directory", { p_community: communityId });
    const queue = moderate ? await db.rpc("pending_topic_requests", { p_community: communityId }) : null;
    setEntries(directory.data ?? []);
    setRequests(queue?.data ?? []);
    setError(directory.error || queue?.error ? "Could not load topic access requests." : "");
  }, [communityId, db, moderate]);
  useEffect(() => { void load(); }, [load]);

  async function act(topic: string, decision?: { user: string; approve: boolean }) {
    setBusy(true);
    try {
      const result = decision
        ? await db.rpc("review_topic_access", { p_topic: topic, p_user: decision.user, p_approve: decision.approve })
        : await db.rpc("request_topic_access", { p_topic: topic });
      if (result.error) throw result.error;
      await load();
    } catch { setError("Could not update the topic request. Try again."); }
    finally { setBusy(false); }
  }

  if (!entries.length && !requests.length && !error) return null;
  const button = "min-h-11 rounded-lg border border-emerald-200/20 px-3 text-sm text-emerald-100 disabled:opacity-50";
  return <section aria-label="Topic access" className="mt-5 space-y-3">
    {error && <p role="alert">{error}</p>}
    {entries.length > 0 && <h2 className="font-semibold">Topics you can request to join</h2>}
    {entries.map(row => <div key={row.topic_id} className="flex flex-wrap items-center justify-between gap-2">
      <span>{row.title}</span><button className={button} disabled={busy || row.request_status === "PENDING"} onClick={() => void act(row.topic_id)}>
        {row.request_status === "PENDING" ? "Request pending" : "Request to join"}
      </button></div>)}
    {requests.length > 0 && <h2 className="font-semibold">Topic join requests</h2>}
    {requests.map(row => <div key={row.topic_id + row.user_id} className="flex flex-wrap items-center gap-2">
      <span>{row.display_name} · {row.title}</span>
      <button className={button} disabled={busy} onClick={() => void act(row.topic_id, {user: row.user_id, approve: true})}>Approve</button>
      <button className={button} disabled={busy} onClick={() => void act(row.topic_id, {user: row.user_id, approve: false})}>Decline</button>
    </div>)}
  </section>;
}
