"use client";

import { CommunityShare } from "@/components/community-share";
import { TopicAccess } from "@/components/topic-access";
import Link from "next/link";
import { ClassNavigation, openClassSection, useClassSection } from "@/components/training-navigation";
import { TrainingCurriculum } from "@/components/training-curriculum";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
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
  members_can_create_topics: boolean;
};
type Topic = { id: string; title: string; body: string; type: "DISCUSSION" | "RESEARCH"; created_at: string; created_by: string; channel_kind: string; requires_approval: boolean };
type TopicFilter = "ALL" | "RESEARCH" | "DISCUSSION";
type TopicActivity = { topic_id: string; body: string; created_at: string };
type CommunityRole = "OWNER" | "MODERATOR" | "MEMBER";
type JoinRequest = { id: string; status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"; message?: string | null };

function relativeDate(value: string) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes + "m ago";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h ago";
  const days = Math.floor(hours / 24);
  if (days < 7) return days + "d ago";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}

export default function CommunityPage() {
  const params = useParams<{ slug: string }>();
  const supabase = useMemo(() => createClient(), []);
  const [community, setCommunity] = useState<Community | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [latestReplyByTopic, setLatestReplyByTopic] = useState<Record<string, TopicActivity>>({});
  const [memberCount, setMemberCount] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [memberRole, setMemberRole] = useState<CommunityRole | null>(null);
  const [deletingTopicId, setDeletingTopicId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [restricted, setRestricted] = useState(false);
  const [joining, setJoining] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestMessage, setRequestMessage] = useState("");
  const [joinRequest, setJoinRequest] = useState<JoinRequest | null>(null);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState<"DISCUSSION" | "RESEARCH">("DISCUSSION");
  const currentSection = useClassSection();
  const [filter, setFilter] = useState<TopicFilter>("ALL");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error">("success");

  const isOwner = Boolean(community && userId && community.created_by === userId);
  const currentIsMember = isOwner || isMember;
  const classroom = community?.purpose === "TRAINING" && currentIsMember && !isBanned;
  const showDiscussions = !classroom || currentSection === "community-conversations";
  const canCreateTopic = Boolean(isOwner || (isMember && community?.members_can_create_topics));
  const privateLocked = Boolean(isBanned || (community?.visibility === "PRIVATE" && !currentIsMember));

  async function loadCommunity() {
    setLoading(true);
    setMessage("");
    setCommunity(null);
    setTopics([]);
    setLatestReplyByTopic({});
    setMemberCount(0);
    setIsMember(false);
    setIsBanned(false);
    setMemberRole(null);
    setDeletingTopicId(null);
    setJoinRequest(null);
    setPendingRequestCount(0);
    const { data: { user } } = await supabase.auth.getUser();
    setUserId(user?.id ?? null);
    if (!user) {
      setCommunity(null);
      setMessage("Sign in to view this community.");
      setMessageTone("error");
      setLoading(false);
      return;
    }

    const { data: communityData, error: communityError } = await supabase.from("communities")
      .select("id, name, slug, description, visibility, purpose, created_by, members_can_create_topics")
      .eq("slug", params.slug).maybeSingle();

    if (communityError || !communityData) {
      setCommunity(null);
      setMessage("This community could not be found or is unavailable.");
      setMessageTone("error");
      setLoading(false);
      return;
    }

    const [{ data: membership, error: membershipError }, requestResponse, { data: banRow, error: banError }] = await Promise.all([
      supabase.from("community_members").select("user_id, role")
        .eq("community_id", communityData.id).eq("user_id", user.id).maybeSingle(),
      fetch("/api/communities/" + communityData.id + "/requests", { cache: "no-store" }),
      supabase.from("community_bans").select("user_id").eq("community_id", communityData.id).eq("user_id", user.id).maybeSingle(),
    ]);
    if (membershipError) {
      setMessage("We could not verify your community membership. Refresh and try again.");
      setMessageTone("error");
      setLoading(false);
      return;
    }

    if (banError) {
      setMessage("We could not verify your community access. Refresh and try again.");
      setMessageTone("error");
      setLoading(false);
      return;
    }
    const owner = communityData.created_by === user.id;
    const banned = Boolean(banRow);
    const member = !banned && (owner || Boolean(membership));
    const accessCommunity = communityData as Community;
    setCommunity(accessCommunity);
    setIsBanned(banned);
    setIsMember(member);
    setMemberRole(owner ? "OWNER" : (membership?.role as CommunityRole | undefined) ?? null);

    const requestPayload = await requestResponse.json().catch(() => null);
    if (requestResponse.ok) {
      const requests = Array.isArray(requestPayload?.requests) ? requestPayload.requests as JoinRequest[] : [];
      if (owner) setPendingRequestCount(requests.filter((item) => item.status === "PENDING").length);
      else setJoinRequest(requests[0] ?? null);
    }

    setTopics([]);
    if (!banned && (communityData.visibility === "PUBLIC" || member)) {
      const [{ data: topicData, error: topicError }, memberResult] = await Promise.all([
        supabase.from("topics").select("id, title, body, type, created_at, created_by, channel_kind, requires_approval")
          .eq("community_id", communityData.id).order("created_at", { ascending: false }),
        (communityData.visibility === "PUBLIC" || owner)
          ? supabase.from("community_members").select("user_id", { count: "exact", head: true }).eq("community_id", communityData.id)
          : Promise.resolve({ count: null, error: null }),
      ]);
      if (topicError) {
        setMessage("Topics could not be loaded. Please refresh and try again.");
        setMessageTone("error");
      } else {
        const loadedTopics = (topicData ?? []).map((topic) => ({ ...topic, type: topic.type as Topic["type"] }));
        setTopics(loadedTopics);
        // Recent replies drive WhatsApp-style conversation ordering. The
        // existing posts RLS continues to control which messages are readable.
        if (loadedTopics.length) {
          const { data: recentPosts, error: postsError } = await supabase.from("posts")
            .select("topic_id, body, created_at")
            .in("topic_id", loadedTopics.slice(0, 100).map((topic) => topic.id))
            .order("created_at", { ascending: false }).limit(300);
          if (!postsError) {
            const activity: Record<string, TopicActivity> = {};
            for (const post of recentPosts ?? []) {
              if (!activity[post.topic_id]) activity[post.topic_id] = post;
            }
            setLatestReplyByTopic(activity);
          }
        }
      }
      if (!memberResult.error && memberResult.count !== null) setMemberCount(memberResult.count ?? 0);
    }
    setLoading(false);
  }

  useEffect(() => { if (params.slug) void loadCommunity(); }, [params.slug]);

  // Reuse the posts Realtime publication already used by individual topics.
  // Only activity from topics visible to this member is reflected in this list.
  useEffect(() => {
    if (!community || !topics.length || privateLocked) return;
    const allowedTopicIds = new Set(topics.map((topic) => topic.id));
    const channel = supabase.channel("community-activity-" + community.id)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "posts",
      }, (payload) => {
        const post = payload.new as Partial<TopicActivity>;
        if (!post.topic_id || !allowedTopicIds.has(post.topic_id) ||
            !post.created_at || typeof post.body !== "string") return;
        setLatestReplyByTopic((current) => {
          const old = current[post.topic_id!];
          if (old && old.created_at >= post.created_at!) return current;
          return { ...current, [post.topic_id!]: post as TopicActivity };
        });
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [community?.id, topics, privateLocked, supabase]);

  const visibleTopics = useMemo(() => {
    const query = search.trim().toLowerCase();
    return topics.filter((topic) => {
      const matchesType = filter === "ALL" || topic.type === filter;
      const lastReply = latestReplyByTopic[topic.id];
      const matchesSearch = !query || [topic.title, topic.body, lastReply?.body ?? ""]
        .some((value) => value.toLowerCase().includes(query));
      return matchesType && matchesSearch;
    }).sort((a, b) => {
      const aTime = latestReplyByTopic[a.id]?.created_at ?? a.created_at;
      const bTime = latestReplyByTopic[b.id]?.created_at ?? b.created_at;
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });
  }, [topics, filter, search, latestReplyByTopic]);

  const organizerTopic = useMemo(() => topics
    .filter((topic) => topic.created_by === community?.created_by)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0] ?? null,
    [topics, community?.created_by]);

  const discussionCount = topics.filter((topic) => topic.type === "DISCUSSION").length;
  const researchCount = topics.filter((topic) => topic.type === "RESEARCH").length;

  async function handleDeleteTopic(topic: Topic) {
    if (!community || !userId || deletingTopicId) return;
    if (!window.confirm(`Delete “${topic.title}”? This permanently removes the topic, its replies, AI participation history, and saved research artifacts.`)) return;

    setDeletingTopicId(topic.id);
    setMessage("");
    try {
      const { error: deleteError, count } = await supabase
        .from("topics")
        .delete({ count: "exact" })
        .eq("id", topic.id);
      if (deleteError) throw deleteError;
      if (count !== 1) throw new Error("You do not have permission to delete this topic, or it no longer exists.");
      setTopics((current) => current.filter((item) => item.id !== topic.id));
      setMessage("Topic deleted.");
      setMessageTone("success");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Could not delete this topic. Try again.");
      setMessageTone("error");
    } finally {
      setDeletingTopicId(null);
    }
  }

  async function handleJoinPublic() {
    if (!community || !userId || joining || community.visibility !== "PUBLIC" || isBanned) return;
    setJoining(true);
    setMessage("");
    try {
      const { error } = await supabase.from("community_members").insert({
        community_id: community.id, user_id: userId, role: "MEMBER",
      });
      if (error && error.code !== "23505") throw error;
      setIsMember(true);
      await loadCommunity();
      setMessage("You have joined the community. You can now participate in its research.");
      setMessageTone("success");
    } catch {
      setMessage("Could not join this community. Verify you have access and try again.");
      setMessageTone("error");
    } finally {
      setJoining(false);
    }
  }

  async function handleRequestAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!community || requesting || isBanned) return;
    setRequesting(true);
    setMessage("");
    try {
      const response = await fetch("/api/communities/" + community.id + "/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: requestMessage.trim() }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || "Could not submit your access request.");
      setJoinRequest(payload.request);
      setShowRequestForm(false);
      setRequestMessage("");
      setMessage("Your request has been sent to the community owner.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit your access request.");
      setMessageTone("error");
    } finally {
      setRequesting(false);
    }
  }

  async function handleCreateTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!community || !canCreateTopic) return;
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle || !trimmedBody) {
      setMessage("Add a title and an opening question or description.");
      setMessageTone("error");
      return;
    }
    setCreating(true);
    setMessage("");
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      setMessage("Your session has expired. Please sign in again.");
      setMessageTone("error");
      setCreating(false);
      return;
    }
    const id = crypto.randomUUID();
    // Restricted topics must be private on the first write. Read them back
    // separately because the policy looks up the stored topic by id.
    const { error } = await supabase.from("topics").insert({
      id, requires_approval: isOwner && community.visibility === "PRIVATE" && restricted,
      community_id: community.id, title: trimmedTitle, body: trimmedBody, type: community.purpose === "TRAINING" ? "DISCUSSION" : type, created_by: user.id,
    });
    if (error) {
      setMessage(error.message.includes("row-level security")
        ? "Topic creation is disabled for members of this community."
        : "The topic could not be published. Please try again.");
      setMessageTone("error");
      setCreating(false);
      return;
    }
    const {data:topic} = await supabase.from("topics").select("id, title, body, type, created_at, created_by, channel_kind, requires_approval").eq("id",id).maybeSingle();
    if (topic) setTopics((current) => [topic as Topic, ...current]);
    setRestricted(false);
    setTitle("");
    setBody("");
    setType("DISCUSSION");
    setShowForm(false);
    setMessage(!topic ? "Topic saved. Refresh to see it." : topic.requires_approval ? "Topic created. Approval is required." : "Topic created. Your conversation is now open.");
    setMessageTone("success");
    setCreating(false);
    setFilter("ALL");
  }

  if (loading) {
    return <main className="converge-app-page min-h-screen bg-[#0b1110] px-6 py-10 text-white"><SiteHeader /><div className="mx-auto max-w-5xl py-12 text-sm text-white/45">Loading community…</div></main>;
  }

  if (!community) {
    return <main className="converge-app-page min-h-screen bg-[#0b1110] px-6 py-10 text-white"><SiteHeader /><div className="mx-auto max-w-3xl py-12"><Link href="/communities" aria-label="Back to communities" className="text-sm text-emerald-200"><span aria-hidden="true" className="text-xl leading-none">←</span></Link><h1 className="mt-6 text-3xl font-semibold">Community unavailable</h1><p className="mt-3 text-sm text-white/50">{message || "This community could not be loaded."}</p></div></main>;
  }

  return (
    <main className="converge-app-page converge-community-chat min-h-screen bg-[#0b1110] text-[#edf5ee]" data-mobile-creating-topic={showForm && canCreateTopic ? "true" : "false"}>
      <SiteHeader />
      {showForm && canCreateTopic && <nav className="converge-create-mobile-back" aria-label="Create topic navigation">
        <button type="button" onClick={() => setShowForm(false)}><span className="sr-only">Back to {community.name}</span><span aria-hidden="true" className="converge-back-arrow__icon">←</span></button>
        <strong>New topic</strong>
      </nav>}
      <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-7 lg:px-10">
        <div className="converge-community-back border-b border-white/[0.09] py-5"><Link href="/communities" aria-label="Back to communities" className="inline-flex items-center gap-2 text-xs font-medium text-white/45 transition hover:text-emerald-200"><span aria-hidden="true" className="text-xl leading-none">←</span></Link></div>

        <header id="community-overview" data-classroom={classroom || undefined} className="converge-community-head converge-page-intro">
          <div className="converge-community-head__main">
            <span className="converge-community-head__avatar" aria-hidden="true">{community.name.charAt(0).toUpperCase()}</span>
            <div className="converge-community-head__details">
              <div className="converge-community-head__eyebrow">
                <span>{community.purpose==="TRAINING"?"Training classroom":"Research community"}</span>
                <span className="converge-community-head__privacy">{community.visibility === "PRIVATE" ? "Private" : "Public"}</span>
              </div>
              <h1>{community.name}</h1>
              {(!classroom || community.description) && <p className="converge-community-head__description">{community.description || (community.purpose==="TRAINING"?"A private space for teaching and learning.":"A shared space for discussion, evidence and research.")}</p>}
              <div className="converge-community-head__meta">
                {(community.visibility === "PUBLIC" || isOwner) && <span>{memberCount} {memberCount === 1 ? "member" : "members"}</span>}
                {!privateLocked && <><span>{discussionCount} discussions</span>{community.purpose!=="TRAINING"&&<span>{researchCount} research rooms</span>}</>}
                {isOwner && <span className="converge-community-head__owner">You manage this community</span>}
              </div>
            </div>
          </div>
          <div className="converge-community-head__actions">
            {!currentIsMember && community.visibility === "PUBLIC" && <button type="button" disabled={joining} onClick={() => void handleJoinPublic()} className="converge-community-action converge-community-action--primary">{joining ? "Joining…" : "Join community"}</button>}
            {privateLocked && !isBanned && joinRequest?.status !== "PENDING" && <button type="button" onClick={() => setShowRequestForm((value) => !value)} className="converge-community-action converge-community-action--primary">{showRequestForm ? "Cancel request" : "Request access"}</button>}
            {canCreateTopic && <button type="button" onClick={() => { if (classroom) openClassSection("community-conversations"); setShowForm((value) => !value); setMessage(""); }} aria-expanded={showForm} aria-controls="create-topic-form" className="converge-community-action converge-community-action--primary"><span aria-hidden="true">{showForm ? "×" : "+"}</span>{showForm ? "Cancel" : community.purpose==="TRAINING"?"New class discussion":"New discussion"}</button>}
            {currentIsMember && !isBanned && <CommunityShare name={community.name} privateCommunity={community.visibility === "PRIVATE"} />}
            {(isOwner || memberRole === "OWNER" || memberRole === "MODERATOR") && <details className="converge-community-manage-menu">
              <summary aria-label="Community management options" className="converge-community-action">Manage <span aria-hidden="true">⋯</span>{pendingRequestCount > 0 && isOwner && <span className="converge-community-manage-menu__count">{pendingRequestCount}</span>}</summary>
              <div className="converge-community-manage-menu__links">
                <Link href={"/communities/" + community.slug + "/members"}>Manage members</Link>
                {isOwner && <Link href={"/communities/" + community.slug + "/settings"}>Community settings{pendingRequestCount ? " · " + pendingRequestCount + " pending" : ""}</Link>}
              </div>
            </details>}
          </div>
        </header>

        {classroom && !showForm && <ClassNavigation active={currentSection} />}
        {!privateLocked && !classroom && <nav className="converge-community-section-nav" aria-label="Community sections">
          <a href="#community-conversations" onClick={() => setFilter("ALL")} className={filter === "ALL" ? "is-active" : ""} aria-current={filter === "ALL" ? "location" : undefined}>All <span>{topics.length}</span></a>
          <a href="#community-conversations" onClick={() => setFilter("DISCUSSION")} className={filter === "DISCUSSION" ? "is-active" : ""} aria-current={filter === "DISCUSSION" ? "location" : undefined}>Discussions <span>{discussionCount}</span></a>
          {community.purpose!=="TRAINING"&&<a href="#community-conversations" onClick={() => setFilter("RESEARCH")} className={filter === "RESEARCH" ? "is-active" : ""} aria-current={filter === "RESEARCH" ? "location" : undefined}>Research <span>{researchCount}</span></a>}
        </nav>}

        {community.purpose==="TRAINING"&&!privateLocked&&currentIsMember&&<TrainingCurriculum section={showForm ? "community-conversations" : currentSection} key={community.id} communityId={community.id} />}
        {showDiscussions && (!classroom || !showForm) && !privateLocked && organizerTopic && <section className="converge-community-organizer" aria-label="Latest topic from the community owner">
          <div className="converge-community-organizer__symbol" aria-hidden="true">✦</div>
          <div className="converge-community-organizer__body">
            <p>FROM THE COMMUNITY OWNER <span>· {relativeDate(organizerTopic.created_at)}</span></p>
            <Link href={"/topics/" + organizerTopic.id}>{organizerTopic.title}</Link>
            <span className="converge-community-organizer__preview">{organizerTopic.body}</span>
          </div>
          <Link href={"/topics/" + organizerTopic.id} aria-label={"Open owner topic: " + organizerTopic.title} className="converge-community-organizer__open">↗</Link>
        </section>}


        {message && <p role="status" className={"mt-4 rounded-lg border px-4 py-3 text-sm " + (messageTone === "error" ? "border-red-300/20 bg-red-300/[0.05] text-red-200" : "border-emerald-200/15 bg-emerald-200/[0.05] text-emerald-100")}>{message}</p>}

        {showRequestForm && privateLocked && !isBanned && <form onSubmit={handleRequestAccess} className="mt-6 max-w-2xl rounded-xl border border-emerald-200/20 bg-[#111a16] p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Request to join {community.name}</h2>
          <p className="mt-2 text-sm leading-6 text-white/45">The community owner will review your request. You will not see topics or discussions until access is approved.</p>
          <label className="mt-4 block"><span className="mb-2 block text-xs font-medium text-white/65">Note to the owner (optional)</span><textarea value={requestMessage} onChange={(event) => setRequestMessage(event.target.value)} rows={3} maxLength={1000} placeholder="Briefly tell the owner why you would like to join…" className="w-full resize-y rounded-lg border border-white/10 bg-[#0b1110] px-3.5 py-3 text-sm outline-none focus:border-emerald-200/50" /></label>
          <div className="mt-4 flex gap-3"><button disabled={requesting} className="rounded-lg bg-emerald-200 px-4 py-2.5 text-sm font-semibold text-[#0b1710] disabled:opacity-50">{requesting ? "Sending request…" : "Send access request"}</button><button type="button" onClick={() => setShowRequestForm(false)} className="px-3 py-2.5 text-sm text-white/50 hover:text-white">Cancel</button></div>
        </form>}

        {privateLocked && <section className={"mt-8 max-w-3xl rounded-2xl border p-6 sm:p-9 " + (isBanned ? "border-red-300/20 bg-red-300/[0.035]" : "border-amber-200/15 bg-amber-200/[0.035]")}>
          <div className={"grid size-12 place-items-center rounded-xl border text-xl " + (isBanned ? "border-red-200/20 bg-red-200/[0.06] text-red-100" : "border-amber-200/20 bg-amber-200/[0.06] text-amber-100/80")}>▣</div>
          <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-100/65">{isBanned ? "Community access restricted" : "Private community"}</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{isBanned ? "You can no longer access this community." : community.purpose==="TRAINING"?"The classroom stays private.":"The research stays inside this community."}</h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-white/50">{isBanned ? "A community owner or moderator has blocked your membership. You cannot join or request access unless the community owner lifts the block." : "You can see this community description, but its topics, discussions, replies, and saved research remain hidden until the owner approves your membership request."}</p>
          {!isBanned && (joinRequest?.status === "PENDING" ? <p className="mt-5 inline-flex items-center rounded-lg border border-amber-200/15 px-3 py-2 text-sm text-amber-100/80">Request sent · awaiting owner review</p> : joinRequest?.status === "REJECTED" ? <p className="mt-5 text-sm text-white/50">Your previous request was declined. You may submit a new request.</p> : <p className="mt-5 text-xs text-white/35">Access is granted individually by the community owner.</p>)}
        </section>}

        {showForm && canCreateTopic && <form id="create-topic-form" onSubmit={handleCreateTopic} className="converge-create-topic-form mt-6 rounded-xl border border-emerald-200/20 bg-[#111a16] p-5 sm:p-7">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200/75">New conversation</p><h2 className="mt-2 text-xl font-semibold">What should this community explore?</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-white/45">{type === "RESEARCH" ? "Set a theme and describe what you want to investigate. Add questions inside the research topic." : "Give people enough context to respond."}</p></div>
          <div className="mt-5 grid gap-4">
            <label className="block"><span className="mb-2 block text-xs font-medium text-white/65">{type === "RESEARCH" ? "Research theme" : "Topic title"}</span><input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={180} placeholder={type === "RESEARCH" ? "e.g. Access to credit for small businesses" : "Give the discussion a title"} className="w-full rounded-lg border border-white/10 bg-[#0b1110] px-3.5 py-3 text-sm outline-none focus:border-emerald-200/50" /></label>
            <label className="block"><span className="mb-2 block text-xs font-medium text-white/65">{type === "RESEARCH" ? "Research description" : "Context and opening question"}</span><textarea value={body} onChange={(event) => setBody(event.target.value)} required rows={5} maxLength={12000} placeholder="Share background, what you already know, evidence, and what you want to understand…" className="w-full resize-y rounded-lg border border-white/10 bg-[#0b1110] px-3.5 py-3 text-sm leading-6 outline-none focus:border-emerald-200/50" /></label>
            {isOwner && community.visibility === "PRIVATE" && <label>
              <span className="mb-2 block text-xs font-semibold">Topic access</span>
              <select className="w-full rounded-xl border p-3" value={restricted ? "approval" : "members"} onChange={e => setRestricted(e.target.value === "approval")}>
                <option value="members">All community members</option>
                <option value="approval">Require approval to read and join calls</option>
              </select>
            </label>}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <label className="block"><span className="mb-2 block text-xs font-medium text-white/65">Topic type</span><select value={community.purpose==="TRAINING"?"DISCUSSION":type} disabled={community.purpose==="TRAINING"} onChange={(event) => setType(event.target.value as "DISCUSSION" | "RESEARCH")} className="min-w-44 rounded-lg border border-white/10 bg-[#0b1110] px-3.5 py-3 text-sm outline-none focus:border-emerald-200/50"><option value="DISCUSSION">Discussion</option>{community.purpose!=="TRAINING"&&<option value="RESEARCH">Research</option>}</select></label>
              <button disabled={creating} className="rounded-lg bg-emerald-200 px-4 py-3 text-sm font-semibold text-[#0b1710] disabled:opacity-50">{creating ? "Publishing…" : "Publish topic"}</button>
            </div>
          </div>
        </form>}

        {showDiscussions && !privateLocked && <div className="grid gap-8 pt-7 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-10">
          <section id="community-conversations" className="converge-community-conversations min-w-0 scroll-mt-32" aria-label="Community discussions and research rooms">
            <div className="converge-community-conversations__heading">
              <div>
                <p className="converge-community-conversations__eyebrow">{classroom ? "CLASS DISCUSSIONS" : "COMMUNITY CONVERSATIONS"}</p>
                <h2>{classroom ? "Discussions" : filter === "RESEARCH" ? "Research rooms" : filter === "DISCUSSION" ? "Discussions" : "All conversations"}</h2>
                <p>{visibleTopics.length} {visibleTopics.length === 1 ? "conversation" : "conversations"} · most recently active first</p>
              </div>
              {!classroom && canCreateTopic && <button type="button" className="converge-community-conversations__new" onClick={() => { setShowForm(true); setMessage(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}>+ New topic</button>}
            </div>
            {!currentIsMember && community.visibility === "PUBLIC" && <p className="converge-community-join-note">You can read this public space. <button type="button" onClick={() => void handleJoinPublic()}>Join to participate</button> in conversations.</p>}
            {!canCreateTopic && currentIsMember && <p className="converge-community-join-note">The owner currently manages who can start new topics. Members can still participate in existing conversations.</p>}
            {community.visibility === "PRIVATE" && currentIsMember && <TopicAccess key={community.id}
              communityId={community.id} owner={isOwner} reviewer={isOwner || memberRole === "MODERATOR" || memberRole === "OWNER"}
              topics={topics} onChange={(id,required) => setTopics(current => current.map(t => t.id===id ? {...t,requires_approval:required} : t))} />}
            <div className="converge-community-conversations__tools">
              <label className="converge-community-conversations__search">
                <span className="sr-only">Search discussions and research rooms</span>
                <span aria-hidden="true">⌕</span>
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search conversations…" />
                {search && <button type="button" aria-label="Clear community search" onClick={() => setSearch("")}>×</button>}
              </label>
              {!classroom && <div className="converge-community-conversations__filters" role="group" aria-label="Filter community conversations">
                {([{ id:"ALL",label:"All" },{ id:"DISCUSSION",label:"Discussions" },{ id:"RESEARCH",label:"Research" }] as { id:TopicFilter; label:string }[]).filter(item=>community.purpose!=="TRAINING"||item.id!=="RESEARCH").map((item) =>
                  <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>
                )}
              </div>}
            </div>
            {visibleTopics.length === 0 ? (
              <div className="converge-community-conversations__empty">
                <span aria-hidden="true">✦</span>
                <h3>{search ? "No matching conversations" : filter === "RESEARCH" ? "No research rooms yet" : filter === "DISCUSSION" ? "No discussions yet" : "Start the first conversation"}</h3>
                <p>{search ? "Try a different search or clear the search field." : canCreateTopic ? "Bring a question to the community and start a discussion." : "New topics will appear here when they are created."}</p>
                {search ? <button type="button" onClick={() => setSearch("")}>Clear search</button> :
                  canCreateTopic && <button type="button" onClick={() => setShowForm(true)}>Create a topic</button>}
              </div>
            ) : <div className="converge-community-conversations__list">
              {visibleTopics.map((topic) => {
                const recentReply = latestReplyByTopic[topic.id];
                const activityTime = recentReply?.created_at ?? topic.created_at;
                const canModerateTopic = isOwner || topic.created_by === userId || memberRole === "OWNER" || memberRole === "MODERATOR";
                return <article key={topic.id} className="converge-community-conversation">
                  <Link href={"/topics/" + topic.id} className="converge-community-conversation__link">
                    <span className={"converge-community-conversation__avatar " + (topic.type === "RESEARCH" ? "is-research" : "is-discussion")} aria-hidden="true">{topic.type === "RESEARCH" ? "✦" : "◌"}</span>
                    <span className="converge-community-conversation__content">
                      <span className="converge-community-conversation__meta">{topic.type === "RESEARCH" ? "Research room" : community.purpose==="TRAINING"?"Class discussion":"Group discussion"}{recentReply && <span> · Newest reply</span>}</span>
                      <strong>{topic.title}</strong>
                      <span className="converge-community-conversation__preview">{recentReply?.body || topic.body}</span>
                    </span>
                    <span className="converge-community-conversation__time"><time dateTime={activityTime} title={new Date(activityTime).toLocaleString()}>{relativeDate(activityTime)}</time><span aria-hidden="true">›</span></span>
                  </Link>
                  {canModerateTopic && <div className="converge-community-conversation__moderation">
                    <button type="button" disabled={deletingTopicId === topic.id} onClick={() => void handleDeleteTopic(topic)}>{deletingTopicId === topic.id ? "Deleting…" : "Delete topic"}</button>
                  </div>}
                </article>;
              })}
            </div>}
          </section>
          <aside className="converge-community-info-aside space-y-4">
            <section className="rounded-xl border border-white/[0.09] bg-white/[0.018] p-5"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200/75">About this space</p><h2 className="mt-3 text-base font-semibold">{community.name}</h2><p className="mt-2 text-sm leading-6 text-white/45">{community.description || (community.purpose==="TRAINING"?"Private learning community.":"A shared space for thoughtful discussion and research.")}</p><div className="mt-4 border-t border-white/[0.08] pt-4"><div className="flex items-center justify-between py-1.5 text-xs"><span className="text-white/40">Access</span><span className="font-medium text-white/75">{community.visibility === "PUBLIC" ? "Open to join" : "Private"}</span></div>{(community.visibility === "PUBLIC" || isOwner) && <div className="flex items-center justify-between py-1.5 text-xs"><span className="text-white/40">Members</span><span className="font-medium text-white/75">{memberCount}</span></div>}<div className="flex items-center justify-between py-1.5 text-xs"><span className="text-white/40">Topics</span><span className="font-medium text-white/75">{topics.length}</span></div><div className="flex items-center justify-between py-1.5 text-xs"><span className="text-white/40">Topic creation</span><span className="font-medium text-white/75">{community.members_can_create_topics ? "Members allowed" : "Owner only"}</span></div></div></section>


            {isOwner && <Link href={"/communities/" + community.slug + "/settings"} className="block rounded-xl border border-white/[0.09] p-4 text-sm font-medium text-white/70 transition hover:border-emerald-200/25 hover:text-emerald-100">Manage community settings →</Link>}
            <Link href="/communities" className="inline-flex text-xs font-medium text-white/40 transition hover:text-emerald-200 converge-back-arrow" aria-label="Back to Browse other communities"><span aria-hidden="true" className="converge-back-arrow__icon">←</span></Link>
          </aside>
        </div>}
      </div>
    </main>
  );
}
