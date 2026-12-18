import Link from "next/link";
import {version,policies,preview} from "@/lib/beta";
import {notices} from "@/lib/policies";
import {ChangePreference} from "./privacy-choice";
import "@/app/beta/beta.css";
export function PolicyLinks(){
  return <nav className="beta-links" aria-label="Beta policies">{policies.map(p=><Link key={p} href={"/"+p}>{notices[p].title}</Link>)}</nav>
}
export function BetaPolicy({name}:{name:typeof policies[number]}){
  const policy=notices[name];
  return <main className="beta-paper">
    <div className="beta-doc">
      <Link href={preview?"/beta":"/"} className="beta-word">converge<span>.</span></Link>
      <p className="beta-kicker">Adult beta · Draft {version}</p>
      <h1>{policy.title}</h1><p className="beta-lead">{policy.intro}</p>
      {policy.sections.map(([heading,body])=><section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
      {name==="cookies"&&<ChangePreference/>}
      <PolicyLinks/><Link className="beta-link" href="/beta">← Beta access</Link>
    </div>
  </main>
}
