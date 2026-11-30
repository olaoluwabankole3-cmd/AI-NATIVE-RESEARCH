export type GroundingSource={id:string;title:string;kind:string;body:string;href:string};
export type GroundingContext={mode:"RESEARCH"|"TRAINING";role:string;source:GroundingSource;revision:string};
export const researchRoles=[{id:"research-analyst",name:"Research Analyst"},{id:"critical-reviewer",name:"Critical Reviewer"},{id:"data-analyst",name:"Data Analyst"}] as const;
export const trainingRoles=[{id:"EXPLAIN",name:"Explain"},{id:"REVISION",name:"Revision"},{id:"PRACTICE",name:"Guided practice"}] as const;
export function parseGroundedAnswer(raw:unknown,source:GroundingSource){
 if(typeof raw!=="string"||raw.length>4000)throw Error("Invalid grounded response.");
 let p;try{p=JSON.parse(raw);}catch{throw Error("Invalid response format.");}
 if(!p||typeof p.answer!=="string"||typeof p.excerpt!=="string"||typeof p.insufficient!=="boolean")throw Error("Invalid grounded response.");
 const answer=p.answer.replace(/\s+/g," ").trim();
 if(!answer||Array.from(answer).length>400)throw Error("Response too long.");
 if(p.insufficient)return {answer:"The selected material does not give me enough information to answer reliably.",excerpt:"",insufficient:true};
 if(p.excerpt.trim().length<12||p.excerpt.length>240||!source.body.includes(p.excerpt))throw Error("Source excerpt could not be matched.");
 return {answer,excerpt:p.excerpt,insufficient:false};
}
