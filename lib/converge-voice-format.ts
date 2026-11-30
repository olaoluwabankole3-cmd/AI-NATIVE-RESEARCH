export function validateWav(bytes:Buffer){
 if(bytes.length<44||bytes.length>1440100||bytes.toString("ascii",0,4)!=="RIFF"||bytes.toString("ascii",8,12)!=="WAVE"||bytes.readUInt32LE(4)!==bytes.length-8)throw Error("Invalid speech output.");
 // The worker emits canonical PCM16 mono at 24 kHz.
 if(bytes.toString("ascii",12,16)!=="fmt "||bytes.readUInt32LE(16)!==16||bytes.readUInt16LE(20)!==1||bytes.readUInt16LE(22)!==1||bytes.readUInt32LE(24)!==24000||bytes.readUInt16LE(34)!==16||bytes.toString("ascii",36,40)!=="data"||bytes.readUInt32LE(40)!==bytes.length-44||bytes.length<=44||(bytes.length-44)%2!==0||bytes.length-44>24000*2*30)throw Error("Unexpected speech format.");
 return bytes;
}
