import { randomBytes } from "node:crypto";
import { checkRegistration, type RegistrationCheck } from "@/lib/auth/registration";
import { createCommunityAdminClient } from "@/lib/community-access";

const headers = { "Cache-Control": "private, no-store" };
function fail(error: string, status = 400) {
  return Response.json({ error }, { status, headers });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail("Invalid origin.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
      Number(request.headers.get("content-length")) > 2048) return fail("Invalid request.");
  const data: RegistrationCheck = await request.json().catch(() => null);
  const reason = checkRegistration(data);
  if (reason) return fail(reason);

  const unavailable = "We couldn’t confirm your eligibility. Please try again shortly.";
  try {
    const db = await createCommunityAdminClient();
    if (!db) return fail(unavailable, 503);
    const ticket = randomBytes(32).toString("hex");
    const { error } = await db.rpc("record_registration_check", {
      p_email: data.email.trim(), p_provider: data.provider, p_ticket: ticket,
    });
    if (error) return fail(unavailable, 503);
    return Response.json(data.provider === "email" ? { ticket } : { ok: true }, { headers });
  } catch {
    return fail(unavailable, 503);
  }
}
