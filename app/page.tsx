import Link from "next/link";
import { MarketingFooter } from "@/components/marketing-shell";
import { MarketingHeader } from "@/components/marketing-header";

export default function Home() {
  return (
    <main className="marketing-site cv-home">
      <MarketingHeader />
      <section className="cv-front">
        <div className="cv-front-copy">
          <h1>Research is a<br />group effort<span>.</span></h1>
          <p>Bring a question to a community. Compare evidence, learn from each other, and invite a specialist into the discussion.</p>
          <div className="cv-front-actions"><Link href="/communities">Explore communities ↗</Link><Link href="/sign-up">Create an account →</Link></div>
        </div>
        <figure className="cv-cover">
          <div className="cv-cover-art" aria-hidden="true" />
          <figcaption><small>Example research question</small><strong>What keeps small businesses from accessing credit?</strong></figcaption>
        </figure>
      </section>
      <section className="marketing-band">
        <div className="marketing-split">
          <div className="marketing-split__copy">
            <p className="marketing-eyebrow">A platform with room to grow</p>
            <h2 className="marketing-section-heading">Made for meaningful questions across <em>different kinds of work.</em></h2>
            <p>Converge is being developed for people and teams working through questions that need research, collaboration and considered judgement. The platform will continue to grow around real needs, rather than features for their own sake.</p>
            <ul className="marketing-check-list">
              <li><span>✓</span><span>Research groups exploring complex topics and evidence.</span></li>
              <li><span>✓</span><span>Organisations that want their shared knowledge and thinking to remain useful.</span></li>
              <li><span>✓</span><span>Specialised workspaces, including Converge Medical Intelligence for healthcare operations.</span></li>
            </ul>
            <div className="marketing-actions">
              <Link href="/for-organizations" className="marketing-text-link">Explore use cases <span>→</span></Link>
              <Link href="/medical-intelligence" className="marketing-text-link">Medical Intelligence <span>→</span></Link>
            </div>
          </div>
          <div className="marketing-diagram">
            <div className="marketing-diagram__top"><span>THE CONVERGE ECOSYSTEM</span><span className="marketing-diagram__status">Connected</span></div>
            <div style={{ display: "flex", justifyContent: "center", marginTop: 26 }}>
              <div className="marketing-diagram__node"><strong>Converge</strong><small>Shared identity and platform foundation</small></div>
            </div>
            <div className="marketing-diagram__line" style={{ margin: "0 auto" }} />
            <div className="marketing-diagram__branch marketing-diagram__branch--ecosystem">
              <div className="marketing-diagram__node"><strong>Research &amp; Collaboration</strong><small>Explore questions, review evidence, and work with people and specialist AI.</small></div>
              <div className="marketing-diagram__node"><strong>Training &amp; Education</strong><small>Run private classrooms where lecturers publish lessons and approved students can study them.</small></div>
              <div className="marketing-diagram__node"><strong>Applications &amp; Utilities</strong><small>Explore specialised tools, including Converge Medical Intelligence for healthcare operations.</small></div>
            </div>
            <div className="marketing-diagram__outcome">Connected experiences, with each workspace keeping its own appropriate access rules.</div>
          </div>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}
