import {randomBytes} from "node:crypto";
import {writeFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
const cfg=new URL("livekit.local.yaml",import.meta.url);
const env=new URL("media.local.env",import.meta.url);
if(existsSync(cfg)||existsSync(env))throw Error("Local credentials already exist. Reuse them or remove both local files deliberately.");
const key="converge_"+randomBytes(12).toString("hex");
const secret=randomBytes(32).toString("hex");
writeFileSync(cfg,`port: 7880
rtc:
  tcp_port: 7881
  udp_port: 7882
  use_external_ip: false
room:
  auto_create: false
  max_participants: 10
  empty_timeout: 60
  departure_timeout: 20
turn:
  enabled: false
keys:
  "${key}": "${secret}"
`,{mode:0o600,flag:"wx"});
writeFileSync(env,`CONVERGE_SELF_HOSTED_MEDIA=true
CONVERGE_LIVEKIT_URL=ws://127.0.0.1:7880
CONVERGE_LIVEKIT_API_KEY=${key}
CONVERGE_LIVEKIT_API_SECRET=${secret}
`,{mode:0o600,flag:"wx"});
console.log("Created private local config files in "+fileURLToPath(new URL(".",import.meta.url))+". Do not commit or share them.");
