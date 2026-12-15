import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Terms of service · Converge" };
export default function Page() {
  return <PolicyPage title="Terms of service" sections={[
  [
    "Using Converge",
    "Use an account you control. Keep sign-in links private. Under-18s need verified permission from a parent or guardian before registration. A teacher or invitation alone cannot give that permission."
  ],
  [
    "Research and communities",
    "Respect membership rules, permissions and confidentiality. Do not harass people, impersonate others, send spam, bypass access controls or share unlawful material. Ask participants before recording or sharing calls."
  ],
  [
    "Your work",
    "You retain rights in your original work. You allow Converge to store, process and display it to provide the features you use, including sharing with your selected audience and processing AI requests. Upload only content you have permission to use. Credit sources and follow licence terms."
  ],
  [
    "Check the evidence",
    "AI can invent citations or give inaccurate answers. Review sources and use qualified professional advice for medical, legal or financial decisions. Converge is not an emergency service."
  ],
  [
    "Cost, changes and account closure",
    "Access is currently free. Paid services would require a separate choice. We may restrict abuse, investigate complaints or interrupt service for maintenance. You can request review or delete your account in Settings. We will explain material changes before they take effect. These terms do not limit mandatory consumer rights."
  ]
]} />;
}
