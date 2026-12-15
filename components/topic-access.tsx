"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import styles from "./topic-access.module.css";

type Topic = { id: string; title: string; requires_approval: boolean; channel_kind: string };
type Entry = { topic_id: string; title: string; request_status?: string; user_id?: string; display_name?: string };
type Props = { communityId: string; owner: boolean; reviewer: boolean; topics: Topic[];
  onChange: (id: string, required: boolean) => void };

export function TopicAccess({ communityId, owner, reviewer, topics, onChange }: Props) {
  const db = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState("");
  const sequence = useRef(0);
  const ordinary = topics.filter(t => t.channel_kind === "TOPIC");
  const topic = ordinary.find(t => t.id === selected);
  const refresh = useCallback(async () => {
    const ticket = ++sequence.current;
    const {data, error} = await db.rpc(reviewer ? "pending_topic_requests" : "private_topic_directory", {p_community: communityId});
    if (sequence.current !== ticket) return;
    setFailed(Boolean(error));
    setRows(error ? [] : data ?? []);
  }, [communityId, db, reviewer]);

  useEffect(() => {
    const load = () => { void refresh(); };
    const timer = window.setTimeout(load, 0);
    window.addEventListener("focus", load);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", load); };
  }, [refresh]);

  async function submit(name: string, params: Record<string, unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const {error} = await db.rpc(name, params);
      if (error) {
        setNotice("Could not save this change. Refresh to check your permissions and the latest requests.");
      } else {
        if (name === "set_topic_approval") {
          onChange(String(params.p_topic), Boolean(params.p_required));
          setSelected("");
        }
        setNotice(message);
      }
      await refresh();
    } finally { setBusy(false); }
  }

  if (!reviewer && !rows.length && !failed && !notice) return null;
  return <details className={styles.access}>
    <summary>{reviewer ? "Topic access" : "Request topic access"}
      {rows.length > 0 && <span>{rows.length} {reviewer ? "pending" : "restricted"}</span>}
    </summary>
    {owner && ordinary.length > 0 && <>
      <label>Who can open a topic and join its calls?
        <select disabled={busy} value={selected} onChange={event => {setSelected(event.target.value); setNotice("");}}>
          <option value="">Choose a topic</option>
          {ordinary.map(t => <option value={t.id} key={t.id}>{t.title} · {t.requires_approval ? "Approval required" : "All members"}</option>)}
        </select>
      </label>
      {topic && <div className={styles.line}>
        <p>{topic.requires_approval ? "Opening this topic gives all community members access to its history and future calls." : "Existing contributors, owners and moderators will keep access. Other members will need approval."}</p>
        <button disabled={busy} onClick={() => {
          if (topic.requires_approval && !window.confirm("Share this topic’s history and future calls with all community members?")) return;
          void submit("set_topic_approval", {p_topic:topic.id,p_required:!topic.requires_approval},
            topic.requires_approval ? "Open to community members." : "Approval is now required.");
        }}>{topic.requires_approval ? "Open to all members" : "Require approval"}</button>
      </div>}
    </>}
    <div className={styles.line}><strong>{reviewer ? "Join requests" : "Restricted topics"}</strong>
      <button disabled={busy} onClick={() => reviewer ? void refresh() : window.location.reload()}>Refresh</button></div>
    {failed ? <p role="alert">Unable to load topic access. Please refresh.</p> :
      !rows.length && <p>{reviewer ? "No requests waiting." : "No restricted topics available."}</p>}
    {rows.map(row => <div className={styles.line} key={row.topic_id + (row.user_id ?? "")}>
      <div><strong>{row.title}</strong>{reviewer && <p>{row.display_name}</p>}</div>
      {reviewer && row.user_id ? <div className={styles.actions}>
        {[false,true].map(approve => <button key={String(approve)} disabled={busy}
          aria-label={(approve ? "Approve " : "Decline ") + row.display_name + " for " + row.title}
          onClick={() => void submit("review_topic_access",{p_topic:row.topic_id,p_user:row.user_id,p_approve:approve},
            approve ? "Request approved." : "Request declined.")}>{approve ? "Approve" : "Decline"}</button>)}
      </div> : !reviewer && (row.request_status === "PENDING" ? <span>Awaiting approval</span> :
        <button disabled={busy} onClick={() => void submit("request_topic_access",{p_topic:row.topic_id},"Request sent.")}>
          {row.request_status === "REJECTED" ? "Request again" : "Request access"}</button>)}
    </div>)}
    <p role="status">{busy ? "Saving…" : notice}</p>
  </details>;
}
