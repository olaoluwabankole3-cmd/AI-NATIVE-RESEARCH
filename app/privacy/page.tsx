import {BetaPolicy} from "@/components/beta-policy";
import {notices} from "@/lib/policies";
export const metadata={title:notices.privacy.title+" · Converge"};
export default function Page(){return <BetaPolicy name="privacy"/>}
