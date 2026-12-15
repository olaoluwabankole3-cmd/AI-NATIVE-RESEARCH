import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Cookie policy · Converge" };
export default function Page() {
  return <PolicyPage title="Cookie policy" sections={[
  [
    "Essential storage",
    "Supabase uses browser cookies for sessions and temporary sign-in verification. They allow you to sign in, follow confirmation links and recover your account. Session cookies may refresh while you use Converge. Sign out on shared devices. Blocking these cookies can prevent sign-in."
  ],
  [
    "Your storage choice",
    "We store your selection locally under converge.preferences.v1 until you change it or clear site data. Essential only leaves optional preferences off. You can change the choice on this page at any time."
  ],
  [
    "Optional navigation position",
    "Allow preferences saves the floating menu coordinates on this device under converge.mobileNavigationPosition. Choosing Essential only removes that saved position. You can still move the menu while using a page."
  ],
  [
    "Other services",
    "Google sign-in and calls connect to third-party services when used. Their own storage practices can apply. No advertising or marketing analytics script was identified in the application code reviewed for this release."
  ]
]} />;
}
