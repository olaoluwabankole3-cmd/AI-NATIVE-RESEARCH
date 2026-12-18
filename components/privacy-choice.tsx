"use client";
import {useEffect,useState} from "react";
import {preferenceKey,positionKey} from "@/lib/beta";
export function PrivacyChoice(){
  const [open,setOpen]=useState(false);
  const [note,setNote]=useState("");
  useEffect(()=>{
    const reopen=()=>setOpen(true);
    window.addEventListener("converge-preferences",reopen);
    try{setOpen(!["essential","remember"].includes(localStorage.getItem(preferenceKey)??""))}catch{setOpen(true)}
    return ()=>window.removeEventListener("converge-preferences",reopen);
  },[]);
  function choose(remember:boolean){
    try{
      if(!remember)localStorage.removeItem(positionKey);
      localStorage.setItem(preferenceKey,remember?"remember":"essential");
      setNote(remember?"Menu position will be remembered.":"Essential storage only.");
    }catch{setNote("Browser storage is unavailable. Optional storage is off.")}
    setOpen(false);
  }
  return open?<aside className="beta-storage" aria-label="Cookie preferences">
    <div><strong>Storage on this device</strong><p>We use essential cookies for sign-in. May we also remember where you move the floating menu? <a href="/cookies">Cookie policy</a></p></div>
    <div><button type="button" onClick={()=>choose(false)}>Essential only</button><button type="button" onClick={()=>choose(true)}>Allow preferences</button></div>
  </aside>:<span role="status" className="sr-only">{note}</span>
}
export function ChangePreference(){
  return <button className="beta-link" onClick={()=>{window.dispatchEvent(new Event("converge-preferences"));window.scrollTo({top:0,behavior:"instant"})}}>Change cookie preferences</button>
}
