import Link from "next/link";

const email = "olaoluwabankole3@gmail.com";

export default function LegalPage({ title, sections }: { title: string; sections: string[][] }) {
  return (
    <main style={{ background: "#fff", color: "#111", minHeight: "100vh", overflowWrap: "anywhere" }}>
      <article style={{ maxWidth: 760, margin: "auto", padding: "32px 22px 100px", font: "17px/1.65 system-ui, sans-serif" }}>
        <Link style={{ color: "black", fontWeight: 700 }} href="/">← Converge</Link>
        <h1 style={{ fontSize: "clamp(1.85rem,5vw,2.4rem)", lineHeight: 1.2, margin: "32px 0 12px", fontWeight: 700 }}>{title}</h1>
        <p>Effective 21 December 2026</p>
        {sections.map(([heading, ...paragraphs]) => (
          <section key={heading}>
            {heading && <h2 style={{ fontWeight: 700, fontSize: "1.2em", lineHeight: 1.35, marginTop: 28 }}>{heading}</h2>}
            {paragraphs.map(text => {
              const [before, after] = text.split(email);
              return <p key={text} style={{ marginTop: 14 }}>{before}{after !== undefined && <><a href={"mailto:" + email} style={{color: "black", textDecoration: "underline"}}>{email}</a>{after}</>}</p>;
            })}
          </section>
        ))}
        <nav aria-label="Legal" style={{marginTop: 32, textDecoration:"underline"}}>
          <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms and Conditions</Link>
        </nav>
      </article>
    </main>
  );
}
