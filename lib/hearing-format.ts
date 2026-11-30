export const HEARING_RATE=16000;
export const HEARING_MAX_SECONDS=20;
export const HEARING_MAX_BYTES=44+HEARING_RATE*2*HEARING_MAX_SECONDS;
export function validateHearingWav(bytes:Uint8Array){
 const b=Buffer.from(bytes);
 if(b.length<44+HEARING_RATE/2||b.length>HEARING_MAX_BYTES||b.toString("ascii",0,4)!=="RIFF"||b.readUInt32LE(4)!==b.length-8||b.toString("ascii",8,16)!=="WAVEfmt "||b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||b.readUInt32LE(24)!==HEARING_RATE||b.readUInt32LE(28)!==HEARING_RATE*2||b.readUInt16LE(32)!==2||b.readUInt16LE(34)!==16||b.toString("ascii",36,40)!=="data"||b.readUInt32LE(40)!==b.length-44||(b.length-44)%2)throw Error("Expected a short 16 kHz mono PCM WAV.");
 return b;
}
