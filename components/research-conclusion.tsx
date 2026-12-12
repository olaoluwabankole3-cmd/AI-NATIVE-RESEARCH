"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type Finding = { id: string; question: string; finding: string };
type EvidenceLink = { question_id: string; artifact_id: string };

export function ResearchConclusion({ topicId, canEdit, materials }: {
  topicId: string; canEdit: boolean; materials: { id: string; title: string }[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [links, setLinks] = useState<EvidenceLink[]>([]);
  const [published, setPublished] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      const [questions, conclusion, evidence] = await Promise.all([
        supabase.from("research_questions").select("id,question,finding").eq("topic_id", topicId)
          .not("finding", "is", null).order("created_at").abortSignal(controller.signal),
        supabase.from("research_conclusions").select("conclusion").eq("topic_id", topicId)
          .abortSignal(controller.signal).maybeSingle(),
        supabase.from("research_question_evidence").select("question_id,artifact_id").eq("topic_id", topicId)
          .abortSignal(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      if (questions.error || conclusion.error || evidence.error) {
        setError("Could not load the conclusion and findings.");
      } else {
        setFindings(questions.data);
        setPublished(conclusion.data?.conclusion ?? null);
        setLinks(evidence.data);
      }
      setLoading(false);
    }
    void load();
    return () => controller.abort();
  }, [supabase, topicId, attempt]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const conclusion = draft?.trim();
    if (!conclusion || saving) return;
    setSaving(true);
    setError("");
    try {
      const table = supabase.from("research_conclusions");
      const result = published === null
        ? await table.insert({ topic_id: topicId, conclusion }).select("conclusion").single()
        : await table.update({ conclusion }).eq("topic_id", topicId).eq("conclusion", published).select("conclusion").single();
      if (result.error) throw result.error;
      setPublished(result.data.conclusion);
      setDraft(null);
    } catch {
      setError("Could not save. The conclusion may have changed. Reload the record before trying again.");
    } finally {
      setSaving(false);
    }
  }

  const titles = new Map(materials.map(material => [material.id, material.title]));

  return <section aria-labelledby="research-conclusion-heading" className="my-4 border-y py-4">
    <h3 id="research-conclusion-heading" className="text-lg font-semibold">Final conclusion</h3>
    {loading && <p role="status">Loading conclusion…</p>}
    {error && <p role="alert" className="my-2 text-sm">{error}{" "}
      <button type="button" onClick={() => { setDraft(null); setAttempt(value => value + 1); }}>Reload record</button>
    </p>}
    {!loading && !error && !published && draft === null && <p className="my-2 text-sm">No conclusion has been recorded.</p>}
    {published && draft === null && <p className="my-2 whitespace-pre-wrap break-words">{published}</p>}
    {!!findings.length && <details className="my-3" open={draft !== null || undefined}>
      <summary className="cursor-pointer text-sm font-semibold">Question findings · {findings.length}</summary>
      <ul className="divide-y">
        {findings.map(finding => {
          const evidence = links.filter(link => link.question_id === finding.id)
            .map(link => titles.get(link.artifact_id)).filter(Boolean);
          return <li key={finding.id} className="py-2">
            <strong className="break-words text-sm">{finding.question}</strong>
            <p className="whitespace-pre-wrap break-words text-sm">{finding.finding}</p>
            {!!evidence.length && <p className="break-words text-xs">Evidence: {evidence.join(", ")}</p>}
          </li>;
        })}
      </ul>
    </details>}
    {canEdit && !loading && !error && draft === null && <button className="min-h-11 px-3 text-sm font-semibold" type="button"
      onClick={() => setDraft(published ?? "")}>{published ? "Edit conclusion" : "Write conclusion"}</button>}
    {draft !== null && <form onSubmit={save} className="my-3 grid gap-2">
      <label className="grid gap-1 text-sm">Conclusion
        <textarea rows={5} className="w-full border p-2" value={draft} maxLength={12000} required disabled={saving}
          onChange={event => setDraft(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="min-h-11 rounded-lg px-3" disabled={saving}>{saving ? "Saving…" : "Save conclusion"}</button>
        <button type="button" className="min-h-11 px-3 text-sm" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
      </div>
    </form>}
  </section>;
}
