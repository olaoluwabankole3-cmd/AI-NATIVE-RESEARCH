"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { QuestionEvidence, type QuestionEvidenceLink, type QuestionMaterial } from "@/components/question-evidence";
import { createClient } from "@/lib/supabase/client";

type Question = { id: string; parent_id: string | null; created_by: string; question: string; finding: string | null };
type Editor = { kind: "question" | "finding"; id: string | null; value: string };
const columns = "id,parent_id,created_by,question,finding";

export function ResearchQuestions({ topicId, userId, canContribute, canModerate }: {
  topicId: string; userId: string; canContribute: boolean; canModerate: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [links, setLinks] = useState<QuestionEvidenceLink[]>([]);
  const [materials, setMaterials] = useState<QuestionMaterial[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [editor, setEditor] = useState<Editor>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      const [result, evidence, saved] = await Promise.all([
        supabase.from("research_questions").select(columns).eq("topic_id", topicId)
          .order("created_at").order("id").abortSignal(abort.signal),
        supabase.from("research_question_evidence").select("question_id,artifact_id").eq("topic_id", topicId).abortSignal(abort.signal),
        supabase.from("research_artifacts").select("id,title,artifact_type").eq("topic_id", topicId)
          .in("artifact_type", ["SOURCE", "EVIDENCE"]).order("title").abortSignal(abort.signal),
      ]);
      if (abort.signal.aborted) return;
      if (result.error) setError("Questions could not be loaded.");
      else setQuestions(result.data);
      if (evidence.error || saved.error) setError("Evidence links could not be loaded.");
      setLinks(evidence.data ?? []);
      setMaterials(saved.data ?? []);
      setLoading(false);
    }
    void load();
    return () => abort.abort();
  }, [supabase, topicId, attempt]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editor || busy) return;
    const value = editor.value.trim();
    if (!value && editor.kind === "question") return;
    setBusy(true);
    setError("");
    try {
      const result = editor.kind === "question"
        ? await supabase.from("research_questions").insert({ topic_id: topicId, parent_id: editor.id, question: value }).select(columns).single()
        : await supabase.from("research_questions").update({ finding: value || null }).eq("topic_id", topicId)
          .eq("id", editor.id).select(columns).single();
      if (result.error) throw result.error;
      setQuestions(current => editor.kind === "question" ? [...current, result.data] :
        current.map(question => question.id === result.data.id ? result.data : question));
      setEditor(undefined);
    } catch {
      setError("Could not save your change. Check your access and try again.");
    } finally {
      setBusy(false);
    }
  }

  const children = new Map<string | null, Question[]>();
  for (const question of questions) {
    const siblings = children.get(question.parent_id) ?? [];
    siblings.push(question);
    children.set(question.parent_id, siblings);
  }
  const ordered: { question: Question; parent?: Question }[] = [];
  const pending = (children.get(null) ?? []).map(question => ({ question, parent: undefined as Question | undefined })).reverse();
  while (pending.length) {
    const entry = pending.pop()!;
    ordered.push(entry);
    for (const child of [...(children.get(entry.question.id) ?? [])].reverse()) {
      pending.push({ question: child, parent: entry.question });
    }
  }

  function renderEditor(id: string | null) {
    if (!editor || editor.id !== id) return null;
    const label = editor.kind === "finding" ? "Finding" : id ? "Follow-up question" : "Research question";
    return <form onSubmit={save} className="my-3 grid gap-2">
      <label className="grid gap-1 text-sm">{label}
        <textarea autoFocus rows={3} className="w-full border p-2" maxLength={editor.kind === "finding" ? 4000 : 500}
          value={editor.value} disabled={busy} required={editor.kind === "question"}
          onChange={event => setEditor({ ...editor, value: event.target.value })} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="min-h-11 rounded-lg px-3" type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button className="min-h-11 px-3" type="button" disabled={busy} onClick={() => { setEditor(undefined); setError(""); }}>Cancel</button>
      </div>
    </form>;
  }

  return <section aria-labelledby="research-questions-heading" className="my-5 min-w-0 border-y py-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="research-questions-heading" className="text-xl">Research questions</h2>
      {canContribute && !loading && !editor && <button type="button" className="min-h-11 px-3 font-semibold"
        onClick={() => setEditor({ kind: "question", id: null, value: "" })}>Add question</button>}
    </div>
    {loading && <p role="status">Loading questions…</p>}
    {error && <p role="alert">{error} {!editor && <button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button>}</p>}
    {!loading && !error && !questions.length && !editor && <p className="mt-2 text-sm">No questions added yet.</p>}
    {renderEditor(null)}
    <ol>
      {ordered.map(({ question, parent }) => <li key={question.id} className="border-b py-3 last:border-0">
        {parent && <a className="block break-words text-sm" href={"#question-" + parent.id}>Follow-up to {parent.question}</a>}
        <h3 id={"question-" + question.id} className="scroll-mt-28 break-words font-semibold">{question.question}</h3>
        {question.finding && <div className="mt-2">
          <strong className="text-sm">Finding</strong>
          <p className="whitespace-pre-wrap break-words">{question.finding}</p>
        </div>}
        {canContribute && !editor && <div className="flex flex-wrap">
          <button type="button" className="min-h-11 pr-4 text-sm" onClick={() => setEditor({ kind: "question", id: question.id, value: "" })}>Add follow-up</button>
          {(canModerate || question.created_by === userId) && <button type="button" className="min-h-11 text-sm"
            onClick={() => setEditor({ kind: "finding", id: question.id, value: question.finding ?? "" })}>
            {question.finding ? "Edit finding" : "Record finding"}
          </button>}
        </div>}
        <QuestionEvidence topicId={topicId} questionId={question.id} materials={materials} canContribute={canContribute}
          links={links.filter(link => link.question_id === question.id)}
          onChange={(artifactId, linked) => setLinks(current => {
            const remaining = current.filter(link => link.question_id !== question.id || link.artifact_id !== artifactId);
            return linked ? [...remaining, { question_id: question.id, artifact_id: artifactId }] : remaining;
          })} />
        {renderEditor(question.id)}
      </li>)}
    </ol>
  </section>;
}
