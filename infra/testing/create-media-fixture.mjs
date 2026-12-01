import {readFileSync,writeFileSync} from "node:fs";
import {mediaConfig,ensureSessionMediaRoom,sessionMediaToken,aiSessionMediaToken,removeAIFromSession} from "../../lib/self-hosted-media.ts";
const env=Object.fromEntries(readFileSync("infra/media/media.local.env","utf8").trim().split("\n").map(l=>l.split(/=(.*)/s).slice(0,2)));
const config=mediaConfig({...env,NODE_ENV:"development"});
if(!config||config.url!=="ws://127.0.0.1:7880")throw Error("Only isolated loopback media permitted.");
const session="432b49d4-5aca-4bb8-bb06-1cea2c30e047",turn="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
let ready=false;
for(let i=0;i<30;i++){try{await ensureSessionMediaRoom(config,session);ready=true;break;}catch{await new Promise(r=>setTimeout(r,1000));}}
if(!ready)throw Error("LiveKit room provisioning failed.");
const deadline=new Date(Date.now()+60000).toISOString();
writeFileSync("infra/testing/media-fixture.json",JSON.stringify({url:config.url,session,turn,listenerToken:sessionMediaToken(config,session,"bbbbbbbb-aaaa-4ccc-8ddd-eeeeeeeeeeee",deadline),secondListenerToken:sessionMediaToken(config,session,"cccccccc-aaaa-4ccc-8ddd-eeeeeeeeeeee",deadline),aiToken:aiSessionMediaToken(config,session,turn,deadline)}),{mode:0o600});
console.log("Real room provisioned and restricted tokens generated.");
