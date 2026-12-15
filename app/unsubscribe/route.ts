import { unsubscribeRecipient } from "@/lib/promotion";
import { createCommunityAdminClient } from "@/lib/community-access";

function page(message: string, status = 200, confirm = false) {
  const form = confirm ? '<form method="post"><button type="submit">Unsubscribe</button></form>' : "";
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Converge email preferences</title><main><h1>Converge email preferences</h1><p>${message}</p>${form}<a href="/privacy/requests">Manage data requests</a></main></html>`, {
    status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex", "Content-Security-Policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'" }
  });
}

function recipient(request: Request) {
  return unsubscribeRecipient(new URL(request.url).searchParams.get("token") ?? "");
}

export function GET(request: Request) {
  return recipient(request) ? page("Stop promotional emails. Account and security emails will continue.", 200, true)
    : page("Use your email link or manage your preferences in Data requests.", 400);
}

export async function POST(request: Request) {
  const user_id = recipient(request);
  if (!user_id) return page("This link is invalid. Use Data requests instead.", 400);
  const admin = await createCommunityAdminClient();
  if (!admin) return page("Preferences are unavailable. Please try again later.", 503);
  const { error } = await admin.from("email_suppressions").insert({ user_id });
  return error && error.code !== "23505" ? page("Could not confirm your preference. Try again later.", 503)
    : page("Promotional emails are disabled. Account and security emails will continue.");
}
