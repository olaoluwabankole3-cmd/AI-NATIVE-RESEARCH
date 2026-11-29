import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateQuiz,quizForStudent,progressSummary} from "../lib/training-assessments.ts";
const question={prompt:"Which example repeats a block?",options:["Loop","Variable","Constant","String"],correctIndex:0,explanation:"A loop repeats instructions."};
test("validate reviewed quiz shape and hide solutions before submission",()=>{
 const q=validateQuiz([question,{...question,prompt:"Choose the repeating structure."}]);
 assert.equal(q.length,2);
 assert.deepEqual(quizForStudent(q)[0],{prompt:question.prompt,options:question.options});
 for(const bad of [{...question,correctIndex:4},{...question,options:["a","a","b","c"]},{...question,explanation:""},{...question,prompt:""},{...question,options:["a","b"]}])assert.equal(validateQuiz([question,bad]),null);
 assert.equal(validateQuiz([question]),null);
});
test("student progress separates practice scores from assignment grades",()=>{
 const items=[{id:"a",kind:"ASSIGNMENT",max_points:50},{id:"b",kind:"ASSIGNMENT",max_points:100},{id:"c",kind:"PRACTICE",max_points:3}];
 const submissions=[{assessment_id:"a",grade:{method:"LECTURER",points:40}},{assessment_id:"b",grade:null},{assessment_id:"c",grade:{method:"PRACTICE_AUTO",points:2}},{assessment_id:"other",grade:{method:"LECTURER",points:100}}];
 assert.deepEqual(progressSummary(items,submissions),{assigned:2,submitted:2,graded:1,points:40,possible:50,practiceCompleted:1,practiceAvailable:1});
});
test("API enforces private membership, owner permissions and own-record projection",()=>{
 const api=readFileSync(new URL("../app/api/communities/[id]/assessments/route.ts",import.meta.url),"utf8");
 assert.match(api,/auth\.auth\.getUser/);assert.match(api,/access\.canParticipate/);assert.match(api,/visibility!=="PRIVATE"/);assert.match(api,/if\(!ctx\.canEdit\)query=query\.eq\("student_id",userId\)/);assert.match(api,/showKey\?quiz:quizForStudent\(quiz\)/);assert.match(api,/p\.providerConsent!==true/);assert.match(api,/reserve_training_tutor_request/);assert.match(api,/p\.attested!==true/);
});
test("database constraints protect deadline, one attempt, same-community references and owner grading",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261129135809_training_assignments_assessments.sql",import.meta.url),"utf8");
 assert.match(sql,/unique\(assessment_id,student_id\)/);assert.match(sql,/clock_timestamp\(\)>=assessment\.due_at/);
 assert.match(sql,/foreign key\(community_id,assessment_id\)/);assert.match(sql,/foreign key\(community_id,module_id\)/);assert.match(sql,/c\.created_by=p_lecturer/);assert.match(sql,/p_points>maximum/);assert.match(sql,/PRACTICE_AUTO/);assert.match(sql,/grant select,insert/);assert.match(sql,/enable row level security/);
});
