"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export const positionKey = "converge.mobileNavigationPosition";
const choiceKey = "converge.preferences.v1";

export function preferencesAllowed() {
  try { return localStorage.getItem(choiceKey) === "allow"; }
  catch { return false; }
}

export function PrivacyControls() {
  const path = usePathname();
  const [visible, show] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const sync = () => {
      try {
        const value = localStorage.getItem(choiceKey);
        if (value === "essential") localStorage.removeItem(positionKey);
        show(value !== "allow" && value !== "essential");
      } catch { show(true); }
    };
    sync();
    const changed = (event: StorageEvent) => { if (!event.key || event.key === choiceKey) sync(); };
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener("storage", changed);
    };
  }, []);
  function save(allow: boolean) {
    try {
      localStorage.setItem(choiceKey, allow ? "allow" : "essential");
      if (!allow) localStorage.removeItem(positionKey);
      setNotice(allow ? "Navigation preferences enabled." : "Only essential storage enabled.");
    } catch { setNotice("Storage unavailable. Preferences will not be saved."); }
    show(false);
  }
  return <>
    <button className="skip-converge" onClick={() => {
      const main = document.querySelector("main h1, main [role=heading]") ?? document.querySelector("main") ?? document.querySelector("h1");
      if (main instanceof HTMLElement) { main.tabIndex = -1; main.focus(); }
    }}>Skip to content</button>
    <span className="sr-only" role="status">{notice}</span>
    {visible && path !== "/cookies" && <section className="privacy-banner" aria-label="Cookie choices">
      <strong>Remember your menu position?</strong>
      <p>We use essential cookies for sign-in. With your permission, we can also save where you move the menu on this device. <Link href="/cookies">Cookie settings</Link></p>
      <div><button onClick={() => save(false)}>Essential only</button><button onClick={() => save(true)}>Allow preferences</button></div>
    </section>}
    {path === "/cookies" && <div className="privacy-banner" aria-label="Cookie settings" role="region">
      <strong>Choose storage for this device</strong>
      <div><button onClick={() => save(false)}>Essential only</button><button onClick={() => save(true)}>Allow preferences</button></div>
      <p role="status">{notice}</p>
    </div>}
  </>;
}
