import {BetaPolicy} from "@/components/beta-policy";
import {notices} from "@/lib/policies";
export const metadata={title:notices.terms.title+" · Converge"};
export default function Page(){return <BetaPolicy name="terms"/>}
