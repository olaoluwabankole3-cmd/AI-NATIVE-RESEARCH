// Narrow adapter for pinned LiveKit UMD bundle. No secrets and no network CDN.
export type MediaSource="camera"|"microphone"|"screen_share"|"screen_share_audio";
export type MediaTrack={kind:string;sid?:string;attach:(el?:HTMLMediaElement)=>HTMLMediaElement;detach:(el?:HTMLMediaElement)=>unknown};
export type Publication={track?:MediaTrack;isMuted:boolean;source:MediaSource;trackSid:string};
export type Participant={identity:string;name?:string;isSpeaking:boolean;isMicrophoneEnabled:boolean;isCameraEnabled:boolean;isScreenShareEnabled:boolean;trackPublications:Map<string,Publication>;getTrackPublication:(source:MediaSource)=>Publication|undefined};
export type LocalParticipant=Participant&{setMicrophoneEnabled:(on:boolean)=>Promise<unknown>;setCameraEnabled:(on:boolean)=>Promise<unknown>;setScreenShareEnabled:(on:boolean,opts?:{audio:boolean})=>Promise<unknown>};
export type ConferenceRoom={
 localParticipant:LocalParticipant;remoteParticipants:Map<string,Participant>;state:string;canPlaybackAudio:boolean;
 connect:(url:string,token:string,opts?:{autoSubscribe:boolean})=>Promise<void>;disconnect:(stopTracks?:boolean)=>Promise<void>;
 on:(event:string,fn:(...args:unknown[])=>void)=>ConferenceRoom;off:(event:string,fn:(...args:unknown[])=>void)=>ConferenceRoom;
 startAudio:()=>Promise<void>;switchActiveDevice:(kind:MediaDeviceKind,id:string)=>Promise<boolean>;
};
type SDK={Room:new(opts:{adaptiveStream:boolean;dynacast:boolean})=>ConferenceRoom};
type LKWindow=Window&{LivekitClient?:SDK};
let loading:Promise<SDK>|null=null;
export function loadConferenceSDK():Promise<SDK>{
 if(typeof window==="undefined")return Promise.reject(Error("Browser required."));
 const get=()=> (window as LKWindow).LivekitClient;
 if(get()?.Room)return Promise.resolve(get()!);
 if(loading)return loading;
 loading=new Promise<SDK>((resolve,reject)=>{
  const script=document.createElement("script");script.src="/vendor/livekit-client-2.25.0.umd.min.js";script.async=true;
  const cleanup=()=>{window.clearTimeout(timer);script.onload=null;script.onerror=null;};
  const fail=()=>{cleanup();script.remove();loading=null;reject(Error("Local conference SDK unavailable. Run the documented SDK setup."));};
  const timer=window.setTimeout(fail,15000);
  script.onload=()=>{const sdk=get();if(!sdk?.Room){fail();return;}cleanup();resolve(sdk);};
  script.onerror=fail;document.head.appendChild(script);
 });
 return loading;
}
export function participantLabel(p:Participant,local:boolean){
 if(local)return "You";
 if(/^converge-ai-[a-f0-9-]{36}$/i.test(p.identity))return "Converge AI · Synthetic voice";
 return p.name?.trim().slice(0,80)||"Participant "+p.identity.slice(-6);
}
export function formatElapsed(seconds:number){
 const n=Math.max(0,Math.floor(seconds));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,"0")).join(":");
}
