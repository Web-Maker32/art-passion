import { fromPolicySections, PolicyPage } from "@/components/content/policy-page";
import { privacyPolicyIntro, privacyPolicySections } from "@/lib/content/legal";
import { contentMetadata } from "@/lib/content/metadata";

export const metadata = contentMetadata({
  title: "Privacy policy",
  description:
    "What information Art Passion collects when you place an order, why it is needed, how long it is kept, and how to ask about, correct or remove your details.",
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <PolicyPage
      intro={privacyPolicyIntro}
      sections={fromPolicySections(privacyPolicySections())}
      title="Privacy policy"
      whatsappMessage="Hello Art Passion! I have a question about my information."
    />
  );
}
