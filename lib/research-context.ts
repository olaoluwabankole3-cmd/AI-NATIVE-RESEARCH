import type { SupabaseClient } from "@supabase/supabase-js";

// Call only after the route has checked this person's access to the topic.
// Do not send reviewer identities or raw snapshots to model providers.
export async function readResearchContext(db: SupabaseClient, topicId: string) {
  const [reviews, edges, links, questions] = await Promise.all([
    db.from("research_review_events").select("claim_artifact_id,verdict,rationale")
      .eq("topic_id",topicId).order("created_at",{ascending:false}).limit(12),
    db.from("research_evidence_edges").select("claim_artifact_id,evidence_artifact_id,relation")
      .eq("topic_id",topicId).order("created_at",{ascending:false}).limit(100),
    db.from("research_question_evidence").select("question_id,artifact_id")
      .eq("topic_id",topicId).limit(200),
    db.from("research_questions").select("id,parent_id,question,finding")
      .eq("topic_id",topicId).order("created_at",{ascending:true}).limit(40)
  ]);
  if (reviews.error || edges.error || links.error || questions.error) {
    throw new Error("Could not load the research record. Please retry.");
  }
  return {reviews:reviews.data,edges:edges.data,links:links.data,questions:questions.data};
}
export type ResearchContext = Awaited<ReturnType<typeof readResearchContext>>;
