export type LearningModule={id:string;title:string;position:number;covered:boolean};
export type LearningAssessment={id:string;module_id:string;kind:"ASSIGNMENT"|"PRACTICE";max_points:number;due_at:string};
export type LearningSubmission={id:string;assessment_id:string;student_id:string|null};
export type LearningGrade={submission_id:string;points:number;method:"LECTURER"|"PRACTICE_AUTO"};
export type LearningSignal={id:string;title:string;position:number;covered:boolean;assigned:number;submitted:number;graded:number;assignmentPoints:number;assignmentPossible:number;practicePoints:number;practicePossible:number;practiceAttempts:number;overdue:number;recommendation:string};
export function learningSignals(modules:readonly LearningModule[],assessments:readonly LearningAssessment[],submissions:readonly LearningSubmission[],grades:readonly LearningGrade[],now:string,individual:boolean):LearningSignal[]{
 const byGrade=new Map(grades.map(g=>[g.submission_id,g]));
 return modules.map(m=>{
  const related=assessments.filter(a=>a.module_id===m.id);
  const byAssessment=new Map(related.map(a=>[a.id,a]));
  const s=submissions.filter(s=>byAssessment.has(s.assessment_id));
  let graded=0,assignmentPoints=0,assignmentPossible=0,practicePoints=0,practicePossible=0,practiceAttempts=0;
  for(const sub of s){
   const a=byAssessment.get(sub.assessment_id)!;const g=byGrade.get(sub.id);
   if(!g||!Number.isInteger(g.points)||g.points<0||g.points>a.max_points)continue;
   if(a.kind==="ASSIGNMENT"&&g.method==="LECTURER"){graded++;assignmentPoints+=g.points;assignmentPossible+=a.max_points;}
   if(a.kind==="PRACTICE"&&g.method==="PRACTICE_AUTO"){practiceAttempts++;practicePoints+=g.points;practicePossible+=a.max_points;}
  }
  const assigned=related.filter(a=>a.kind==="ASSIGNMENT").length;
  const submitted=s.filter(x=>byAssessment.get(x.assessment_id)?.kind==="ASSIGNMENT").length;
  const overdue=individual?related.filter(a=>a.kind==="ASSIGNMENT"&&Date.parse(a.due_at)<=Date.parse(now)&&!s.some(x=>x.assessment_id===a.id)).length:0;
  let recommendation="No scored work yet; gather more information before drawing conclusions.";
  if(!m.covered)recommendation="Upcoming module; follow the lecturer's course sequence.";
  else if(individual&&overdue)recommendation="Review missed deadlines and contact your lecturer about available next steps.";
  else if(assignmentPossible>0&&assignmentPoints/assignmentPossible<0.7)recommendation="Revisit the module objectives and lecturer feedback, then practise a similar problem.";
  else if(practicePossible>0&&practicePoints/practicePossible<0.7)recommendation="Review the practice explanations and work through another example.";
  else if(assignmentPossible||practicePossible)recommendation="Continue practising; these recorded results do not establish mastery.";
  return {id:m.id,title:m.title,position:m.position,covered:m.covered,assigned,submitted,graded,assignmentPoints,assignmentPossible,practicePoints,practicePossible,practiceAttempts,overdue,recommendation};
 });
}
export type FeedbackDraft={observations:Array<{excerpt:string;comment:string}>;feedback:string;limitations:string};
/** Feedback is advisory. Ask the learner to check a calculation instead of supplying a new result. */
export function feedbackUsesGivenNumbers(draft:FeedbackDraft, input:{title:string;instructions:string;rubric:string;body:string}){
 const numbers=(value:string)=>value.match(/[-−]?\d+(?:[.,]\d+)*%?/gu)??[];
 const given=new Set(numbers([input.title,input.instructions,input.rubric,input.body].join("\n")));
 const advice=[draft.feedback,draft.limitations,...draft.observations.map(o=>o.comment)].join("\n");
 if(/\b(?:your (?:grade|score) is|i would (?:give|award)|suggested (?:grade|score)|grade\s*:|score\s*:)/i.test(advice))return false;
 return numbers(advice).every(number=>given.has(number));
}
export function parseFeedbackDraft(raw:unknown,submission:string):FeedbackDraft|null{
 if(typeof raw!=="string"||raw.length>12000)return null;
 let p;try{p=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,""));}catch{return null;}
 if(!p||typeof p!=="object"||typeof p.feedback!=="string"||!p.feedback.trim()||p.feedback.length>3000||typeof p.limitations!=="string"||!p.limitations.trim()||p.limitations.length>1000||!Array.isArray(p.observations)||p.observations.length<1||p.observations.length>4)return null;
 const observations:FeedbackDraft["observations"]=[];
 for(const o of p.observations){
  if(!o||typeof o.excerpt!=="string"||o.excerpt.trim().length<8||o.excerpt.length>400||!submission.includes(o.excerpt)||typeof o.comment!=="string"||!o.comment.trim()||o.comment.length>800)return null;
  observations.push({excerpt:o.excerpt,comment:o.comment.trim()});
 }
 return {observations,feedback:p.feedback.trim(),limitations:p.limitations.trim()};
}
