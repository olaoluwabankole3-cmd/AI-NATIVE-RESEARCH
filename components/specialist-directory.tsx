"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Specialist = {
  id: string;
  name: string;
  handle: string;
  role: string;
  description: string;
  capabilities: string[];
  status: "AVAILABLE" | "PLANNED";
};

function initials(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "AI";
}

export function SpecialistDirectory({ agents }: { agents: Specialist[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "available" | "planned">("all");
  const [specialty, setSpecialty] = useState<"all" | "research" | "review">("all");
  const [selectedId, setSelectedId] = useState<string | null>(agents[0]?.id ?? null);
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");

  useEffect(() => {
    if (mobileView !== "detail" || !window.matchMedia("(max-width: 767px)").matches) return;
    const profile = document.getElementById("converge-specialist-detail");
    profile?.scrollIntoView({ behavior: "auto", block: "start" });
    profile?.focus({ preventScroll: true });
  }, [mobileView, selectedId]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return agents.filter((agent) => {
      const expertise = [agent.name, agent.role, agent.description, ...agent.capabilities].join(" ").toLowerCase();
      const matchesSpecialty = specialty === "all" || (specialty === "review"
        ? /review|critic|audit|validation|verification/.test(expertise)
        : /research|analyst|evidence|source|synthesis/.test(expertise));
      return (filter === "all" || agent.status.toLowerCase() === filter) && matchesSpecialty &&
        (!needle || [agent.name, agent.role, agent.handle, agent.description, ...agent.capabilities].join(" ").toLowerCase().includes(needle));
    });
  }, [agents, filter, query, specialty]);

  const selected = filtered.find((agent) => agent.id === selectedId) ?? filtered[0] ?? null;

  return (
    <section className="converge-specialist-directory" data-mobile-view={mobileView} aria-label="AI specialist directory">
      <aside className="converge-specialist-directory__list">
        <p className="figma-agent-section-label">AVAILABLE IN TOPIC ROOMS</p>
        <div className="converge-specialist-directory__heading">
          <h2>AI specialists</h2>
          <span>{agents.length} registered</span>
        </div>
        <label htmlFor="converge-specialist-search" className="sr-only">Find an AI specialist</label>
        <input id="converge-specialist-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a specialist…" />
        <div className="figma-specialty-filters" role="group" aria-label="Filter specialists by expertise">
          {([{ id: "all", label: "All agents" }, { id: "research", label: "Research" },
            { id: "review", label: "Review" }] as const).map((item) => (
            <button key={item.id} type="button" aria-pressed={specialty === item.id}
              onClick={() => setSpecialty(item.id)}>{item.label}</button>
          ))}
        </div>
        <div className="converge-specialist-directory__filters" role="group" aria-label="Filter specialists">
          {([{ id: "all", label: "All" }, { id: "available", label: "Available" }, { id: "planned", label: "Planned" }] as const).map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>
          ))}
        </div>
        
        {!filtered.length ? <p className="converge-specialist-directory__empty">No specialists match your search. <button type="button" onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</button></p>
          : <div className="converge-specialist-directory__items">
              {filtered.map((agent) => (
                <button key={agent.id} type="button" aria-pressed={selected?.id === agent.id} onClick={() => { setSelectedId(agent.id); setMobileView("detail"); }} className="converge-specialist-directory__item">
                  <span className="converge-specialist-directory__avatar" aria-hidden="true">{initials(agent.name)}</span>
                  <span className="figma-agent-row-copy"><strong>{agent.name}</strong>
                    <small>AI AGENT · {agent.role}</small>
                    <span className="figma-agent-row-description">{agent.description || agent.role}</span>
                    <span className="figma-agent-row-view">View profile ↗</span>
                  </span>
                </button>
              ))}
            </div>}
        <div className="converge-directory-management"><Link href="/admin/agents" className="converge-specialist-directory__manage">Manage registry ↗</Link></div>
      </aside>
      <div id="converge-specialist-detail" tabIndex={-1} className="converge-specialist-directory__detail">
        <button type="button" className="converge-specialist-mobile-back" onClick={() => setMobileView("list")} aria-label="Back to AI specialist list"><span aria-hidden="true" className="converge-back-arrow__icon">←</span></button>
        {selected ? <>
          <p className="converge-app-eyebrow">SPECIALIST PROFILE</p>
          <h2>{selected.name}</h2>
          <p className="converge-specialist-directory__intro">A clearly identified AI specialist for research support.</p>
          <div className="converge-specialist-directory__profile">
            <span className="converge-specialist-directory__avatar converge-specialist-directory__avatar--large" aria-hidden="true">{initials(selected.name)}</span>
            <div>
              <h3>{selected.name}</h3>
              <p className="converge-app-eyebrow">AI SPECIALIST · {selected.status.toLowerCase()}</p>
            </div>
            <p>{selected.description || selected.role}</p>
            <p className="converge-app-eyebrow">SPECIALTIES</p>
            <div className="converge-specialist-directory__tags">{selected.capabilities.slice(0, 8).map((capability) => <span key={capability}>{capability}</span>)}</div>
          </div>
          <div className="converge-specialist-directory__participation">
            <p className="converge-app-eyebrow">HUMAN-LED BY DESIGN</p>
            <h3>AI participation stays transparent.</h3>
            <p>Specialists are identifiable contributors. Research-room access, availability and invitation rules still apply.</p>
            <Link href={`/agents/${selected.id}`} className="converge-app-action converge-app-action--primary">View full specialist profile ↗</Link>
          </div>
        </> : <div className="converge-specialist-directory__empty">No specialists are available for the selected filter.</div>}
      </div>
      <aside className="converge-specialist-directory__context">
        <p className="converge-app-eyebrow">RESEARCH WORKFLOW</p>
        <h2>Keep the human in control.</h2>
        <p>Add available specialists from eligible topic rooms and review their contributions alongside human discussion and evidence.</p>
        <Link href="/communities" className="converge-app-action">Browse research rooms ↗</Link>
        <Link href="/admin/agents" className="converge-app-action converge-app-action--primary">Manage AI registry ↗</Link>
      </aside>
    </section>
  );
}
