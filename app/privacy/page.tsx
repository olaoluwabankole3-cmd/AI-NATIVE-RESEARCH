import LegalPage from "@/components/legal-page";

export const metadata = { title: "Privacy Policy | Converge" };
const sections = [
  [
    "",
    "This policy explains how we handle personal information when you visit www.convergetents.com, join a community, take a course or work on research with other people and AI specialists."
  ],
  [
    "1. Who is responsible",
    "Converge operates this platform and determines how personal information is used to provide its services. For privacy requests, account help or questions about this policy, contact the Converge team at olaoluwabankole3@gmail.com."
  ],
  [
    "2. Accounts and invitations",
    "We use your email address, account identifier, sign-in method and verification records to create and protect your account. If you use a password, Supabase manages password authentication. You may also choose a display name, profile photo and biography.",
    "When you use a community invitation, we may process the invite link, your account ID and your membership request so the community can manage access. For new registrations, we use your date of birth to check your age without saving the date. We temporarily match a coded email address to your sign-in method for five minutes. We keep the time of your adult declaration and the terms version with your account. The beta is for adults aged 18 or older."
  ],
  [
    "3. Signing in with Google",
    "If you choose Google, Google shares an account identifier, email address, verification status and available profile details such as your name and picture with our authentication service. We use these details to identify you, sign you in and populate your profile. Your chosen profile details may appear beside your contributions.",
    "Google handles your Google password. Signing in does not give Converge permission to read your Gmail messages, Google Drive files or contacts. We do not sell Google sign-in data or use it for advertising.",
    "You can remove Converge’s access in your Google Account under third-party connections. This does not delete your Converge account. If Google is your only way to sign in, arrange another sign-in method or contact support before disconnecting it."
  ],
  [
    "4. Technical information",
    "Our hosting and authentication services may log IP addresses, browser and device details, request times and errors. We use these records to keep accounts secure, investigate abuse and troubleshoot failures."
  ],
  [
    "5. What you share and who can see it",
    "We store messages, membership requests, topic contributions, research questions, sources, reviews, findings and conclusions so participants can work together. We also store lessons, quizzes, submissions, feedback and results to deliver training and track progress.",
    "Public profiles and material posted publicly may be visible outside your community. Community and topic permissions determine who can read restricted discussions. Owners and moderators can manage access requests. Lecturers can review submissions and results for their classes. Direct messages are available to their recipients. Anyone who can view material may keep a copy."
  ],
  [
    "6. AI specialists and tutors",
    "When you ask for AI help or a specialist responds automatically in a shared discussion, we may send relevant messages, lessons, submissions, research materials and instructions to an AI provider. This can include contributions from other participants. We may store the response with the discussion or activity that prompted it.",
    "Providers may include Groq, Google Gemini and OpenRouter, which may route requests to other model providers. If a request fails, another provider may receive the same material. Use fictional or non-sensitive examples. Do not include private records, credentials or information that identifies research participants."
  ],
  [
    "7. Voice and video calls",
    "Cloudflare processes call connections, participant identifiers, connection quality information and audio or video you choose to transmit. Other participants can hear or see what you share. You can mute yourself, turn off video, leave the call or revoke browser permissions. Other people may still make copies outside our control."
  ],
  [
    "8. Other recipients",
    "Vercel hosts the website. Supabase provides authentication, database and file storage services. Brevo delivers account emails. Your browser may contact jsDelivr to load calling software, which can disclose your IP address and browser details to that service.",
    "Authorised personnel may access relevant records to resolve support requests, investigate abuse or secure the service. We may disclose information when legally required or when necessary and lawful to protect people or defend legal claims."
  ],
  [
    "9. Why we process personal information",
    "We process information needed to provide the service you request, including account access and collaboration. We also process limited technical records for our legitimate interests in protecting members and preventing abuse, subject to your rights. We process information when required by law and ask for consent where required. You may withdraw consent without affecting prior lawful processing."
  ],
  [
    "10. Cookies and device storage",
    "We use cookies and similar browser storage to maintain your session, confirm your email and support password recovery. Blocking these may prevent sign-in. Google and other providers may use their own cookies when you use their services.",
    "We store the floating menu position in your browser so it stays where you move it between pages. You can clear this preference by removing site data in your browser. This may also sign you out."
  ],
  [
    "11. Retention, transfers and security",
    "We keep account information while your account is active and shared work while it remains part of a conversation, course or research record. Deletion can remove work shared with others, including communities you own. Check the deletion notice in Settings first. Other members may retain copies. Backup copies may persist until they rotate out. We retain security and dispute records only as long as needed to investigate incidents, resolve claims or meet legal obligations.",
    "Our providers may process data outside your country. Where required, we use appropriate transfer safeguards. Contact us for information about destinations and safeguards. We use authentication and access controls to protect your information. No online service can guarantee complete security."
  ],
  [
    "12. Your choices and rights",
    "You can edit your profile or request account deletion through Settings under Account management. If you cannot sign in, email olaoluwabankole3@gmail.com. We may need to verify your identity. Never send a password or one-time code.",
    "Depending on applicable law, you may request access, a copy, correction, deletion, restriction or transfer of your information, object to processing or withdraw consent. You may complain to your local data protection authority, including the Nigeria Data Protection Commission where applicable."
  ],
  [
    "13. Children and policy updates",
    "The beta is for adults aged 18 or older. If you believe a child has joined or their information has been shared, contact olaoluwabankole3@gmail.com so we can investigate and take appropriate action. We will notify members of material changes and request fresh consent where required."
  ]
];

export default function Page() {
  return <LegalPage title="Privacy Policy" sections={sections} />;
}
