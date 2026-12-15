import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Refund policy · Converge" };
export default function Page() {
  return <PolicyPage title="Refund policy" sections={[
  [
    "Current cost",
    "Converge currently charges no fees. There is no paid plan, automatic renewal or payment required to join a community. Your network provider may charge for data."
  ],
  [
    "An unexpected charge",
    "Do not share card details, PINs, passwords or bank codes. Contact your bank or payment provider promptly if you see an unfamiliar transaction. A payment requested by another member is not a Converge subscription."
  ],
  [
    "Before paid features launch",
    "We will publish prices, billing intervals, cancellation instructions and applicable refund procedures before accepting payment. You will need to opt in to any paid service. Your statutory consumer rights remain in place."
  ]
]} />;
}
