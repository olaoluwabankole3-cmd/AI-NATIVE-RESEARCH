// Run on the self-hosted media machine; not a Vercel background timer.
// Environment: CONVERGE_MEDIA_SWEEP_URL, CONVERGE_MEDIA_SWEEP_SECRET.
const url=process.env.CONVERGE_MEDIA_SWEEP_URL,secret=process.env.CONVERGE_MEDIA_SWEEP_SECRET;
if(!url||!secret||secret.length<32)throw Error("Set sweep endpoint and secret.");
const parsed=new URL(url);
if(parsed.pathname!=="/api/internal/native-conference-sweep"||(parsed.protocol!=="https:"&&!(parsed.protocol==="http:"&&["localhost","127.0.0.1"].includes(parsed.hostname))))throw Error("Invalid sweep endpoint");
let stopping=false;process.on("SIGINT",()=>{stopping=true});process.on("SIGTERM",()=>{stopping=true});
while(!stopping){
 try{const r=await fetch(parsed,{method:"POST",headers:{Authorization:"Bearer "+secret},redirect:"error",signal:AbortSignal.timeout(60000)});if(!r.ok)console.error("Conference reconciliation failed",r.status);else console.log("Conference reconciliation completed");}
 catch{console.error("Conference reconciliation unavailable");}
 if(!stopping)await new Promise(resolve=>setTimeout(resolve,10000));
}
