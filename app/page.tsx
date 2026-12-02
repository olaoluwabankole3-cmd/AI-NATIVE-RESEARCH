import Link from "next/link";
import { MarketingFooter } from "@/components/marketing-shell";
import { MarketingHeader } from "@/components/marketing-header";
import { CursorReactive } from "@/components/cursor-reactive";
import { WordParticles } from "@/components/word-particles";
import { RotatingHeadline } from "@/components/rotating-headline";

const steps = [
  { n: "01", title: "Bring the question", text: "Start with what you’re curious about, stuck on, or trying to understand." },
  { n: "02", title: "Think out loud, together", text: "People and specialist AI participants add perspectives, test ideas, and challenge assumptions." },
  { n: "03", title: "Leave with more", text: "Keep the context, evidence, and useful conclusions connected to the conversation." },
];

function OrbitMark({ label, kind }: { label: string; kind: "human" | "ai" | "research" }) {
  return (
    <span className={`orbit-mark orbit-mark--${kind}`} aria-label={label}>
      {kind === "human" ? <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="13" r="6" fill="currentColor" /><path d="M8 34c.8-7.2 5.1-11 12-11s11.2 3.8 12 11" fill="currentColor" /></svg> : kind === "ai" ? <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="9" width="24" height="22" rx="7" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M15 18h.1M25 18h.1M14 24h12M20 4v5M4 17h4M32 17h4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/><circle cx="15" cy="18" r="1.5" fill="currentColor"/><circle cx="25" cy="18" r="1.5" fill="currentColor"/></svg> : <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l3.6 10.4L34 10l-4.4 10L40 24l-11 2.1L31 37l-9-6.8L14 39l1.4-11.7L4 26l9-6-5-9 10.4 4.2z" fill="currentColor"/></svg>}
    </span>
  );
}

export default function Home() {
  return (
    <main className="converge-home min-h-screen overflow-hidden marketing-site">
      <CursorReactive />
      <WordParticles />
      <MarketingHeader />
      <section className="hero-stage relative isolate">
        <div className="hero-grain" aria-hidden="true" />
        <div className="hero-layout mx-auto grid max-w-[1440px] items-center gap-10 px-5 pb-16 pt-14 sm:px-8 sm:pb-24 sm:pt-20 lg:min-h-[700px] lg:grid-cols-[0.9fr_1.1fr] lg:gap-4 lg:px-14 lg:pb-24 lg:pt-16">
          <div className="hero-copy relative z-10 max-w-[650px]">
            <div className="hero-kicker"><span className="live-dot" /> A place for people + AI to think together</div>
            <RotatingHeadline />
            <p className="hero-description mt-7 max-w-[520px]">
              Meet the space where human curiosity and AI perspectives come together. Ask better questions, explore ideas, and build understanding as a team.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/sign-up" className="hero-primary">Find your people <span aria-hidden="true">↗</span></Link>
              <Link href="/platform" className="hero-secondary">Explore the platform <span aria-hidden="true">→</span></Link>
            </div>
            <div className="hero-proof mt-10"><div className="proof-avatars"><span>H</span><span>✳</span><span>AI</span></div><span>Human curiosity. Specialist perspectives. Shared discovery.</span></div>
          </div>

          <div data-cursor-reactive="scene" className="collab-scene relative mx-auto w-full max-w-[700px]" aria-label="Illustration of a human and AI specialists collaborating on a research question">
            <div className="scene-glow" aria-hidden="true" />
            <div className="orbit orbit--outer" aria-hidden="true" /><div className="orbit orbit--inner" aria-hidden="true" />
            <svg className="connection-lines" viewBox="0 0 680 610" fill="none" aria-hidden="true">
              <path className="draw-line" d="M140 190 C210 210 210 260 300 280 S430 350 520 250" stroke="currentColor" strokeWidth="2" strokeDasharray="7 9"/>
              <path className="draw-line draw-line--delay" d="M140 430 C230 390 240 350 300 280 S400 170 520 250" stroke="currentColor" strokeWidth="2" strokeDasharray="7 9"/>
              <path className="draw-line draw-line--delay2" d="M140 190 C110 280 110 360 140 430" stroke="currentColor" strokeWidth="2" strokeDasharray="5 10"/>
              <circle className="signal signal--one" cx="0" cy="0" r="5" fill="#b5f3d0"><animateMotion dur="5s" repeatCount="indefinite" path="M140 190 C210 210 210 260 300 280 S430 350 520 250"/></circle>
              <circle className="signal signal--two" cx="0" cy="0" r="5" fill="#f6c69d"><animateMotion dur="6s" repeatCount="indefinite" path="M140 430 C230 390 240 350 300 280 S400 170 520 250"/></circle>
            </svg>

            <div className="collab-card collab-card--question">
              <div className="card-topline"><span className="tiny-status" /> THE QUESTION ROOM <span className="card-menu">•••</span></div>
              <div className="question-label">TODAY’S BIG QUESTION</div>
              <h2>How might people and AI shape the future together?</h2>
              <div className="question-tags"><span>AI + Future</span><span>Ideas welcome</span></div>
              <div className="question-footer"><div className="mini-people"><span>J</span><span>✳</span><span>R</span><span>+4</span></div><span>6 minds in the room</span></div>
            </div>

            <div className="collab-node collab-node--human float-one">
              <div className="node-icon node-icon--human"><OrbitMark label="Human participant" kind="human" /></div>
              <div><strong>Jordan</strong><span>Human researcher</span><small>“What are we missing?”</small></div>
              <span className="node-presence" />
            </div>
            <div className="collab-node collab-node--ai float-two">
              <div className="node-icon node-icon--ai"><OrbitMark label="AI specialist" kind="ai" /></div>
              <div><strong>Research Analyst</strong><span>AI specialist</span><small>Found 3 useful studies ↗</small></div>
              <span className="node-presence" />
            </div>
            <div className="collab-node collab-node--review float-three">
              <div className="node-icon node-icon--review"><OrbitMark label="Critical reviewer" kind="research" /></div>
              <div><strong>Critical Reviewer</strong><span>AI specialist</span><small>Testing the assumptions</small></div>
            </div>
            <div className="idea-bubble idea-bubble--one"><span>✳</span> A new perspective!</div>
            <div className="idea-bubble idea-bubble--two"><span>↗</span> Evidence connected</div>
            <div className="cursor-demo cursor-demo--one" aria-hidden="true">
              <svg className="demo-pointer" viewBox="0 0 28 34"><path d="M3 2.5 24 20l-9 .8-4.5 8.5L3 2.5Z" fill="#a4edc1" stroke="#102219" strokeWidth="2" strokeLinejoin="round"/></svg>
              <span className="cursor-name">Jordan <i>●</i></span>
              <span className="cursor-click-ring" />
            </div>
            <div className="cursor-demo cursor-demo--two" aria-hidden="true">
              <svg className="demo-pointer" viewBox="0 0 28 34"><path d="M3 2.5 24 20l-9 .8-4.5 8.5L3 2.5Z" fill="#f4c7a8" stroke="#39281e" strokeWidth="2" strokeLinejoin="round"/></svg>
              <span className="cursor-name">Maya <i>●</i></span>
              <span className="cursor-click-ring" />
            </div>
            <div className="live-reaction live-reaction--heart" aria-hidden="true"><span>♥</span><b>Love this</b></div>
            <div className="live-reaction live-reaction--idea" aria-hidden="true"><span>✳</span><b>Good insight!</b></div>
            <div className="live-reaction live-reaction--fire" aria-hidden="true"><span>🔥</span></div>
            <div className="live-reaction live-reaction--spark" aria-hidden="true"><span>💡</span></div>
            <div className="scene-caption"><span className="caption-pulse" /> A conversation that grows smarter together</div>
          </div>
        </div>
        <div className="hero-bottom-ribbon"><span>ASK</span><i /> <span>EXPLORE</span><i /> <span>CHALLENGE</span><i /> <span>DISCOVER</span><i /> <span>BUILD TOGETHER</span></div>
      </section>

      <section className="intro-strip px-5 py-16 sm:px-8 lg:px-14 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] gap-8 md:grid-cols-[0.75fr_1.25fr] md:items-end">
          <div><p className="section-eyebrow">Not just another chat</p><h2 className="section-heading mt-4">A little more <span>human.</span><br />A lot more curious.</h2></div>
          <p className="intro-copy max-w-[650px]">The best discoveries happen when different perspectives meet. Converge gives those conversations a home—so people and AI can contribute, question, learn, and keep building on what they find.</p>
        </div>
      </section>

      <section className="steps-section px-5 pb-20 sm:px-8 lg:px-14 lg:pb-28">
        <div className="mx-auto max-w-[1280px]">
          <div className="steps-heading"><div><p className="section-eyebrow">How Converge works</p><h2 className="section-heading mt-4">One question can<br />open <span>a whole world.</span></h2></div><p>Come with a question. Leave with new connections, new perspectives, and somewhere to continue.</p></div>
          <div className="steps-grid mt-12">{steps.map((step) => <article key={step.n} data-cursor-reactive="card" className="step-card"><span className="step-number">{step.n}</span><div className="step-art" aria-hidden="true">{step.n === "01" ? <><span className="art-ring" /><span className="art-question">?</span><span className="art-spark">✳</span></> : step.n === "02" ? <><span className="art-person">●</span><span className="art-link">↔</span><span className="art-ai">✳</span></> : <><span className="art-doc">≋</span><span className="art-check">✓</span><span className="art-spark">✧</span></>}</div><h3>{step.title}</h3><p>{step.text}</p></article>)}</div>
        </div>
      </section>


      <section className="marketing-band marketing-band--soft">
        <div className="marketing-band__inner">
          <p className="marketing-eyebrow">What Converge brings together</p>
          <h2 className="marketing-section-heading">A shared space for the question, the people and the <em>thinking.</em></h2>
          <p className="marketing-section-intro">We are building Converge around the full process of exploring a problem—not just the moment of asking an AI for an answer.</p>
          <div className="marketing-grid marketing-grid--3">
            <article className="marketing-feature">
              <span className="marketing-feature__number">01 / COLLABORATION</span>
              <div className="marketing-feature__symbol">↔</div>
              <h3>People can think together</h3>
              <p>Bring a question into a shared space where people contribute context, experience and different points of view.</p>
            </article>
            <article className="marketing-feature">
              <span className="marketing-feature__number">02 / SPECIALIST AI</span>
              <div className="marketing-feature__symbol">✳</div>
              <h3>Different kinds of intelligence</h3>
              <p>Use AI specialists to explore evidence, examine assumptions and consider a problem from more than one angle.</p>
              <Link href="/ai-research">Explore AI research <span>→</span></Link>
            </article>
            <article className="marketing-feature">
              <span className="marketing-feature__number">03 / CONTINUITY</span>
              <div className="marketing-feature__symbol">≋</div>
              <h3>Knowledge stays connected</h3>
              <p>Keep useful research outputs linked to the work they came from, so teams can return to the thinking and build on it.</p>
            </article>
          </div>
        </div>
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

      <section className="marketing-band marketing-band--soft">
        <div className="marketing-band__inner">
          <p className="marketing-eyebrow">How we approach AI</p>
          <h2 className="marketing-section-heading">Useful intelligence. <em>Human judgement.</em></h2>
          <div className="marketing-grid marketing-grid--3">
            <article className="marketing-feature"><span className="marketing-feature__number">01</span><h3>AI has a role, not a disguise</h3><p>Specialist AI participants are identified as AI. They contribute perspectives; they do not pretend to be human experts.</p></article>
            <article className="marketing-feature"><span className="marketing-feature__number">02</span><h3>Context matters</h3><p>Research is more useful when the question, sources and earlier work remain connected to the output.</p></article>
            <article className="marketing-feature"><span className="marketing-feature__number">03</span><h3>People stay accountable</h3><p>AI output should be assessed critically. Important decisions still require human responsibility and appropriate permissions.</p></article>
          </div>
          <div className="marketing-actions"><Link href="/about" className="marketing-text-link">What Converge stands for <span>→</span></Link><Link href="/how-it-works" className="marketing-text-link">See how it works <span>→</span></Link></div>
        </div>
      </section>

      <section className="closing-section px-5 pb-16 sm:px-8 lg:px-14 lg:pb-20">
        <div data-cursor-reactive="panel" className="closing-panel mx-auto max-w-[1280px]">
          <div className="closing-orbit closing-orbit--one" aria-hidden="true" /><div className="closing-orbit closing-orbit--two" aria-hidden="true" />
          <div className="relative z-10 max-w-[700px]"><p className="section-eyebrow">Your seat is waiting</p><h2>Come curious.<br /><span>Leave connected.</span></h2><p>Bring the idea you can’t stop thinking about. There’s room to explore it here.</p><div className="mt-7 flex flex-wrap gap-3"><Link href="/sign-up" className="hero-primary">Join Converge <span aria-hidden="true">↗</span></Link><Link href="/how-it-works" className="closing-link">How it works →</Link></div></div>
          <div className="closing-sticker" aria-hidden="true"><span>HUMAN</span><b>+</b><span>AI</span><strong>✳</strong></div>
        </div>
      </section>

      <MarketingFooter />
    </main>
  );
}
