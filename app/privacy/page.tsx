import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Privacy policy · Converge" };
export default function Page() {
  return <PolicyPage title="Privacy policy" sections={[
  [
    "Who handles your data",
    "Converge is a platform for research, training and community discussions. The operator’s registered details and public contact address are awaiting confirmation. This draft is for review before launch."
  ],
  [
    "What we use and why",
    "We use your email and account identifier for sign-in, recovery and account requests. If you choose Google sign-in, Google supplies account information such as your email and profile. You can leave optional profile details blank. We process posts, messages, evidence, assignments and membership records to deliver the features you use. Training staff can see submissions and learning activity for their classes."
  ],
  [
    "What others see",
    "Your profile visibility and community membership affect who can see your contributions. People you message can keep copies. Invite links identify a community and may be forwarded. Private membership still requires approval. Never post passwords, private patient records or other people’s confidential information."
  ],
  [
    "AI and calls",
    "When you or another participant invokes AI, relevant discussion text and evidence can be sent to a configured provider such as Groq, Google, OpenAI or OpenRouter. Voice features may send text for speech generation. Call participants can receive your audio or video when enabled. Calls may use a direct connection that reveals your network address to peers, or Cloudflare infrastructure. You can decline microphone and camera permissions."
  ],
  [
    "Service providers and locations",
    "Vercel hosts the application. Supabase provides authentication and storage. Cloudflare supplies call services and jsDelivr delivers call software. External profile images can disclose your network address to their hosts. Processing may occur outside your country. Provider locations, transfer safeguards and retention schedules require confirmation before launch."
  ],
  [
    "Choice and retention",
    "We rely on providing the service you request for account and collaboration functions, legitimate interests for proportionate security measures, and permission for optional device preferences. Logs can include timestamps, network addresses and errors. Account data is kept while needed to run the account. Some records may remain for security, legal duties or backup recovery. Deletion cannot recall copies others have made."
  ],
  [
    "Children and your rights",
    "Under-18 registration requires a verified parent or guardian. Do not enter a child’s details in a review request. You may ask to access, correct, export or delete data, restrict processing, object, or withdraw permission. You can also complain to your local data protection authority. See Data requests below."
  ]
]} />;
}
