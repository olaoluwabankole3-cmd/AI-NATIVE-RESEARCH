import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createCommunityAdminClient } from "@/lib/community-access";

const root = "https://www.convergetents.com/unsubscribe";

function signature(id: string) {
  const secret = process.env.CONVERGE_UNSUBSCRIBE_SECRET;
  if (!secret || secret.length < 32) return null;
  return createHmac("sha256", secret).update("unsubscribe:" + id).digest("hex");
}

export function unsubscribeRecipient(token: string) {
  if (!/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(token)) return null;
  const [id, supplied] = token.split(".");
  const expected = signature(id);
  return expected && timingSafeEqual(Buffer.from(expected), Buffer.from(supplied)) ? id : null;
}

// Transactional security mail is separate. No campaigns may send without an
// independent verified opt-in record and a successful suppression check.
export async function promotionFooter(userId: string, verifiedOptIn: boolean) {
  if (!verifiedOptIn) return null;
  const client = await createCommunityAdminClient();
  const mac = signature(userId);
  if (!client || !mac) return null;
  const { data, error } = await client.from("email_suppressions")
    .select("user_id").eq("user_id", userId).maybeSingle();
  if (error || data) return null;
  const url = root + "?token=" + userId + "." + mac;
  return {
    text: "Unsubscribe from promotional emails at " + url,
    html: '<a href="' + url + '">Unsubscribe from promotional emails</a>',
    headers: { "List-Unsubscribe": "<" + url + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
  };
}
