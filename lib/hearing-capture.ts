// Browser-only conversion. No conference tracks are read or mixed.
export async function recordingToWav(blob:Blob){
 if(blob.size===0||blob.size>4*1024*1024)throw Error("Invalid or oversized recording.");
 const context=new AudioContext();
 try{
  const decoded=await context.decodeAudioData(await blob.arrayBuffer());
  const seconds=Math.min(decoded.duration,20);
  if(seconds<0.25||decoded.duration>21)throw Error("Record a clip between 0.25 and 20 seconds.");
  const n=Math.min(320000,Math.floor(seconds*16000));
  const offline=new OfflineAudioContext(1,n,16000);
  const source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();
  const rendered=await offline.startRendering(),samples=rendered.getChannelData(0);
  const bytes=new ArrayBuffer(44+samples.length*2),v=new DataView(bytes);
  const str=(offset:number,text:string)=>{for(let i=0;i<text.length;i++)v.setUint8(offset+i,text.charCodeAt(i));};
  str(0,"RIFF");v.setUint32(4,bytes.byteLength-8,true);str(8,"WAVEfmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,"data");v.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const s=Math.max(-1,Math.min(1,samples[i]));v.setInt16(44+i*2,s<0?s*32768:s*32767,true);}
  return new Blob([bytes],{type:"audio/wav"});
 }finally{await context.close().catch(()=>undefined);}
}
