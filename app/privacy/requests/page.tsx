"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { PolicyLinks } from "@/components/policy-links";

const choices = {
  access: "Access my information", correction: "Correct my information",
  export: "Get a copy of my data", deletion: "Request deletion of my data",
  objection: "Object to or restrict processing", unsubscribe: "Stop promotional email",
  guardian_review: "Request a parent or guardian review", guardian_withdrawal: "Withdraw guardian permission"
};

export default function Requests() {
  const [kind, choose] = useState("");
  const [message, report] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!Object.hasOwn(choices, kind) || busy) return;
    setBusy(true);
    report("");
    try {
      const client = createClient();
      const { data: { user } } = await client.auth.getUser();
      if (!user) return report("Sign in with your own account, then return here.");
      if (!user.email_confirmed_at) return report("Confirm your own email first.");
      if (kind === "unsubscribe") {
        const { error } = await client.from("email_suppressions").insert({ user_id: user.id });
        if (error && error.code !== "23505") throw error;
        return report("Promotional email disabled for this account.");
      }
      const { error } = await client.from("privacy_requests").insert({ kind });
      if (error?.code === "23505") return report("You already have an open request of this kind.");
      if (error) throw error;
      report("Request received for review. No account data has been deleted or access granted.");
    } catch { report("We could not confirm receipt. Please try again later."); }
    finally { setBusy(false); }
  }
  return <main className="policy-page">
    <Link href="/">Converge</Link>
    <h1>Data requests</h1>
    <p>Use your own confirmed account. We use your account identifier, request type, status and time to review your request. Do not submit a child’s details or identity documents here.</p>
    <p><Link href="/sign-in?redirect=%2Fprivacy%2Frequests">Sign in</Link> or <Link href="/sign-up?redirect=%2Fprivacy%2Frequests">create an adult account</Link>.</p>
    <form onSubmit={send}>
      <label>What would you like to do?
        <select required value={kind} disabled={busy} onChange={e => { choose(e.target.value); report(""); }}>
          <option value="">Choose a request</option>
          {Object.entries(choices).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {kind === "guardian_review" && <p>Only a parent or legal guardian should apply. This begins a review. It does not verify your authority or register a child. Child access remains closed pending verification and consent.</p>}
      {kind === "unsubscribe" && <p>Security, sign-in and password recovery messages are separate from promotions.</p>}
      <button disabled={busy}>{busy ? "Submitting…" : "Submit request"}</button>
      <p role="status">{message}</p>
    </form>
    <h2>Delete your account yourself</h2>
    <p>Review what will be removed before confirming in <Link href="/settings#account-deletion">account settings</Link>. Deleting an account can remove shared work and open requests.</p>
    <PolicyLinks />
  </main>;
}
