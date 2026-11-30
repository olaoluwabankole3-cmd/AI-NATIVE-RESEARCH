export const CONVERGE_VOICES=[
 {id:"aria",name:"Aria",accent:"American English",suggestedRole:"AI Tutor"},
 {id:"bella",name:"Bella",accent:"American English",suggestedRole:"Teaching Assistant"},
 {id:"atlas",name:"Atlas",accent:"American English",suggestedRole:"Research Analyst"},
 {id:"orion",name:"Orion",accent:"American English",suggestedRole:"Technical Specialist"},
 {id:"lyra",name:"Lyra",accent:"British English",suggestedRole:"Critical Reviewer"},
 {id:"sirius",name:"Sirius",accent:"British English",suggestedRole:"Conference Assistant"},
] as const;
export type VoiceId=typeof CONVERGE_VOICES[number]["id"];
export function isVoiceId(v:unknown):v is VoiceId{return CONVERGE_VOICES.some(x=>x.id===v);}
