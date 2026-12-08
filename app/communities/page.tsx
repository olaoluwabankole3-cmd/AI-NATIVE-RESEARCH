"use client";

import "./mobile-index.css";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SiteHeader } from "@/components/site-header";

type Community = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  visibility: "PUBLIC" | "PRIVATE";
  purpose: "RESEARCH" | "TRAINING";
  created_by: string;
};
type Topic = {
  id: string;
  title: string;
  body: string;
  type: "DISCUSSION" | "RESEARCH";
  created_at: string;
  community_id: string;
};
type TopicWithCommunity = Topic & { community: Community | undefined };
type FeedFilter = "LATEST" | "ACTIVE" | "RESEARCH" | "DISCUSSION";
type CommunityView = "ALL" | "JOINED" | "EXPLORE";

function relativeDate(value: string) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}

export default function CommunitiesPage() {
  const supabase = createClient();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [topics, setTopics] = useState<TopicWithCommunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [purpose, setPurpose] = useState<"RESEARCH" | "TRAINING">("RESEARCH");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
  const [directoryView, setDirectoryView] = useState<"spaces" | "topics">("spaces");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FeedFilter>("LATEST");
  const [communityView, setCommunityView] = useState<CommunityView>("ALL");
  const [joinedCommunityIds, setJoinedCommunityIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error">("success");

  async function loadWorkspace() {
    setLoading(true);
    try {
      const [{ data: communityData, error: communityError }, { data: topicData, error: topicError }] = await Promise.all([
        supabase.from("communities").select("id, name, slug, description, visibility, purpose, created_by").order("created_at", { ascending: false }),
        supabase.from("topics").select("id, title, body, type, created_at, community_id").order("created_at", { ascending: false }).limit(40),
      ]);
      if (communityError) throw communityError;
      if (topicError) throw topicError;
      const communityList = communityData ?? [];
      // The Figma "Joined" filter is backed by real membership data, not a fake tab.
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: memberships, error: membershipsError } = await supabase
          .from("community_members").select("community_id").eq("user_id", user.id);
        setJoinedCommunityIds([...new Set([
          ...(membershipsError ? [] : (memberships ?? []).map((m) => m.community_id)),
          ...communityList.filter((community) => community.created_by === user.id).map((community) => community.id),
        ])]);
      } else {
        setJoinedCommunityIds([]);
      }
      const communityMap = new Map(communityList.map((community) => [community.id, community]));
      setCommunities(communityList);
      setTopics((topicData ?? []).map((topic) => ({ ...topic, type: topic.type as Topic["type"], community: communityMap.get(topic.community_id) })));
      setMessage("");
    } catch {
      setMessage("Could not load research spaces. Check your connection and try again.");
      setMessageTone("error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadWorkspace(); }, []);

  const filteredCommunities = useMemo(() => {
    const query = search.trim().toLowerCase();
    return communities.filter((community) =>
      (communityView === "ALL" || (communityView === "JOINED"
        ? joinedCommunityIds.includes(community.id) : !joinedCommunityIds.includes(community.id))) &&
      (!query || [community.name, community.description ?? ""].some((value) => value.toLowerCase().includes(query)))
    );
  }, [communities, search, communityView, joinedCommunityIds]);

  const filteredTopics = useMemo(() => {
    const query = search.trim().toLowerCase();
    return topics.filter((topic) => {
      const matchesFilter = filter === "LATEST" || (filter === "RESEARCH" ? topic.type === "RESEARCH" : filter === "DISCUSSION" ? topic.type === "DISCUSSION" : true);
      const matchesSearch = !query || [topic.title, topic.body, topic.community?.name ?? ""].some((value) => value.toLowerCase().includes(query));
      const matchesCommunity = communityView === "ALL" ||
        (communityView === "JOINED" ? joinedCommunityIds.includes(topic.community_id) :
          !joinedCommunityIds.includes(topic.community_id));
      return matchesFilter && matchesSearch && matchesCommunity;
    });
  }, [topics, search, filter, communityView, joinedCommunityIds]);

  const communityConversationMap = useMemo(() => {
    const latest = new Map<string, Topic>();
    for (const topic of topics) {
      // This query is already filtered by existing Supabase read permissions.
      if (!latest.has(topic.community_id)) latest.set(topic.community_id, topic);
    }
    return latest;
  }, [topics]);

  const shownCommunities = useMemo(() => {
    const joined = new Set(joinedCommunityIds);
    return [...filteredCommunities].sort((a, b) =>
      Number(joined.has(b.id)) - Number(joined.has(a.id)));
  }, [filteredCommunities, joinedCommunityIds]);

  const memberCommunityCount = communities.filter((community) => joinedCommunityIds.includes(community.id)).length;

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setMessage("");
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (!trimmedName) {
      setMessage("Community name is required."); setMessageTone("error"); setCreating(false); return;
    }
    const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    if (!slug) {
      setMessage("Choose a community name containing letters or numbers."); setMessageTone("error"); setCreating(false); return;
    }
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("Your session has expired. Please sign in again.");
      const { data: community, error: communityError } = await supabase.from("communities")
        .insert({ name: trimmedName, slug, description: trimmedDescription || null, purpose, visibility: purpose === "TRAINING" ? "PRIVATE" : visibility, members_can_create_topics: true, created_by: user.id })
        .select("id, name, slug, description, visibility, purpose, created_by").single();
      if (communityError) throw communityError;
      if (!community) throw new Error("The community could not be confirmed. Refresh before trying again.");
      setCommunities((current) => [community, ...current]);
      setJoinedCommunityIds(current => [...new Set([...current, community.id])]);
      setName(""); setDescription(""); setVisibility("PUBLIC"); setPurpose("RESEARCH"); setShowForm(false);
      setMessage("Community created. Open your community to get started."); setMessageTone("success");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Could not create the community. Your draft is saved here.");
      setMessageTone("error");
    } finally {
      setCreating(false);
    }
  }

  const filters: { id: FeedFilter; label: string }[] = [
    { id: "LATEST", label: "Latest" }, { id: "RESEARCH", label: "Research" }, { id: "DISCUSSION", label: "Discussions" },
  ];

  return (
    <main className="ci-page converge-app-page converge-figma figma-research min-h-screen bg-[#0b1110] text-[#edf5ee]" data-mobile-creating={showForm ? "true" : "false"}>
      <SiteHeader />
      {!showForm && <section className="community-index" aria-label="Communities">
        <header className="directory-masthead">
          <div className="cv-directory-heading"><h1>Communities</h1>{!loading && <p>{communities.length} {communities.length === 1 ? "community" : "communities"} · {memberCommunityCount} joined</p>}</div>
          <button type="button" className="directory-create" onClick={() => { setMessage(""); setShowForm(true); }}>New community</button>
        </header>
        <div className="directory-tools">
          <div className="directory-switch" role="group" aria-label="Browse by">
            <button type="button" aria-pressed={directoryView === "spaces"} onClick={() => setDirectoryView("spaces")}>Community list</button>
            <button type="button" aria-pressed={directoryView === "topics"} onClick={() => setDirectoryView("topics")}>Topics</button>
          </div>
          <label className="directory-search"><span className="sr-only">Search {directoryView === "spaces" ? "communities" : "topics"}</span><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={directoryView === "spaces" ? "Search communities…" : "Search topics…"} /></label>
          <select className="directory-scope" aria-label="Community membership filter" value={communityView} onChange={e => setCommunityView(e.target.value as typeof communityView)}>
            <option value="ALL">All communities</option><option value="JOINED">Joined</option><option value="EXPLORE">Explore</option>
          </select>
        </div>
        {message && <p role={messageTone === "error" ? "alert" : "status"}>{message}</p>}
        {loading ? <p role="status">Loading communities…</p> : <div className="directory-columns" data-view={directoryView}>
          {directoryView === "spaces" && <div className="directory-spaces">
            {shownCommunities.length === 0 && <p>{search ? "No matching communities." : communityView === "JOINED" ? "You haven’t joined a community yet." : "No communities available."}</p>}
            {shownCommunities.map(c => <Link className="directory-entry" key={c.id} href={`/communities/${c.slug}`}>
              <span className="directory-initial" aria-hidden="true" data-training={c.purpose === "TRAINING"}>{Array.from(c.name.trim())[0]}</span>
              <div><small>{c.purpose === "TRAINING" ? "Training" : "Research"} · {c.visibility === "PRIVATE" ? "Private" : "Public"}</small>
              <strong>{c.name}</strong>{c.description && (c.visibility !== "PRIVATE" || joinedCommunityIds.includes(c.id)) && <p>{c.description}</p>}</div>
              <span className="directory-arrow" aria-hidden="true">↗</span>
            </Link>)}
          </div>}
          <section className="directory-topics" aria-label="Recent topics">
            {directoryView === "spaces" && <h2>Recent topics</h2>}
            {!filteredTopics.length && <p>{search ? "No matching topics." : "No recent topics."}</p>}
            {(directoryView === "spaces" ? filteredTopics.slice(0, 4) : filteredTopics).map(t => <Link key={t.id} href={`/topics/${t.id}`}>
              <small>{t.community?.name} · {relativeDate(t.created_at)}</small><strong>{t.title}</strong>
            </Link>)}
            {directoryView === "spaces" && filteredTopics.length > 4 && <button onClick={() => setDirectoryView("topics")}>See all topics →</button>}
          </section>
        </div>}
      </section>}
      {showForm && <nav className="converge-create-mobile-back" aria-label="Create community navigation">
        <button type="button" onClick={() => setShowForm(false)}>← Communities</button>
        <strong>New community</strong>
      </nav>}
      <div className="figma-research-container mx-auto max-w-[1440px] px-4 pb-16 sm:px-7 lg:px-10">
        <div className="converge-research-primary">
        <div className="converge-page-intro flex flex-col gap-2 border-b border-white/[0.09] py-7 sm:py-9">
          <Link href="/communities" className="figma-research-desktop-logo" aria-label="Converge research home"><img src="/converge-header-lockup.svg" alt="Converge" width={175} height={41} /></Link>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-200/80">CONVERGE / COMMUNITIES</p>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl"><span className="figma-research-title-mobile">Communities</span><span className="figma-research-title-desktop">Community spaces</span></h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Find research communities and private training classrooms.</p>
            </div>
            <button type="button" aria-expanded={showForm} aria-controls="create-community-form" onClick={() => { setShowForm((value) => !value); setMessage(""); }} className="inline-flex w-fit items-center gap-2 rounded-lg bg-emerald-200 px-4 py-2.5 text-sm font-semibold text-[#0b1710] transition hover:bg-emerald-100">
              <span className="text-lg leading-none">{showForm ? "×" : "+"}</span><span className="figma-research-action-long">{showForm ? "Close form" : "New community"}</span><span className="figma-research-action-short">{showForm ? "Close" : "New"}</span>
            </button>
          </div>
        </div>

        {showForm && <form id="create-community-form" onSubmit={handleCreate} className="mt-6 rounded-xl border border-emerald-200/20 bg-[#111a16] p-5 sm:p-7">
          <h2 className="text-lg font-semibold">Create a community</h2>
          <p className="mt-1 text-sm text-white/45">Choose the purpose of this community before adding members.</p>
          <fieldset className="mt-5"><legend className="text-xs font-semibold text-white/70">Community purpose</legend><div className="mt-2 grid gap-3 sm:grid-cols-2">{([{id:"RESEARCH",title:"Research",description:"Investigate questions, collaborate and examine evidence."},{id:"TRAINING",title:"Training",description:"Private classroom with syllabus, lessons and student discussions."}] as const).map(p=><label key={p.id} className={"flex cursor-pointer items-start gap-3 rounded-xl border p-4 "+(purpose===p.id?"border-emerald-200/60 bg-emerald-200/5":"border-white/10")}><input className="mt-1 accent-emerald-200" type="radio" name="purpose" value={p.id} checked={purpose===p.id} onChange={()=>{setPurpose(p.id);if(p.id==="TRAINING")setVisibility("PRIVATE");}}/><span><strong className="block text-sm">{p.title}</strong><span className="mt-1 block text-xs leading-5 text-white/50">{p.description}</span></span></label>)}</div></fieldset><div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="mb-2 block text-xs font-medium text-white/65">Community name</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} placeholder="e.g. AI Safety Research" className="w-full rounded-lg border border-white/10 bg-[#0b1110] px-3.5 py-3 text-sm outline-none focus:border-emerald-200/50" /></label>
            <label className="block"><span className="mb-2 block text-xs font-medium text-white/65">Description</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={500} placeholder="What should people explore here?" className="w-full resize-y rounded-lg border border-white/10 bg-[#0b1110] px-3.5 py-3 text-sm outline-none focus:border-emerald-200/50" /></label>
            <label className="block"><span className="mb-2 block text-xs font-medium text-white/65">Who can access this community?</span><select value={purpose==="TRAINING"?"PRIVATE":visibility} disabled={purpose==="TRAINING"} onChange={(event) => setVisibility(event.target.value as "PUBLIC" | "PRIVATE")} className="w-full rounded-lg border border-white/10 bg-[#0b1110] px-3.5 py-3 text-sm outline-none focus:border-emerald-200/50"><option value="PUBLIC">Public — anyone can join</option><option value="PRIVATE">Private — approval required</option></select><span className="mt-2 block text-xs leading-5 text-white/35">{purpose==="TRAINING"?"Training is always private. Only approved students can enter the classroom.":visibility === "PUBLIC" ? "Anyone can discover, join, and view topics." : "People must request approval before they can see topics or discussions."}</span></label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3"><button disabled={creating} className="rounded-lg bg-emerald-200 px-4 py-2.5 text-sm font-semibold text-[#0b1710] disabled:opacity-50">{creating ? "Creating…" : "Create community"}</button><button type="button" onClick={() => setShowForm(false)} className="px-3 py-2.5 text-sm text-white/50 hover:text-white">Cancel</button></div>
        </form>}

        {message && <p role={messageTone === "error" ? "alert" : "status"} className={`mt-4 rounded-lg border px-4 py-3 text-sm ${messageTone === "error" ? "border-red-300/20 bg-red-300/[0.05] text-red-200" : "border-emerald-200/15 bg-emerald-200/[0.05] text-emerald-100"}`}>{message}</p>}

        <nav className="converge-research-quick-nav" aria-label="Quick navigation">
          <span className="converge-research-quick-nav__label">Explore</span>
          <a href="#converge-topic-list">Topics <span aria-hidden="true">↓</span></a>
          <a href="#communities-directory">Communities <span aria-hidden="true">↓</span></a>
          <Link href="/agents">AI specialists <span aria-hidden="true">↗</span></Link>
        </nav>

        <section aria-label="Find research" className="converge-research-discovery">
          <label htmlFor="converge-research-search" className="sr-only">Search research topics and communities</label>
          <input id="converge-research-search" type="search" aria-label="Search communities and topics" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search research topics or communities…" className="converge-research-discovery__input" />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear research search" className="converge-search-clear">Clear</button>}
        </section>

        <div className="figma-research-mobile-tabs" role="group" aria-label="Filter communities">
          {([{ value: "ALL", label: "All" }, { value: "JOINED", label: "Joined" },
            { value: "EXPLORE", label: "Explore" }] as const).map((tab) => (
            <button key={tab.value} type="button" aria-pressed={communityView === tab.value}
              onClick={() => setCommunityView(tab.value)}>{tab.label}</button>
          ))}
        </div>
        <section id="converge-your-communities" className="converge-community-landing mt-5 scroll-mt-24" aria-label="Your communities and community discovery">
          <div className="converge-community-landing__header">
            <div>
              <p className="converge-community-landing__eyebrow">{communityView === "EXPLORE" ? "DISCOVER" : "YOUR NETWORK"}</p>
              <h2>{communityView === "EXPLORE" ? "Explore communities" : communityView === "JOINED" ? "Your communities" : memberCommunityCount ? "Your communities" : "Find your community"}</h2>
              <p>{communityView === "EXPLORE" ? "Find people working on ideas you care about." :
                memberCommunityCount ? "Get back to your conversations and research rooms." :
                "Join a community to start collaborating with people and AI."}</p>
            </div>
            <div className="converge-community-landing__actions">
              <button type="button" onClick={() => setCommunityView(communityView === "EXPLORE" ? "JOINED" : "EXPLORE")}>
                {communityView === "EXPLORE" ? "My communities" : "Discover"} <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
          <div className="converge-community-landing__list" aria-live="polite">
            {loading ? <div className="converge-community-landing__placeholder">Loading your communities…</div> :
              shownCommunities.slice(0, 8).length ? shownCommunities.slice(0, 8).map((community) => {
                const joined = joinedCommunityIds.includes(community.id);
                const latestTopic = communityConversationMap.get(community.id);
                const canPreview = community.visibility === "PUBLIC" || joined;
                return (
                  <Link key={community.id} href={`/communities/${community.slug}`} className="converge-community-landing__row">
                    <span className="converge-community-landing__avatar" aria-hidden="true">{community.name.charAt(0).toUpperCase()}</span>
                    <span className="converge-community-landing__copy">
                      <span className="converge-community-landing__name">{community.name}</span>
                      <span className="converge-community-landing__preview">
                        {canPreview && latestTopic
                          ? `${latestTopic.type === "RESEARCH" ? "Research" : "Discussion"} · ${latestTopic.title}`
                          : community.visibility === "PRIVATE" && !joined ? "Private · Approval required"
                          : community.description || "A space for shared conversations"}
                      </span>
                    </span>
                    <span className="converge-community-landing__meta">
                      <span>{community.purpose === "TRAINING" ? "Training · Private" : joined ? "Joined" : community.visibility === "PRIVATE" ? "Private" : "Explore"}</span>
                      <span className="converge-community-landing__chevron" aria-hidden="true">›</span>
                    </span>
                  </Link>
                );
              }) : <div className="converge-community-landing__placeholder">
                {search.trim() ? "No communities match your search." :
                  communityView === "JOINED" ? "You have not joined a community yet." : "No communities available yet."}
              </div>}
          </div>
          {shownCommunities.length > 8 && <button type="button" className="converge-community-landing__more"
            onClick={() => document.getElementById("communities-directory")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              View all {shownCommunities.length} communities <span aria-hidden="true">↓</span>
            </button>}
        </section>

        <div className="converge-research-board converge-research-board--clean grid gap-7 pt-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
          <aside className="figma-research-spaces space-y-6">
            <section className="rounded-xl border border-white/[0.09] bg-white/[0.018] p-4">
              <div className="flex items-center justify-between"><h2 className="text-xs font-semibold uppercase tracking-[0.13em] text-white/65">{communityView === "JOINED" ? "Your spaces" : "Research spaces"}</h2><span className="text-xs tabular-nums text-white/35">{communities.length}</span></div>
              <div className="mt-3 space-y-1">
                {loading ? <p className="px-2 py-3 text-xs text-white/35">Loading spaces…</p> : filteredCommunities.slice(0, 8).map((community) => <Link key={community.id} href={`/communities/${community.slug}`} className="figma-research-space-row flex items-center gap-2 rounded-md px-2 py-2 text-sm text-white/65 transition hover:bg-white/[0.045] hover:text-emerald-100"><span className="figma-research-space-avatar grid size-6 shrink-0 place-items-center rounded-md bg-emerald-200/10 text-[10px] font-semibold text-emerald-200">{community.name.charAt(0).toUpperCase()}</span><span className="figma-research-space-info min-w-0 flex-1"><strong>{community.name}</strong><small>{community.description || (community.visibility === "PRIVATE" ? "Private community" : "Research community")}</small></span><span title={community.visibility === "PRIVATE" ? "Private community" : "Public community"} className="text-[10px] text-white/30">{community.visibility === "PRIVATE" ? "▣" : "◉"}</span></Link>)}
                {!loading && filteredCommunities.length === 0 && <p className="px-2 py-3 text-xs text-white/35">{search ? "No spaces match this search." : "No communities yet."}</p>}
                {communities.length > 8 && <Link href="#communities-directory" className="mt-1 block px-2 py-2 text-xs font-medium text-emerald-200 hover:text-white">Browse all communities →</Link>}
              </div>
            </section>

          </aside>

          <section id="converge-topic-list" className="figma-research-topics min-w-0 scroll-mt-24">
            <div className="figma-research-desktop-intro">
              <p>RESEARCH / EXPLORE</p>
              <h2>Where ideas become evidence.</h2>
              <span>Follow meaningful questions. Think with people and AI. Keep the findings.</span>
            </div>
            <h2 className="figma-research-mobile-section-title">RECENT CONVERSATIONS</h2>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.09] pb-4">
              <div><h2 className="text-lg font-semibold tracking-tight">Explore topics</h2><p className="mt-1 text-xs text-white/45">{loading ? "Loading topics…" : `${filteredTopics.length} of ${topics.length} recent topics`}</p></div>
              <div role="group" aria-label="Filter topics" className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-white/[0.02] p-1">{filters.map((item) => <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)} className={`min-h-10 shrink-0 rounded-md px-3 py-2 text-xs font-medium transition ${filter === item.id ? "bg-emerald-200 text-[#0b1710]" : "text-white/50 hover:text-white"}`}>{item.label}</button>)}</div>
            </div>

            {loading ? <div className="divide-y divide-white/[0.07]">{[0,1,2,3].map((item) => <div key={item} className="animate-pulse py-6"><div className="h-4 w-2/3 rounded bg-white/[0.06]" /><div className="mt-3 h-3 w-full rounded bg-white/[0.035]" /><div className="mt-2 h-3 w-1/3 rounded bg-white/[0.035]" /></div>)}</div>
            : filteredTopics.length === 0 ? <div className="my-5 rounded-xl border border-dashed border-white/15 px-5 py-12 text-center"><span className="text-2xl text-emerald-200">↗</span><h3 className="mt-3 text-base font-semibold">{search ? "No matching topics" : filter === "RESEARCH" ? "No research topics yet" : filter === "DISCUSSION" ? "No discussions yet" : "The next good question starts here"}</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-white/40">{search ? "Try another search term or clear your search." : "Open a community to start a topic or join an existing discussion."}</p>{search ? <button onClick={() => setSearch("")} className="mt-4 text-xs font-semibold text-emerald-200">Clear search</button> : <Link href={communities[0] ? `/communities/${communities[0].slug}` : "#communities-directory"} className="mt-4 inline-block text-xs font-semibold text-emerald-200 hover:text-white">{communities[0] ? "Start a topic in a community →" : "Create a community above →"}</Link>}</div>
            : <div className="converge-topic-card-list">{filteredTopics.map((topic) => <article key={topic.id} className="converge-topic-card figma-research-topic group">
              <div className="flex items-start gap-3 sm:gap-4">
                <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border text-xs font-bold ${topic.type === "RESEARCH" ? "border-emerald-200/25 bg-emerald-200/[0.08] text-emerald-100" : "border-white/15 bg-white/[0.06] text-white/70"}`}>{topic.type === "RESEARCH" ? "R" : "D"}</span>
                <div className="min-w-0 flex-1">
                  <div className="figma-topic-meta flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em]"><span className={topic.type === "RESEARCH" ? "text-emerald-100" : "text-white/70"}>{topic.type === "RESEARCH" ? "Research" : "Discussion"}</span>{topic.community && <><span className="text-white/20">/</span><Link href={`/communities/${topic.community.slug}`} className="max-w-[200px] truncate text-white/45 hover:text-emerald-100">{topic.community.name}</Link></>}<span className="text-white/25">· {relativeDate(topic.created_at)}</span></div>
                  <Link href={`/topics/${topic.id}`} className="mt-2 block text-base font-semibold leading-6 tracking-[-0.015em] text-white/90 transition group-hover:text-emerald-100 sm:text-lg">{topic.title}</Link>
                  <p className="mt-2 line-clamp-2 whitespace-pre-line text-sm leading-6 text-white/45">{topic.body}</p>
                </div>
              </div>
            </article>)}</div>}
          </section>

        </div>


        <section id="communities-directory" className="mt-12 scroll-mt-24 border-t border-white/[0.09] pt-7">
          <div className="flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200/70">Explore</p><h2 className="mt-2 text-xl font-semibold">Community directory</h2></div><span className="text-xs text-white/35">{filteredCommunities.length} spaces</span></div>
          {filteredCommunities.length > 0 ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{filteredCommunities.map((community) => <Link key={community.id} href={`/communities/${community.slug}`} className="converge-directory-card rounded-lg border border-white/[0.09] bg-white/[0.015] p-4 transition hover:border-emerald-200/25 hover:bg-white/[0.03]"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg bg-emerald-200/10 text-xs font-semibold text-emerald-200">{community.name.charAt(0).toUpperCase()}</span><h3 className="text-sm font-semibold">{community.name}</h3></div><p className="mt-3 line-clamp-2 text-xs leading-5 text-white/40">{community.description || "A shared space for discussion and research."}</p><p className="mt-3 text-[10px] font-semibold text-emerald-200/70">Open community →</p></Link>)}</div> : <p className="mt-4 text-sm text-white/40">No communities found.</p>}
        </section>
        </div>
        <aside className="figma-research-workspace" aria-label="Research quick actions">
          <p className="figma-eyebrow">MY WORKSPACE</p>
          <h2>Keep your ideas moving.</h2>
          <section>
            <h3>Continue researching</h3>
            <p>Return to a recent research topic or conversation.</p>
            {topics[0] ? <Link href={`/topics/${topics[0].id}`}>View active rooms ↗</Link> :
              <Link href="#converge-topic-list">Explore research ↗</Link>}
          </section>
          <p className="figma-eyebrow">QUICK ACTIONS</p>
          <button type="button" onClick={() => { setShowForm(true); setMessage(""); }}>+ New community</button>
          <Link href="/agents">Browse AI specialists</Link>
          <div className="figma-research-workspace-note">
            <h3>Evidence stays connected</h3>
            <p>Claims, sources and decisions belong beside the discussion—not lost in the chat history.</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
