export type QuizQuestion={prompt:string;options:string[];correctIndex:number;explanation:string};
export type AssessmentKind="ASSIGNMENT"|"PRACTICE";
export type Assessment={id:string;community_id:string;module_id:string;kind:AssessmentKind;title:string;instructions:string;rubric:string;max_points:number;due_at:string;created_at:string;question_count:number;questions?:Array<Omit<QuizQuestion,"correctIndex"|"explanation">|QuizQuestion>};
export type Submission={id:string;assessment_id:string;student_id:string|null;body:string;answers:number[];created_at:string;studentName?:string;grade?:Grade|null};
export type Grade={submission_id:string;points:number;feedback:string;graded_by:string|null;created_at:string;method:"LECTURER"|"PRACTICE_AUTO"};
export function validateQuiz(value:unknown):QuizQuestion[]|null{
 if(!Array.isArray(value)||value.length<2||value.length>10)return null;
 const out:QuizQuestion[]=[];
 for(const q of value){
  if(!q||typeof q!=="object"||typeof q.prompt!=="string"||!q.prompt.trim()||q.prompt.length>1000||!Array.isArray(q.options)||q.options.length!==4||!q.options.every((o:unknown)=>typeof o==="string"&&o.trim()&&o.length<=300)||new Set(q.options.map((o:string)=>o.trim().toLowerCase())).size!==4||!Number.isInteger(q.correctIndex)||q.correctIndex<0||q.correctIndex>3||typeof q.explanation!=="string"||q.explanation.trim().length<5||q.explanation.length>1000)return null;
  out.push({prompt:q.prompt.trim(),options:q.options.map((o:string)=>o.trim()),correctIndex:q.correctIndex,explanation:q.explanation.trim()});
 }
 return out;
}
export function quizForStudent(questions:QuizQuestion[]){
 return questions.map(q=>({prompt:q.prompt,options:q.options}));
}
export function progressSummary(assessments:readonly Assessment[],submissions:readonly Submission[]){
 const byId=new Map(assessments.map(a=>[a.id,a]));
 let submitted=0,graded=0,points=0,possible=0,practiceCompleted=0;
 for(const s of submissions){
  const a=byId.get(s.assessment_id);if(!a)continue;
  if(a.kind==="PRACTICE"){if(s.grade)practiceCompleted++;continue;}
  submitted++;
  if(s.grade&&s.grade.method==="LECTURER"){graded++;points+=s.grade.points;possible+=a.max_points;}
 }
 return {assigned:assessments.filter(a=>a.kind==="ASSIGNMENT").length,submitted,graded,points,possible,practiceCompleted,practiceAvailable:assessments.filter(a=>a.kind==="PRACTICE").length};
}
