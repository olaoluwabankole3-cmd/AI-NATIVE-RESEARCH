import LegalPage from "@/components/legal-page";

export const metadata = { title: "Terms and Conditions | Converge" };
const sections = [
  [
    "",
    "These terms govern your use of Converge at www.convergetents.com. By creating an account or using the service, you agree to these terms. Please read the Privacy Policy before joining. Contact the Converge team at olaoluwabankole3@gmail.com with any questions."
  ],
  [
    "1. Who may participate",
    "You must be at least 18 and legally able to agree to these terms. Where invitations are required, use only the invitation intended for you. Do not sell, transfer or share a personal invitation.",
    "A community link does not guarantee membership or access to restricted topics. If you do not agree to these terms, stop using the service. You can contact us to request your information or close your account."
  ],
  [
    "2. Accounts and access",
    "Provide accurate information and keep your sign-in details private. Tell us promptly at olaoluwabankole3@gmail.com if you suspect someone has accessed your account. Do not use another person’s account or pretend to represent someone without permission.",
    "Community owners and moderators may apply additional rules and approve or refuse access to particular topics. Membership of a community does not automatically entitle you to enter every topic, lesson or call. Respect access decisions and report concerns to support."
  ],
  [
    "3. Responsible participation",
    "Do not harass, threaten, discriminate against or deceive others. Do not post unlawful material, spam, malicious software or content that infringes someone else’s rights. Do not collect members’ information without permission, interfere with calls or try to bypass security or access restrictions.",
    "Use only non-sensitive material you have permission to share. Do not upload patient records, identifiable research data, confidential documents, children’s personal information, passwords or access keys. Obtain all necessary permissions before recording, transcribing or distributing a call or private conversation."
  ],
  [
    "4. Fees and refunds",
    "The beta is free. No payment details, subscriptions or automatic renewals are required. There are no beta fees to refund. We will explain any future prices, cancellation and refund terms before you choose a paid plan. Joining the beta does not authorise future charges."
  ],
  [
    "5. Your work and other people’s rights",
    "You retain your rights in your contributions. You give us a non-exclusive, worldwide, royalty-free licence to store, copy, transmit, display and process them only as needed to provide and secure Converge. This includes using service providers to deliver collaboration and AI features. The licence lasts only as long as needed for those purposes, including permitted retention described in the Privacy Policy.",
    "Access to a discussion does not grant permission to publish another person’s work. Agree on authorship, attribution and publication rights before distributing joint research. Respect source licences and cite original work. We and our licensors retain rights in the platform and its branding."
  ],
  [
    "6. AI, research and teaching",
    "AI specialists may respond automatically. Generated answers can contain errors, invented sources, biased interpretations or incorrect calculations. Check citations, figures and conclusions against original evidence. Human researchers and lecturers remain responsible for reviews, grades and publication decisions. Follow your institution’s rules on academic integrity, ethics approval and disclosure of AI assistance.",
    "Converge does not provide professional advice or emergency assistance. Do not use AI output alone to make decisions that materially affect another person."
  ],
  [
    "7. Service changes and account closure",
    "The beta may change, lose data or become unavailable. Keep independent copies of important work. We may restrict content or suspend access to address misuse, safety concerns or legal requirements. Where practicable, we will explain the reason. You can request a review at olaoluwabankole3@gmail.com.",
    "You may stop using Converge at any time and delete your account in Settings or contact support. We will give reasonable notice where practicable if we end the beta. We will notify you of material changes to these terms and ask you to accept the revised terms before continuing."
  ],
  [
    "8. Responsibility and disputes",
    "We do not guarantee uninterrupted access or the accuracy of members’ contributions or AI responses. Nothing in these terms excludes liability that cannot lawfully be excluded or limits mandatory consumer rights.",
    "Please contact olaoluwabankole3@gmail.com so we can try to resolve any dispute. You retain any rights under applicable law to seek a remedy or bring proceedings where you live."
  ]
];

export default function Page() {
  return <LegalPage title="Terms and Conditions" sections={sections} />;
}
