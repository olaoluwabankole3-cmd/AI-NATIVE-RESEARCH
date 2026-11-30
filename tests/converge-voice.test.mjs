import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CONVERGE_VOICES,isVoiceId} from "../lib/converge-voice-presets.ts";
import {validateWav} from "../lib/converge-voice-format.ts";
function wav(samples=240){
 const b=Buffer.alloc(44+samples*2);
 b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);
 b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);
 b.writeUInt32LE(48000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(samples*2,40);
 return b;
}
test("only six configured voices are accepted and worker catalog matches",()=>{
 const python=readFileSync(new URL("../infra/voice/voice_engine.py",import.meta.url),"utf8");
 assert.equal(CONVERGE_VOICES.length,6);
 for(const v of CONVERGE_VOICES){assert.equal(isVoiceId(v.id),true);assert.ok(python.includes('"'+v.id+'":'));}
 assert.equal(isVoiceId("../secret"),false);assert.equal(isVoiceId("unknown"),false);
});
test("WAV guard accepts canonical 24kHz PCM and rejects malformed/oversized clips",()=>{
 assert.equal(validateWav(wav()).length,524);
 const stereo=wav();stereo.writeUInt16LE(2,22);assert.throws(()=>validateWav(stereo));
 const rate=wav();rate.writeUInt32LE(48000,24);assert.throws(()=>validateWav(rate));
 assert.throws(()=>validateWav(wav(720001)));
 assert.throws(()=>validateWav(wav(0)));
 assert.throws(()=>validateWav(Buffer.from("invalid")));
});
test("browser access limited to authorized fixed previews; no external TTS provider",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const api=read("app/api/communities/[id]/self-hosted-call/voice/route.ts"),service=read("lib/converge-voice.ts"),worker=read("infra/voice/server.py"),engine=read("infra/voice/voice_engine.py");
 assert.match(api,/!access\.canParticipate\|\|!access\.isOwner/);assert.match(api,/Object\.keys\(p\)\.some/);assert.match(api,/previewLocalVoice\(config,p\.voice\)/);assert.doesNotMatch(api,/synthesizeLocalVoice/);
 assert.match(service,/CONVERGE_LOCAL_VOICE!=="true"/);assert.match(service,/redirect:"error"/);
 assert.match(worker,/hmac\.compare_digest/);assert.match(worker,/HF_HUB_OFFLINE/);assert.match(engine,/acquire\(blocking=False\)/);assert.match(engine,/MAX_SECONDS = 30/);
});
