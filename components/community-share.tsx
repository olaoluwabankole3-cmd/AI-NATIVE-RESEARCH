"use client";

import { useState } from "react";

export function CommunityShare({ name, privateCommunity }: { name: string; privateCommunity: boolean }) {
  const [notice, setNotice] = useState("");
  async function share(copy: boolean) {
    const url = "https://www.convergetents.com" + location.pathname;
    try {
      if (!copy && navigator.share) {
        await navigator.share({ title: name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setNotice("Could not copy the link. You can copy it from the address bar.");
    }
  }
  return <details className="converge-community-manage-menu">
    <summary className="converge-community-action">Invite people</summary>
    <div className="converge-community-manage-menu__links p-3">
      <button type="button" onClick={() => void share(true)}>Copy link</button>
      <button type="button" onClick={() => void share(false)}>Share link</button>
      {privateCommunity && <p className="text-xs">People who follow this link still need approval to join.</p>}
      <p role="status" className="text-xs">{notice}</p>
    </div>
  </details>;
}
