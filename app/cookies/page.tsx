import {BetaPolicy} from "@/components/beta-policy";
import {notices} from "@/lib/policies";
export const metadata={title:notices.cookies.title+" · Converge"};
export default function Page(){return <BetaPolicy name="cookies"/>}
