import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateHearingWav,HEARING_MAX_BYTES} from "../lib/hearing-format.ts";
function wav(samples=16000){
 const b=Buffer.alloc(44+samples*2);b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(samples*2,40);return b;
}
test("canonical PCM duration and format guard",()=>{
 assert.equal(validateHearingWav(wav()).length,32044);
 assert.equal(validateHearingWav(wav(320000)).length,HEARING_MAX_BYTES);
 assert.throws(()=>validateHearingWav(wav(3999)));
 assert.throws(()=>validateHearingWav(wav(320001)));
 const stereo=wav();stereo.writeUInt16LE(2,22);assert.throws(()=>validateHearingWav(stereo));
 const invalid=wav();invalid.writeUInt32LE(8000,24);assert.throws(()=>validateHearingWav(invalid));
 const truncated=wav();truncated.writeUInt32LE(1,40);assert.throws(()=>validateHearingWav(truncated));
});
test("owner-only active session consent and local-only explicit capture",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const api=read("app/api/communities/[id]/self-hosted-call/hearing/route.ts"),ui=read("components/converge-hearing-preview.tsx"),worker=read("infra/hearing/server.py");
 assert.match(api,/!access\.isOwner/);assert.match(api,/own-microphone-v1/);assert.match(api,/const fresh=await active/);assert.match(api,/total>HEARING_MAX_BYTES/);
 assert.match(ui,/getUserMedia\(\{audio:/);assert.match(ui,/if\(!consent\|\|phase!=="ready"/);assert.match(ui,/getTracks\(\)\.forEach/);
 assert.match(worker,/HF_HUB_OFFLINE/);assert.match(worker,/local_files_only=True/);assert.match(worker,/hmac\.compare_digest/);
});
