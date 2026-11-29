import "server-only";
export function callVoiceConfigured(){
 return process.env.CONVERGE_EXPERIMENTAL_CALL_AI==="true"&&Boolean(process.env.CLOUDFLARE_REALTIMEKIT_AI_VOICE_PRESET&&process.env.CLOUDFLARE_REALTIMEKIT_AI_VOICE_PRESET!==process.env.CLOUDFLARE_REALTIMEKIT_PRESET&&(process.env.GROQ_API_KEY||process.env.Converge_Groq_Api));
}
export function speechText(value:string){
 const normalized=value.replace(/\[[^\]]*\]/g,"").replace(/[*#`_]/g,"").replace(/\s+/g," ").trim();
 if(normalized.length<=195)return normalized;
 const prefix=normalized.slice(0,195);const end=prefix.lastIndexOf(" ");
 return (end>0?prefix.slice(0,end):prefix).replace(/[,:;]$/,"")+".";
}
export async function synthesizeCallVoice(value:string){
 const key=process.env.GROQ_API_KEY||process.env.Converge_Groq_Api;
 if(!callVoiceConfigured()||!key)throw Error("AI voice is disabled.");
 const spoken=speechText(value);if(!spoken)throw Error("Empty voice contribution.");
 const r=await fetch("https://api.groq.com/openai/v1/audio/speech",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify({model:"canopylabs/orpheus-v1-english",voice:"troy",input:spoken,response_format:"wav"}),cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("Speech provider unavailable.");
 const bytes=Buffer.from(await r.arrayBuffer());
 if(bytes.length<44||bytes.length>1200000||bytes.toString("ascii",0,4)!=="RIFF"||bytes.toString("ascii",8,12)!=="WAVE")throw Error("Invalid speech audio.");
 return {spoken,audio:bytes.toString("base64")};
}
