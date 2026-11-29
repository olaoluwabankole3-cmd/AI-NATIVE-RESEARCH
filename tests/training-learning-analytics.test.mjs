import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {learningSignals,parseFeedbackDraft} from "../lib/training-learning-analytics.ts";
const modules=[{id:"m",title:"Algorithms",position:1,covered:true},{id:"n",title:"Databases",position:2,covered:false}];
const assessments=[{id:"a",module_id:"m",kind:"ASSIGNMENT",max_points:20,due_at:"2026-11-01T12:00:00+00:00"},{id:"b",module_id:"m",kind:"PRACTICE",max_points:5,due_at:"2026-12-01T12:00:00+00:00"},{id:"c",module_id:"m",kind:"ASSIGNMENT",max_points:100,due_at:"2026-11-01T12:00:00+00:00"}];
const submissions=[{id:"s",assessment_id:"a",student_id:"u"},{id:"p",assessment_id:"b",student_id:"u"}];
const grades=[{submission_id:"s",points:10,method:"LECTURER"},{submission_id:"p",points:4,method:"PRACTICE_AUTO"},{submission_id:"unknown",points:100,method:"LECTURER"}];
test("module metrics separate actual formal and practice points, overdue work and upcoming modules",()=>{
 const [m,n]=learningSignals(modules,assessments,submissions,grades,"2026-11-29T12:00:00Z",true);
 assert.equal(m.assignmentPoints,10);assert.equal(m.assignmentPossible,20);assert.equal(m.practicePoints,4);assert.equal(m.practicePossible,5);assert.equal(m.overdue,1);assert.match(m.recommendation,/missed deadlines/);assert.match(n.recommendation,/Upcoming/);
 const [aggregate]=learningSignals(modules,assessments,submissions,grades,"2026-11-29T12:00:00Z",false);assert.equal(aggregate.overdue,0);assert.match(aggregate.recommendation,/Revisit/);
 const [empty]=learningSignals(modules,[],[],[],"2026-11-29T12:00:00Z",true);assert.match(empty.recommendation,/No scored work/);
});
test("feedback draft verifies exact excerpts and never returns model grade fields",()=>{
 const body="A loop repeats instructions. A condition stops it.";
 const result={observations:[{excerpt:"A loop repeats instructions.",comment:"Clear starting definition."}],feedback:"Add a worked example.",limitations:"Review against the rubric.",grade:100};
 assert.deepEqual(parseFeedbackDraft(JSON.stringify(result),body),{observations:result.observations,feedback:result.feedback,limitations:result.limitations});
 assert.equal(parseFeedbackDraft(JSON.stringify({...result,observations:[{excerpt:"Fabricated excerpt",comment:"Not real"}]}),body),null);
 assert.equal(parseFeedbackDraft("invalid",body),null);
});
test("API restricts analytics to own submissions, requires consent and never writes grades",()=>{
 const api=readFileSync(new URL("../app/api/communities/[id]/learning-analytics/route.ts",import.meta.url),"utf8");
 assert.match(api,/if\(!owner\)query=query\.eq\("student_id",userId\)/);assert.match(api,/access\.canParticipate/);assert.match(api,/p\.providerConsent!==true/);assert.match(api,/!consent\.data\?\.allowed/);assert.match(api,/latest\.data\.updated_at!==consent\.data\.updated_at/);assert.match(api,/reserve_training_tutor_request/);assert.doesNotMatch(api,/grade_training_assignment|\.from\("training_assessment_grades"\)\.insert/);
 const sql=readFileSync(new URL("../supabase/migrations/20261129140632_training_feedback_consent.sql",import.meta.url),"utf8");
 assert.match(sql,/s\.student_id=p_student/);assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on function/);
});
