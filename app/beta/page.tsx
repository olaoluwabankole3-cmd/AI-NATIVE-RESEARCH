import {BetaEntry} from "@/components/beta-entry";
import {PolicyLinks} from "@/components/beta-policy";
import "./beta.css";
export const metadata={title:"Beta access · Converge",robots:{index:false,follow:false}};
export default function BetaPage(){
  return <main className="beta-paper"><div className="beta-wrap"><BetaEntry/><PolicyLinks/></div></main>
}
