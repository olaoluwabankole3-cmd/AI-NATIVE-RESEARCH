"use client";

import { CommunityCallCard } from "@/components/community-call-card";
import Link from "next/link";
import { Fragment, FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { SiteHeader } from "@/components/site-header";
import type { Agent } from "@/lib/agents";
import { ResearchRoom } from "@/components/research-room";
import { chatDayLabel, chatTime, sameChatDay } from "@/lib/chat-time";

type Topic = {
  channel_kind: string;
  requires_approval: boolean;
  id: string;
  title: string;
  body: string;
  type: "DISCUSSION" | "RESEARCH";
  created_at: string;
  created_by: string;
  community_id: string;
};

type Community = {
  id: string;
  name: string;
  slug: string;
  visibility: "PUBLIC" | "PRIVATE";
  purpose: "RESEARCH" | "TRAINING" | "SOCIAL";
  created_by: string;
};

type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
};

type CommunityRole = "OWNER" | "MODERATOR" | "MEMBER";

type TopicParticipant = {
  id: string;
  participant_type: "HUMAN" | "AGENT";
  user_id: string | null;
  agent_id: string | null;
};

type Post = {
  id: string;
  topic_id: string;
  participant_id: string;
  body: string;
  created_at: string;
  updated_at: string;
};

type PostView = Post & {
  participant: TopicParticipant | undefined;
  profile: Profile | undefined;
  agent: Agent | undefined;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function initials(profile?: Profile) {
  const value = profile?.display_name || profile?.username || "U";
  return value
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function TopicPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = createClient();
  const replyRequestRef = useRef<{ body: string; id: string } | null>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const topicViewportRef = useRef<HTMLElement | null>(null);
  const topicMessagesEndRef = useRef<HTMLDivElement | null>(null);
  const hasOpenedLatestRef = useRef(false);

  const [topic, setTopic] = useState<Topic | null>(null);
  const [community, setCommunity] = useState<Community | null>(null);
  const [isCommunityMember, setIsCommunityMember] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentCommunityRole, setCurrentCommunityRole] = useState<CommunityRole | null>(null);
  const [deletingTopic, setDeletingTopic] = useState(false);
  const [posts, setPosts] = useState<PostView[]>([]);
  const [currentParticipantId, setCurrentParticipantId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [viewerProfile, setViewerProfile] = useState<Profile | null>(null);
  const [showTopicLatest, setShowTopicLatest] = useState(false);

  // The mobile composer starts as one line and grows only when the member types.
  function resizeReplyTextarea(input: HTMLTextAreaElement) {
    input.style.setProperty("height", "44px", "important");
    input.style.setProperty("height", Math.min(Math.max(input.scrollHeight, 44), 120) + "px", "important");
  }
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "info">("info");

  // Safari sometimes keeps the layout viewport unchanged while its keyboard
  // covers part of the page. Only offset the composer while its input is focused.
  useEffect(() => {
    const viewport = window.visualViewport;
    let raf = 0;
    const update = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(() => {
        const main = topicViewportRef.current;
        if (!main) return;
        const focused = document.activeElement === replyTextareaRef.current;
        const hiddenByKeyboard = viewport
          ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
          : 0;
        const open = focused && hiddenByKeyboard > 100;
        main.style.setProperty("--converge-topic-keyboard-inset", open ? Math.round(hiddenByKeyboard) + "px" : "0px");
        main.dataset.keyboardOpen = open ? "true" : "false";
      });
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.addEventListener("focusin", update);
    window.addEventListener("focusout", update);
    return () => {
      window.cancelAnimationFrame(raf);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.removeEventListener("focusin", update);
      window.removeEventListener("focusout", update);
    };
  }, []);

  useEffect(() => {
    if (!reply && replyTextareaRef.current) replyTextareaRef.current.style.setProperty("height", "44px", "important");
  }, [reply]);

  useEffect(() => {
    if (!topic || posts.length === 0 || hasOpenedLatestRef.current ||
        !window.matchMedia("(max-width: 767px)").matches) return;
    hasOpenedLatestRef.current = true;
    const raf = window.requestAnimationFrame(() => {
      topicMessagesEndRef.current?.scrollIntoView({ block: "end", behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [topic, posts.length]);

  useEffect(() => {
    const onScroll = () => {
      const nearBottom = document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 200;
      setShowTopicLatest(window.matchMedia("(max-width: 767px)").matches && posts.length > 3 && !nearBottom);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [posts.length]);

  function jumpToLatestTopic(behavior: ScrollBehavior = "smooth") {
    topicMessagesEndRef.current?.scrollIntoView({ block: "end", behavior });
    setShowTopicLatest(false);
  }

  function handleReplyKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey ||
        event.altKey || event.nativeEvent.isComposing || posting) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  function showMessage(value: string, tone: "success" | "error" | "info" = "info") {
    setMessage(value);
    setMessageTone(tone);
  }
  const [agents, setAgents] = useState<Agent[]>([]);
  const [showAgentPicker, setShowAgentPicker] = useState(false);
  const [mobileSection, setMobileSection] = useState<"discussion" | "evidence">("discussion");
  // The selected research section now controls the full workspace at every
  // breakpoint, not just the mobile layout. Restore deep-linked evidence too.
  useEffect(() => {
    function selectLinkedSection() {
      const hash = window.location.hash;
      if (hash === "#research-record" || hash.startsWith("#research-artifact-")) {
        setMobileSection("evidence");
      } else if (hash === "#topic-discussion") {
        setMobileSection("discussion");
      }
    }
    selectLinkedSection();
    window.addEventListener("hashchange", selectLinkedSection);
    return () => window.removeEventListener("hashchange", selectLinkedSection);
  }, []);
  const [addingAgentId, setAddingAgentId] = useState<string | null>(null);
  const [topicParticipants, setTopicParticipants] = useState<TopicParticipant[]>([]);

  async function loadTopic(options: { silent?: boolean } = {}) {
    if (!options.silent) {
      setLoading(true);
      setMessage("");
      setTopic(null);
      setCommunity(null);
      setPosts([]);
      setViewerProfile(null);
      hasOpenedLatestRef.current = false;
      setCurrentParticipantId(null);
      setTopicParticipants([]);
      setIsCommunityMember(false);
      setCurrentCommunityRole(null);
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      showMessage("Your session has expired. Please sign in again.", "error");
      setLoading(false);
      return;
    }

    const { data: topicData, error: topicError } = await supabase
      .from("topics")
      .select("id, title, body, type, created_at, created_by, community_id, channel_kind, requires_approval")
      .eq("id", params.id)
      .single();

    if (topicError || !topicData) {
      showMessage(topicError?.message ?? "Topic not found.", "error");
      setLoading(false);
      return;
    }

    setTopic(topicData);
    setCurrentParticipantId(null);

    const [
      { data: communityData, error: communityError },
      { data: postData, error: postError },
      { data: participantData, error: participantError },
    ] = await Promise.all([
      supabase
        .from("communities")
        .select("id, name, slug, visibility, purpose, created_by")
        .eq("id", topicData.community_id)
        .single(),
      supabase
        .from("posts")
        .select("id, topic_id, participant_id, body, created_at, updated_at")
        .eq("topic_id", topicData.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("topic_participants")
        .select("id, participant_type, user_id, agent_id")
        .eq("topic_id", topicData.id),
    ]);

    if (communityError || !communityData) {
      showMessage(communityError?.message ?? "Community could not be loaded.", "error");
      setLoading(false);
      return;
    }

    if (postError) {
      showMessage(postError.message, "error");
      setLoading(false);
      return;
    }

    if (participantError) {
      showMessage(participantError.message, "error");
      setLoading(false);
      return;
    }

    const { data: membershipRow, error: membershipError } = await supabase
      .from("community_members")
      .select("user_id, role")
      .eq("community_id", communityData.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) {
      showMessage("Could not verify your community access. Please refresh and try again.", "error");
      setLoading(false);
      return;
    }

    const isMember = communityData.created_by === user.id || Boolean(membershipRow);
    setCommunity(communityData as Community);
    setIsCommunityMember(isMember);
    setCurrentUserId(user.id);
    setCurrentCommunityRole(communityData.created_by === user.id ? "OWNER" : (membershipRow?.role as CommunityRole | undefined) ?? null);

    let participants = participantData ?? [];
    let ownParticipant = isMember ? participants.find(
      (participant) =>
        participant.participant_type === "HUMAN" && participant.user_id === user.id,
    ) : undefined;

    if (isMember && !ownParticipant) {
      const { data: createdParticipant, error: createParticipantError } = await supabase
        .from("topic_participants")
        .insert({
          topic_id: topicData.id,
          participant_type: "HUMAN",
          user_id: user.id,
          agent_id: null,
        })
        .select("id, participant_type, user_id, agent_id")
        .single();

      if (createParticipantError || !createdParticipant) {
        showMessage(createParticipantError?.message ?? "Could not join this topic.", "error");
        setLoading(false);
        return;
      }

      ownParticipant = createdParticipant;
      participants = [...participants, createdParticipant];
    }

    setCurrentParticipantId(ownParticipant?.id ?? null);
    setTopicParticipants(participants);

    const userIds = Array.from(
      new Set(
        participants
          .filter((participant) => participant.participant_type === "HUMAN" && participant.user_id)
          .map((participant) => participant.user_id as string),
      ),
    );

    let profileMap = new Map<string, Profile>();

    if (userIds.length > 0) {
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", userIds);

      if (profileError) {
        showMessage(profileError.message, "error");
        setLoading(false);
        return;
      }

      profileMap = new Map((profileData ?? []).map((profile) => [profile.id, profile]));
    }

    setViewerProfile(profileMap.get(user.id) ?? null);

    const registryResponse = await fetch("/api/agents", { cache: "no-store" });
    const registryPayload = await registryResponse.json().catch(() => null);
    const platformAgents: Agent[] = registryResponse.ok && Array.isArray(registryPayload?.agents)
      ? registryPayload.agents as Agent[]
      : [];
    const communityAgentsResponse = await fetch("/api/communities/" + communityData.id + "/agents", { cache: "no-store" });
    const communityAgentsPayload = await communityAgentsResponse.json().catch(() => null);
    const communityAgents: Agent[] = communityAgentsResponse.ok && Array.isArray(communityAgentsPayload?.agents)
      ? communityAgentsPayload.agents as Agent[]
      : [];
    const registeredAgents = communityData.purpose==="TRAINING"?[]:[...platformAgents, ...communityAgents.filter((agent) => !platformAgents.some((platformAgent) => platformAgent.id === agent.id))];
    setAgents(registeredAgents);

    const participantMap = new Map(participants.map((participant) => [participant.id, participant]));
    const agentMap = new Map(registeredAgents.map((agent) => [agent.id, agent]));

    setPosts(
      (postData ?? []).map((post) => {
        const participant = participantMap.get(post.participant_id);

        return {
          ...post,
          participant,
          profile: participant?.user_id ? profileMap.get(participant.user_id) : undefined,
          agent: participant?.agent_id ? agentMap.get(participant.agent_id) : undefined,
        };
      }),
    );

    setLoading(false);
  }

  useEffect(() => {
    if (params.id) {
      void loadTopic();
    }
  }, [params.id]);

  useEffect(() => {
    if (!params.id) return;

    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel(`topic-posts-${params.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "posts",
          filter: `topic_id=eq.${params.id}`,
        },
        () => {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            void loadTopic({ silent: true });
          }, 250);
        },
      )
      .subscribe();

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [params.id]);

  async function handleDeleteTopic() {
    if (!topic || !community || deletingTopic) return;
    if (!window.confirm(`Delete “${topic.title}”? This permanently removes its replies, AI participation history, and saved research artifacts.`)) return;

    setDeletingTopic(true);
    const { error: deleteError, count } = await supabase
      .from("topics")
      .delete({ count: "exact" })
      .eq("id", topic.id);

    if (deleteError || !count) {
      showMessage(deleteError?.message || "You do not have permission to delete this topic, or it no longer exists.", "error");
      setDeletingTopic(false);
      return;
    }

    router.replace("/communities/" + community.slug);
    router.refresh();
  }

  async function handleReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedReply = reply.trim();

    if (!trimmedReply) {
      showMessage("Write a reply before sending.", "error");
      return;
    }

    if (!currentParticipantId || !topic) {
      showMessage("Your topic participation is not ready yet.", "error");
      return;
    }

    const requestId = replyRequestRef.current?.body === trimmedReply
      ? replyRequestRef.current.id
      : crypto.randomUUID();
    replyRequestRef.current = { body: trimmedReply, id: requestId };

    setPosting(true);
    setMessage("");

    try {
      const response = await fetch(`/api/topics/${topic.id}/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: trimmedReply, requestId }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.humanPost) {
        showMessage(payload.error || "Could not publish your reply.", "error");
        return;
      }

      const participantMap = new Map(
        topicParticipants.map((participant) => [participant.id, participant]),
      );

      const incomingPosts: PostView[] = [
        {
          ...payload.humanPost,
          participant: participantMap.get(payload.humanPost.participant_id),
          profile: viewerProfile ?? undefined,
          agent: undefined,
        },
        ...(payload.agentPosts ?? []).map(
          (entry: { agent: Agent; post: Post }) => ({
            ...entry.post,
            participant: participantMap.get(entry.post.participant_id),
            profile: undefined,
            agent: entry.agent,
          }),
        ),
      ];

      setPosts((current) => {
        const existingIds = new Set(current.map((post) => post.id));
        return [...current, ...incomingPosts.filter((post) => !existingIds.has(post.id))]
          .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      });

      if (replyRequestRef.current?.id === requestId) replyRequestRef.current = null;
      setReply("");
      window.requestAnimationFrame(() => jumpToLatestTopic());

      const failures = payload.failures ?? [];
      const failureDetails = (payload.failureDetails ?? []) as Array<{ agentId: string; agentName: string; message: string }>;
      const warnings = payload.warnings ?? [];
      const agentCount = payload.agentPosts?.length ?? 0;
      let statusMessage: string;

      if (failures.length > 0) {
        statusMessage = agentCount
          ? `Your reply is live and the relevant AI specialists responded. Some were unavailable: ${failures.join(", ")}.`
          : `Your reply is live, but the AI specialists could not respond: ${failures.join(", ")}.`;
      } else if (agentCount > 0) {
        statusMessage = agentCount === 1
          ? `${payload.agentPosts[0].agent.name} responded automatically.`
          : `${agentCount} AI specialists responded automatically.`;
      } else if (warnings.length > 0) {
        statusMessage = "Your reply is live, but automatic AI replies could not be confirmed.";
      } else {
        statusMessage = "Your reply is live. No attached AI specialist was selected for this message.";
      }

      if (failureDetails.length > 0) {
        const details = failureDetails.map((failure) => `${failure.agentName}: ${failure.message}`).join(" ");
        statusMessage += ` Details: ${details}`;
      }
      if (warnings.length > 0) {
        statusMessage += ` Note: ${warnings.join(" ")}`;
      }
      const statusTone = failures.length > 0 && agentCount === 0
        ? "error"
        : agentCount > 0 && failures.length === 0 && warnings.length === 0
          ? "success"
          : "info";
      showMessage(statusMessage, statusTone);
    } catch {
      showMessage("The request did not finish. You can retry safely; Converge will reuse the original post if it was already saved.", "info");
    } finally {
      setPosting(false);
    }
  }

  async function handleAddAgent(agent: Agent) {
    if (!topic || addingAgentId) return;

    setAddingAgentId(agent.id);
    setMessage("");

    const alreadyAdded = topicParticipants.some(
      (participant) =>
        participant.participant_type === "AGENT" &&
        participant.agent_id === agent.id,
    );

    if (alreadyAdded) {
      showMessage(`${agent.name} is already participating in this topic.`, "info");
      setAddingAgentId(null);
      return;
    }

    let createdParticipant: TopicParticipant;

    try {
      const response = await fetch(`/api/topics/${topic.id}/agents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: agent.id }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.participant) {
        showMessage(payload.error ?? "Could not add the AI participant.", "error");
        setAddingAgentId(null);
        return;
      }

      createdParticipant = payload.participant as TopicParticipant;
    } catch {
      showMessage("Could not reach the server to add this AI specialist.", "error");
      setAddingAgentId(null);
      return;
    }

    setTopicParticipants((current) =>
      current.some((participant) => participant.id === createdParticipant.id)
        ? current
        : [...current, createdParticipant],
    );
    setShowAgentPicker(false);
    setAddingAgentId(null);
    try {
      const response = await fetch(`/api/topics/${topic.id}/agents/${agent.id}/run`, { method: "POST" });
      const payload = await response.json();
      if (response.ok && payload.post) {
        setPosts((current) =>
          current.some((post) => post.id === payload.post.id)
            ? current
            : [
                ...current,
                {
                  ...payload.post,
                  participant: createdParticipant,
                  profile: undefined,
                  agent,
                },
              ].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()),
        );
        showMessage(`${agent.name} joined the topic and responded automatically.`, "success");
      } else {
        const reason = typeof payload.error === "string" ? ` Details: ${payload.error}` : "";
        const historyNote = payload.executionLogged === false
          ? " Failure details could not be saved; confirm that the agent_executions migration is applied."
          : "";
        showMessage(`${agent.name} joined the topic, but could not respond yet.${reason}${historyNote}`, "error");
      }
    } catch {
      showMessage(`${agent.name} joined the topic, but its automatic response could not be reached. Check the connection and retry with a new human message.`, "error");
    }
  }



  const participantCount = useMemo(() => {
    return new Set(topicParticipants.map((participant) => participant.id)).size;
  }, [topicParticipants]);

  const participatingAgents = useMemo(() => {
    const participatingIds = new Set(
      topicParticipants
        .filter((participant) => participant.participant_type === "AGENT" && participant.agent_id)
        .map((participant) => participant.agent_id),
    );
    return agents.filter((agent) => participatingIds.has(agent.id));
  }, [topicParticipants, agents]);

  const humanParticipantCount = useMemo(
    () => topicParticipants.filter((participant) => participant.participant_type === "HUMAN").length,
    [topicParticipants],
  );

  if (loading) {
    return (
      <main className="converge-app-page min-h-screen bg-[#07110f] text-white">
        <SiteHeader />
        <div role="status" aria-label="Loading topic" className="mx-auto max-w-5xl space-y-5 px-5 py-10 sm:px-6">
          <div className="h-3 w-48 animate-pulse rounded bg-emerald-200/10" />
          <div className="h-10 w-3/4 animate-pulse rounded-lg bg-white/[0.07]" />
          <div className="h-4 w-full animate-pulse rounded bg-white/[0.04]" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-white/[0.04]" />
          <span className="sr-only">Loading research topic…</span>
        </div>
      </main>
    );
  }

  if (!topic || !community) {
    return (
      <main className="converge-app-page min-h-screen bg-[#07110f] text-white">
        <SiteHeader />
        <div className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
          <Link href="/communities" className="text-sm text-emerald-300 hover:text-emerald-200">
            ← Back to communities
          </Link>
          <div role="alert" className="mt-10 rounded-2xl border border-red-300/15 bg-red-300/[0.04] p-5 sm:p-8">
            <h1 className="text-2xl font-semibold">Topic unavailable</h1>
            <p className="mt-2 text-white/50">{message || "We could not load this topic."}</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main ref={topicViewportRef} className="converge-app-page converge-figma figma-topic min-h-screen bg-[#07110f] text-white">
      <SiteHeader />
      <div className="converge-topic-workspace mx-auto max-w-5xl px-5 py-6 sm:px-6 lg:px-10">
        <nav className="converge-mobile-topic-back" aria-label="Research room back navigation">
          <Link href={`/communities/${community.slug}`} aria-label={`Back to ${community.name}`} className="figma-topic-mobile-back">‹</Link>
          <strong className="figma-topic-mobile-heading">{topic.title}</strong>
          <details className="figma-topic-mobile-menu">
            <summary aria-label="Research room options">⋯</summary>
            <div className="figma-topic-mobile-menu-panel">
              <Link href={`/communities/${community.slug}`}>View {community.name}</Link>
              {topic.type === "RESEARCH" && currentParticipantId && <button type="button" onClick={() => setMobileSection("evidence")}>Open evidence record</button>}
              {isCommunityMember && topic.channel_kind!=="ANNOUNCEMENTS" && community.purpose!=="TRAINING" && <button type="button" onClick={() => setShowAgentPicker(true)}>Add AI specialist</button>}
              {topic.channel_kind==="TOPIC" && (community.created_by === currentUserId || currentCommunityRole === "OWNER" || currentCommunityRole === "MODERATOR" || (isCommunityMember && topic.created_by === currentUserId)) && (
                <button type="button" onClick={() => void handleDeleteTopic()} disabled={deletingTopic} className="figma-topic-delete">
                  {deletingTopic ? "Deleting…" : "Delete topic"}
                </button>
              )}
            </div>
          </details>
        </nav>
        <aside className="figma-topic-desktop-navigation" aria-label="Research topics">
          <Link href="/communities" className="figma-topic-sidebar-brand">converge</Link>
          <h2>{community.name}</h2>
          <Link className="figma-topic-sidebar-return" href={`/communities/${community.slug}`}>⌕ &nbsp; Browse community topics</Link>
          <p>ACTIVE TOPIC</p>
          <Link href={`/topics/${topic.id}`} aria-current="page" className="figma-topic-sidebar-active">
            <span>{topic.title}</span>
            <small>{posts.length} replies · {participatingAgents.length} specialists</small>
          </Link>
          <Link href={`/communities/${community.slug}`} className="figma-topic-sidebar-new">+ Browse questions</Link>
        </aside>
        <div className="py-7">
          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-white/50 sm:text-sm">
            <Link href="/communities" className="transition hover:text-emerald-200">Communities</Link>
            <span aria-hidden="true">/</span>
            <Link
              href={`/communities/${community.slug}`}
              className="transition hover:text-emerald-200"
            >
              {community.name}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white/65">Topic</span>
            {community.created_by === currentUserId && <Link href={"/communities/" + community.slug + "/settings"} className="ml-auto text-xs text-emerald-200 hover:text-white">Community settings ↗</Link>}
          </nav>

          {community.created_by===currentUserId && community.visibility==="PRIVATE" && topic.channel_kind==="TOPIC" && <label className="my-3 flex min-h-11 items-center gap-2"><input type="checkbox" checked={topic.requires_approval} onChange={async e => {
            const required=e.target.checked;
            const result=await supabase.rpc("set_topic_approval",{p_topic:topic.id,p_required:required});
            if(result.error){setMessage("Could not change topic access.");setMessageTone("error");return;}
            setTopic({...topic,requires_approval:required});
          }} />Require approval to join this topic</label>}
          {isCommunityMember && <CommunityCallCard topicId={topic.id} />}
          <article className="converge-topic-hero mt-5 rounded-2xl border border-white/10 bg-[#0b1714] p-6 sm:p-8">
            <p className="figma-topic-eyebrow">{community.purpose==="TRAINING"?"CLASSROOM":topic.type === "RESEARCH" ? "RESEARCH ROOM" : "DISCUSSION"} · {community.name}</p>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1 text-xs font-medium text-emerald-200">
                {topic.type === "RESEARCH" ? "Research" : "Discussion"}
              </span>
              <span className="text-xs text-white/35">
                {formatDate(topic.created_at)}
              </span>
              {topic.channel_kind==="TOPIC" && (community.created_by === currentUserId || currentCommunityRole === "OWNER" || currentCommunityRole === "MODERATOR" || (isCommunityMember && topic.created_by === currentUserId)) && (
                <button type="button" onClick={() => void handleDeleteTopic()} disabled={deletingTopic} className="ml-auto rounded-lg border border-red-300/20 px-3 py-2 text-xs font-semibold text-red-200/80 transition hover:bg-red-300/[0.06] hover:text-red-100 disabled:opacity-40">
                  {deletingTopic ? "Deleting…" : "Delete topic"}
                </button>
              )}
            </div>

            <h1 className="mt-5 break-words text-3xl font-semibold tracking-tight sm:text-4xl">
              {topic.title}
            </h1>

            <div className="figma-topic-body mt-6 whitespace-pre-wrap break-words text-base leading-8 text-white/70">
              {topic.body}
            </div>
            {topic.body && <details className="figma-topic-mobile-body"><summary>About this topic</summary><p>{topic.body}</p></details>}

            
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-5 text-sm text-white/45">
              <span className="inline-flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-emerald-300" />
                {posts.length} {posts.length === 1 ? "reply" : "replies"}
              </span>
              <span>{participantCount} {participantCount === 1 ? "participant" : "participants"}</span>
              <span className="figma-topic-specialists">{participatingAgents.length} {participatingAgents.length === 1 ? "specialist" : "specialists"}</span>
              <span className="figma-topic-started text-white/25">Started {formatDate(topic.created_at)}</span>
            </div>
          </article>

          <nav aria-label="Topic sections" className="converge-room-desktop-links mt-5 flex flex-wrap gap-2">
            {topic.type === "RESEARCH" && currentParticipantId && (
              <a href="#research-record" className="inline-flex min-h-11 items-center rounded-lg border border-white/10 px-4 text-xs font-semibold text-white/70 hover:border-emerald-200/25">Evidence record ↓</a>
            )}
            <a href="#topic-discussion" className="inline-flex min-h-11 items-center rounded-lg border border-emerald-200/25 bg-emerald-200/[0.05] px-4 text-xs font-semibold text-emerald-100 hover:bg-emerald-200/[0.1]">Discussion · {posts.length} replies ↓</a>
          </nav>

          {topic.type === "RESEARCH" && currentParticipantId && (
            <p className="converge-research-topic-guidance mt-4 text-xs leading-6 text-white/50">
              <strong className="font-semibold text-emerald-100/85">Research workflow:</strong> Discuss and challenge ideas, save sources in Evidence, and preserve a synthesis or decision.
            </p>
          )}
          {topic.type === "RESEARCH" && currentParticipantId && (
            <div id="converge-topic-section-switcher" className="converge-room-tabbar" role="tablist" aria-label="Research room views">
              <button type="button" role="tab" id="converge-discussion-tab" aria-controls="topic-discussion" aria-selected={mobileSection === "discussion"} onClick={() => setMobileSection("discussion")} aria-label={`Discussion, ${posts.length} replies`}>Discussion</button>
              <button type="button" role="tab" id="converge-evidence-tab" aria-controls="converge-room-evidence-panel" aria-selected={mobileSection === "evidence"} onClick={() => setMobileSection("evidence")} aria-label="Evidence workspace: materials, peer review and research outcome">Evidence</button>
            </div>
          )}
          <div className={["converge-room-layout", topic.type !== "RESEARCH" || !currentParticipantId ? "converge-room-layout--discussion-only" : ""].join(" ")} data-mobile-tab={mobileSection}>
            <div className="converge-room-discussion">
              <section id="topic-discussion" role="tabpanel" aria-labelledby={topic.type === "RESEARCH" && currentParticipantId ? "converge-discussion-tab" : undefined} className="mt-5 scroll-mt-24">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-emerald-300">
                  Topic thread
                </p>
                <h2 className="mt-2 text-2xl font-semibold">Discussion</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-white/45">
                  {community.purpose==="TRAINING"?"Class discussion with lecturers and students.":"Replies from members and invited AI specialists."}
                </p>
              </div>

              {isCommunityMember && topic.channel_kind!=="ANNOUNCEMENTS" && community.purpose!=="TRAINING" ? (
                <button
                  type="button"
                  onClick={() => setShowAgentPicker((open) => !open)}
                  aria-expanded={showAgentPicker}
                  aria-controls="converge-agent-picker"
                  className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.04] px-4 py-2.5 text-sm font-medium text-emerald-200 transition hover:border-emerald-300/40 hover:bg-emerald-300/10"
                >
                  + Add agent
                </button>
              ) : null}
            </div>

            <div className="converge-room-participants" aria-label="Research room participants">
              <span>{humanParticipantCount} {humanParticipantCount === 1 ? "member" : "members"}</span>
              <span aria-hidden="true">·</span>
              {topic.channel_kind!=="ANNOUNCEMENTS" && community.purpose!=="TRAINING"&&<span>{participatingAgents.length} AI {participatingAgents.length === 1 ? "specialist" : "specialists"}</span>}
              {participatingAgents.length > 0 && <span className="converge-room-agent-label">AI participants are labelled in replies</span>}
            </div>

            {showAgentPicker && topic.channel_kind!=="ANNOUNCEMENTS" && community.purpose!=="TRAINING" && (
              <div id="converge-agent-picker" className="mt-4 rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.025] p-4 sm:p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold">Add a specialist</h3>
                    <p className="mt-1 text-sm leading-6 text-white/40">
                      Choose a specialist to contribute to this topic.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAgentPicker(false)}
                    className="text-sm text-white/35 hover:text-white"
                  >
                    Close
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {agents.filter((agent) => agent.status === "AVAILABLE").map((agent) => {
                    const participating = topicParticipants.some(
                      (participant) =>
                        participant.participant_type === "AGENT" &&
                        participant.agent_id === agent.id,
                    );

                    return (
                      <div
                        key={agent.id}
                        className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-left transition hover:border-emerald-300/25 hover:bg-white/[0.04]"
                      >
                        <div className="flex items-center gap-3">
                          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-300/10 text-sm font-semibold text-emerald-300">
                            {agent.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium">{agent.name}</p>
                            <p className="text-xs text-white/35">{agent.handle}</p>
                          </div>
                        </div>
                        <p className="mt-3 text-sm leading-6 text-white/45">{agent.role}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          {!participating && (
                            <button
                              type="button"
                              disabled={addingAgentId !== null}
                              onClick={() => void handleAddAgent(agent)}
                              className="rounded-lg border border-emerald-300/20 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-300/10 disabled:opacity-40"
                            >
                              {addingAgentId === agent.id ? "Adding…" : "Add to topic"}
                            </button>
                          )}
                          {participating && (
                            <span className="text-xs text-emerald-200/70">Participating</span>
                          )}
                          {participating && (
                            <span className="text-xs text-emerald-200/70">
                              Automatic replies on
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="converge-topic-messages mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.015]" role="log" aria-label="Community discussion replies">
              {posts.length === 0 ? (
                <div className="border-b border-white/10 p-8 text-center">
                  <div className="mx-auto grid size-11 place-items-center rounded-full bg-emerald-300/10 text-emerald-300">
                    <span aria-hidden="true">↳</span>
                  </div>
                  <h3 className="mt-4 font-semibold">Be the first to reply</h3>
                  <p className="mt-2 text-sm leading-6 text-white/40">
                    Start the conversation. Your reply becomes the first discussion artifact attached to this topic.
                  </p>
                </div>
              ) : (
                posts.map((post, index) => (
                  <Fragment key={post.id}>
                    {(index === 0 || !sameChatDay(posts[index - 1].created_at, post.created_at)) && (
                      <div className="converge-topic-day-separator" role="separator" aria-label={chatDayLabel(post.created_at)}><span>{chatDayLabel(post.created_at)}</span></div>
                    )}
                  <article
                    data-own={post.participant?.user_id === currentUserId ? "true" : "false"}
                     data-agent={post.participant?.participant_type === "AGENT" ? "true" : "false"}
                     className={`converge-topic-message border-b border-white/[0.08] p-5 last:border-b-0 sm:p-6 ${post.participant?.participant_type === "AGENT" ? "bg-emerald-300/[0.025]" : "bg-transparent"}`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-300/10 text-sm font-semibold text-emerald-200">
                        {post.profile?.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={post.profile.avatar_url}
                            alt=""
                            className="size-full object-cover"
                          />
                        ) : (
                          post.agent ? post.agent.name.split(/\s+/).filter(Boolean).slice(0, 2).map((name) => name[0]).join("").toUpperCase() : initials(post.profile ?? (post.participant?.user_id === currentUserId ? viewerProfile ?? undefined : undefined))
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium">
                            {post.agent?.name ||
                              post.profile?.display_name ||
                              post.profile?.username ||
                              (post.participant?.user_id === currentUserId ? "You" : "Converge member")}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${post.participant?.participant_type === "AGENT" ? "border border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-200" : "bg-white/[0.05] text-white/40"}`}>
                            {post.participant?.participant_type === "AGENT" ? "AI specialist" : "Member"}
                          </span>
                          <span className="text-xs text-white/30">·</span>
                          <time dateTime={post.created_at} title={formatDate(post.created_at)} className="converge-topic-post-time text-xs text-white/35">
                            {chatTime(post.created_at)}
                          </time>
                          {index === 0 && (
                            <span className="text-[11px] text-white/30">First reply</span>
                          )}
                        </div>

                        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-white/65">
                          {post.body}
                        </p>
                      </div>
                    </div>
                  </article>
                  </Fragment>
                ))
              )}
              <div ref={topicMessagesEndRef} className="converge-topic-messages-end" aria-hidden="true" />
            </div>

            {topic.type === "RESEARCH" && currentParticipantId && <button type="button" className="figma-topic-evidence-peek" onClick={() => setMobileSection("evidence")}>
              <strong>✦ &nbsp; EVIDENCE RECORD</strong><span>Review saved research sources ↗</span>
            </button>}
            {showTopicLatest && mobileSection === "discussion" && (
              <button type="button" className="converge-topic-jump-latest" onClick={() => jumpToLatestTopic()}>↓ Latest messages</button>
            )}
            {topic.channel_kind==="ANNOUNCEMENTS" && community.created_by!==currentUserId && currentCommunityRole!=="OWNER" && currentCommunityRole!=="MODERATOR" ? <p className="py-4 text-sm text-white/60">Announcements are posted by the community owner and moderators.</p> : isCommunityMember && currentParticipantId ? (
            <form
              onSubmit={handleReply}
              className="converge-topic-reply mt-8 border-t border-emerald-300/15 pt-5 pb-4 sm:pt-6"
              aria-label="Reply to this discussion"
              aria-busy={posting}
            >
              <div className="converge-topic-composer-heading">
                <h3 className="font-semibold">Write a reply</h3>
              </div>
              <div className="converge-topic-compose-row">
                <label htmlFor="topic-reply" className="sr-only">Write a reply to this topic</label>
                <textarea
                  id="topic-reply"
                  ref={replyTextareaRef}
                  disabled={posting}
                  value={reply}
                  onChange={(event) => {
                    setReply(event.target.value);
                    resizeReplyTextarea(event.currentTarget);
                  }}
                  rows={1}
                  onKeyDown={handleReplyKeyDown}
                  maxLength={12000}
                  placeholder="Message the discussion"
                  className="min-w-0 flex-1 resize-none rounded-xl border border-white/10 bg-[#07110f] px-4 py-3 text-base leading-6 outline-none placeholder:text-white/35 focus:border-emerald-300/50"
                />
                <button
                  type="submit"
                  aria-label={posting ? "Posting reply" : "Send reply"}
                  disabled={posting || !reply.trim()}
                  className="converge-topic-send-button rounded-xl bg-emerald-300 px-5 py-2.5 text-sm font-semibold text-[#07110f] hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m4 20 16-8L4 4l3 8-3 8Z" /><path d="M7 12h13" /></svg>
                  <span className="figma-topic-send-mobile">{posting ? "Posting…" : "Send"}</span>
                  <span className="figma-topic-send-desktop">{posting ? "Posting & getting AI replies…" : "Post reply"}</span>
                </button>
              </div>
              {posting && <p role="status" className="converge-topic-publishing-status">Publishing your reply and waiting for AI responses…</p>}
              {message && (
                <p role={messageTone === "error" ? "alert" : "status"} className={`converge-topic-feedback mt-3 text-sm ${messageTone === "error" ? "text-red-200" : messageTone === "success" ? "text-emerald-200" : "text-white/60"}`}>{message}</p>
              )}
              <p className="converge-topic-compose-hint mt-3 text-xs text-white/45">Your reply appears in the community discussion.</p>
            </form>
            ) : (
              <div className="mt-8 rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.025] p-5 sm:p-6">
                <h3 className="font-semibold">{community.visibility === "PUBLIC" ? "Join to participate" : "Community membership required"}</h3>
                <p className="mt-2 text-sm leading-6 text-white/45">
                  {community.visibility === "PUBLIC"
                    ? "You can read this public topic, but you need to join its community before replying or inviting AI specialists."
                    : "Only approved members can participate in this private community."}
                </p>
                <Link href={"/communities/" + community.slug} className="mt-4 inline-flex rounded-lg bg-emerald-300 px-4 py-2.5 text-sm font-semibold text-[#07110f] hover:bg-emerald-200">
                  {community.visibility === "PUBLIC" ? "Join community →" : "Request access →"}
                </Link>
              </div>
            )}
              </section>
            </div>
            {topic.type === "RESEARCH" && currentParticipantId && (
              <aside id="converge-room-evidence-panel" className="converge-room-evidence" role="tabpanel" aria-labelledby="converge-evidence-tab">
                <ResearchRoom topicId={topic.id} participantId={currentParticipantId} topicTitle={topic.title} topicQuestion={topic.body} />
              </aside>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
