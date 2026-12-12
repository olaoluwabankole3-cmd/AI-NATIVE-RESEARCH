"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

export type QuestionEvidenceLink = { question_id: string; artifact_id: string };
export type QuestionMaterial = { id: string; title: string; artifact_type: string };

export function QuestionEvidence({ topicId, questionId, links, materials, canContribute, onChange }: {
  topicId: string; questionId: string; links: QuestionEvidenceLink[]; materials: QuestionMaterial[];
  canContribute: boolean; onChange: (artifactId: string, linked: boolean) => void;
}) {
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const linkedIds = new Set(links.map(link => link.artifact_id));
  const linked = materials.filter(material => linkedIds.has(material.id));
  const available = materials.filter(material => !linkedIds.has(material.id));

  async function change(artifactId: string, add: boolean) {
    if (busy || !artifactId) return;
    setBusy(true);
    setError("");
    try {
      const table = createClient().from("research_question_evidence");
      const result = add
        ? await table.upsert({ topic_id: topicId, question_id: questionId, artifact_id: artifactId }, {
          onConflict: "question_id,artifact_id", ignoreDuplicates: true,
        })
        : await table.delete().eq("topic_id", topicId).eq("question_id", questionId).eq("artifact_id", artifactId);
      if (result.error) throw result.error;
      onChange(artifactId, add);
      if (add) setSelected("");
    } catch {
      setError("Could not update the evidence link.");
    } finally {
      setBusy(false);
    }
  }

  function add(event: FormEvent) {
    event.preventDefault();
    void change(selected, true);
  }

  return <details className="my-2">
    <summary className="cursor-pointer text-sm">Evidence · {linked.length}</summary>
    {linked.length > 0 && <ul className="my-2 space-y-1">
      {linked.map(material => <li key={material.id} className="flex flex-wrap items-center gap-2">
        <span className="break-words text-sm">{material.title}</span>
        {canContribute && <button className="min-h-11 px-2 text-sm" type="button" disabled={busy}
          aria-label={"Unlink " + material.title} onClick={() => void change(material.id, false)}>Unlink</button>}
      </li>)}
    </ul>}
    {canContribute && available.length > 0 && <form className="my-2 flex flex-wrap items-end gap-2" onSubmit={add}>
      <label className="grid min-w-0 max-w-full gap-1 text-sm">Saved source or evidence
        <select className="min-h-11 min-w-0 max-w-full border px-2" value={selected} disabled={busy}
          onChange={event => setSelected(event.target.value)}>
          <option value="">Choose material</option>
          {available.map(material => <option key={material.id} value={material.id}>{material.title}</option>)}
        </select>
      </label>
      <button className="min-h-11 px-3 text-sm font-semibold" type="submit" disabled={!selected || busy}>Link evidence</button>
    </form>}
    {canContribute && !materials.length && <p className="my-2 text-sm">Save a source or evidence in the Evidence Centre first.</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
