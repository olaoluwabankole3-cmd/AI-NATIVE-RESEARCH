import Link from "next/link";
import { PolicyLinks } from "./policy-links";

export function PolicyPage({ title, sections }: { title: string; sections: string[][] }) {
  return <main className="policy-page">
    <Link href="/">Converge</Link>
    <h1>{title}</h1><p>Draft for review · 15 December 2026</p>
    {sections.map(([heading, text]) => <section key={heading}><h2>{heading}</h2><p>{text}</p></section>)}
    <PolicyLinks />
  </main>;
}
