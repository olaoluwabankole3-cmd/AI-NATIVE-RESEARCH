export const TURN_STATES=["PREPARING","READY","PLAYING","FINISHED","CANCELLED","FAILED","EXPIRED"] as const;
export const ACTIVE_TURN_STATES=["PREPARING","READY","PLAYING"] as const;
export type TurnState=typeof TURN_STATES[number];
export function canTransition(from:TurnState,to:TurnState,cancelRequested=false){
 if(cancelRequested)return from==="PREPARING"&&to==="CANCELLED";
 return ({PREPARING:["READY","FAILED","CANCELLED","EXPIRED"],READY:["PLAYING","CANCELLED","EXPIRED"],PLAYING:["FINISHED","CANCELLED","EXPIRED"],FINISHED:[],CANCELLED:[],FAILED:[],EXPIRED:[]} as Record<TurnState,string[]>)[from].includes(to);
}
export function validateQuestion(question:unknown){
 if(typeof question!=="string"||!question.trim()||Array.from(question).length>1000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(question))throw Error("Enter a reviewed question of at most 1000 characters.");
 return question.replace(/\s+/g," ").trim();
}
export function spokenAnswer(text:unknown){
 if(typeof text!=="string")throw Error("Invalid answer.");
 const answer=text.replace(/\s+/g," ").trim();
 if(!answer||Array.from(answer).length>450)throw Error("Response exceeds the spoken contribution limit.");
 return answer;
}
