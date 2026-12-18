"use client";

import "./floating-navigation.css";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";

type TopNavIconName = "home" | "communities" | "activity" | "people" | "organizations" | "network" | "messages" | "calls" | "agents" | "notifications" | "workspaces" | "more" | "profile" | "settings" | "signout" | "help";

const links: { href: string; label: string; icon: TopNavIconName }[] = [
  { href: "/communities", label: "Research spaces", icon: "communities" },
  { href: "/people", label: "People", icon: "people" },
  { href: "/organizations", label: "Organisations", icon: "organizations" },
  { href: "/network", label: "Network", icon: "network" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/calls", label: "Calls", icon: "calls" },
  { href: "/agents", label: "AI specialists", icon: "agents" },
  { href: "/workspaces", label: "Workspaces", icon: "workspaces" },
];

const desktopLinks: { href: string; label: string; icon: TopNavIconName }[] = [
  { href: "/communities", label: "Research", icon: "communities" },
  { href: "/people", label: "People", icon: "people" },
  { href: "/messages", label: "Messages", icon: "messages" },
  { href: "/agents", label: "AI experts", icon: "agents" },
  { href: "/notifications", label: "Alerts", icon: "notifications" },
];

const moreLinks = ["/workspaces", "/calls", "/organizations", "/network"].flatMap((href) =>
  links.filter((link) => link.href === href)
);
const moreDescriptions: Record<string, string> = {
  "/workspaces": "Choose a focused environment",
  "/calls": "Voice and video call history",
  "/organizations": "Find groups and research labs",
  "/network": "Connections and follows",
};

function TopNavGlyph({ name }: { name: TopNavIconName }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className: "converge-nav-icon",
  };
  switch (name) {
    case "home":
      return <svg {...common}><path d="m3 10.5 9-7.3 9 7.3M5.5 9v11h13V9M9.5 20v-6h5v6" /></svg>;
    case "communities":
      return <svg {...common}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>;
    case "activity":
      return <svg {...common}><path d="M3 12h4l2.2-6 4.4 12 2.2-6H21" /></svg>;
    case "people":
      return <svg {...common}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 20v-1.4a5.5 5.5 0 0 1 11 0V20M16 5.4a3.2 3.2 0 0 1 0 6.2M17 15a4.8 4.8 0 0 1 3.5 4.6" /></svg>;
    case "organizations":
      return <svg {...common}><path d="M4 20.5h16M6 20V4.5h12V20M9 8h1.5M13.5 8H15M9 11.5h1.5M13.5 11.5H15M10 20v-4h4v4" /></svg>;
    case "network":
      return <svg {...common}><circle cx="12" cy="5" r="2.3" /><circle cx="5" cy="18" r="2.3" /><circle cx="19" cy="18" r="2.3" /><path d="m10.9 7-4.7 8.9M13.1 7l4.7 8.9M7.5 18h9" /></svg>;
    case "messages":
      return <svg {...common}><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-1-4.2A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h8M8 14.5h5" /></svg>;
    case "calls":
      return <svg {...common}><path d="M7.8 3.8a1.5 1.5 0 0 1 1.8-.4l2.7 1.5a1.6 1.6 0 0 1 .6 2l-1.2 2.1a13 13 0 0 0 3.3 3.3l2.1-1.2a1.6 1.6 0 0 1 2 .6l1.5 2.7a1.5 1.5 0 0 1-.4 1.8c-1.5 1.3-3.1 1.6-5 .9-5.1-1.8-9.1-5.8-10.9-10.9-.7-1.9-.4-3.5.9-5Z" /></svg>;
    case "agents":
      return <svg {...common}><path d="m12 2.8 2.4 6.1 6.2 2.4-6.2 2.4-2.4 6.2-2.4-6.2-6.1-2.4 6.1-2.4L12 2.8Z" /><path d="m19.5 15.5 1.1 2.8 2.6 1.1-2.6 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1 1.1-2.8Z" /></svg>;
    case "notifications":
      return <svg {...common}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>;
    case "workspaces":
      return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1.4" /><rect x="14" y="3" width="7" height="7" rx="1.4" /><rect x="3" y="14" width="7" height="7" rx="1.4" /><rect x="14" y="14" width="7" height="7" rx="1.4" /><path d="M10 6.5h4M6.5 10v4M17.5 10v4M10 17.5h4" /></svg>;
    case "more":
      return <svg {...common}><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></svg>;
    case "profile":
      return <svg {...common}><circle cx="12" cy="8" r="3.4" /><path d="M4.5 20v-1.2a7.5 7.5 0 0 1 15 0V20" /></svg>;
    case "settings":
      return <svg {...common}><circle cx="12" cy="12" r="3.1" /><path d="M19.4 13.9 21 15l-1.8 3.1-1.9-.6a7.9 7.9 0 0 1-1.6 1l-.4 2h-3.6l-.4-2a7.9 7.9 0 0 1-1.6-1l-1.9.6L6 15l1.6-1.1a7.2 7.2 0 0 1 0-1.9L6 10.9l1.8-3.1 1.9.6a7.9 7.9 0 0 1 1.6-1l.4-2h3.6l.4 2a7.9 7.9 0 0 1 1.6 1l1.9-.6 1.8 3.1-1.6 1.1a7.2 7.2 0 0 1 0 1.9Z" /></svg>;
    case "signout":
      return <svg {...common}><path d="M10 5H5.5v14H10M14 8l4 4-4 4M8 12h10" /></svg>;
    case "help":
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M9.7 9a2.4 2.4 0 1 1 4.1 1.7c-1.1 1-1.8 1.2-1.8 2.8M12 17h.01" /></svg>;
  }
}

const mobileLinksPrimary = [
  { href: "/communities", label: "Research", kind: "spaces" },
  { href: "/people", label: "Discover", kind: "discover" },
  { href: "/messages", label: "Inbox", kind: "inbox" },
  { href: "/agents", label: "AI", kind: "agents" },
] as const;

function MobileGlyph({ name }: { name: (typeof mobileLinksPrimary)[number]["kind"] | "more" | "notifications" }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  switch (name) {
    case "spaces": return <svg {...common}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>;
    case "discover": return <svg {...common}><circle cx="9" cy="8" r="3" /><path d="M3 20v-1.5a6 6 0 0 1 12 0V20M17 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5" /></svg>;
    case "agents": return <svg {...common}><path d="m12 2.8 2.4 6.1 6.2 2.4-6.2 2.4-2.4 6.2-2.4-6.2-6.1-2.4 6.1-2.4L12 2.8Z" /><path d="m19.5 15.5 1.1 2.8 2.6 1.1-2.6 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1 1.1-2.8Z" /></svg>;
    case "notifications": return <svg {...common}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>;
    case "inbox": return <svg {...common}><path d="M4 4.5h16v15H4z" /><path d="m4 8 8 5.2L20 8M9 15h6" /></svg>;
    default: return <svg {...common}><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none" /></svg>;
  }
}

function isActiveDestination(pathname: string, href: string) {
  if (href === "/communities") return pathname.startsWith("/communities") || pathname.startsWith("/topics/");
  if (href === "/people") return pathname.startsWith("/people") || pathname.startsWith("/u/");
  return pathname === href || pathname.startsWith(href + "/");
}

function getInitials(value: string) {
  return value.trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "C";
}

export function SiteHeader() {
  const pathname = usePathname();
  // Detail screens own their mobile back button and composer. A permanent global dock
  // makes those screens cramped and can cover the chat input when the keyboard opens.
  const isFocusedMobileRoute = /^\/(?:messages|topics|calls)\/[^/]+\/?$/.test(pathname) ||
    /^\/communities\/[^/]+\/call\/?$/.test(pathname);
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState("");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [topicAlert, setTopicAlert] = useState<{ recipient: string; title: string; href: string } | null>(null);
  useEffect(() => {
    if (!topicAlert) return;
    const timer = window.setTimeout(() => setTopicAlert(null), 12000);
    return () => window.clearTimeout(timer);
  }, [topicAlert]);
  const [authReady, setAuthReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const muted = "text-white/55 hover:text-white";

  useEffect(() => {
    setMoreOpen(false);
    setAccountOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !moreMenuRef.current?.contains(event.target)) setMoreOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreOpen(false);
    }
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) setAccountOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setAccountOpen(false);
    }
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountOpen]);

  useEffect(() => {
    if (!mobileOpen || !authReady || !userEmail) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = document.getElementById("converge-mobile-more-panel");
    const focusable = () => Array.from(
      panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [],
    ).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        mobileMenuTriggerRef.current?.focus();
      }
      if (event.key !== "Tab") return;
      const elements = focusable();
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, authReady, userEmail]);

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setUserEmail(data.user?.email ?? null);
      setUserId(data.user?.id ?? null);
      const metadataName = data.user?.user_metadata?.full_name ?? data.user?.user_metadata?.name ?? "";
      const metadataAvatar = data.user?.user_metadata?.avatar_url ?? data.user?.user_metadata?.picture;
      setProfileName(typeof metadataName === "string" ? metadataName : "");
      setProfileAvatarUrl(typeof metadataAvatar === "string" ? metadataAvatar : null);
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      setUserId(session?.user?.id ?? null);
      const metadataName = session?.user?.user_metadata?.full_name ?? session?.user?.user_metadata?.name ?? "";
      const metadataAvatar = session?.user?.user_metadata?.avatar_url ?? session?.user?.user_metadata?.picture;
      setProfileName(typeof metadataName === "string" ? metadataName : "");
      setProfileAvatarUrl(typeof metadataAvatar === "string" ? metadataAvatar : null);
      setAuthReady(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setProfileName("");
      setProfileAvatarUrl(null);
      return () => { active = false; };
    }

    async function loadProfileBadge() {
      const { data, error } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", userId)
        .maybeSingle();
      if (!active || error || !data) return;
      setProfileName(data.display_name ?? "");
      setProfileAvatarUrl(data.avatar_url ?? null);
    }

    void loadProfileBadge();
    return () => { active = false; };
  }, [supabase, userId]);

  useEffect(() => {
    if (!userId) {
      setUnreadNotifications(0);
      return;
    }

    let active = true;
    async function loadUnreadCount() {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", userId)
        .eq("is_read", false);
      if (active && !error) setUnreadNotifications(count ?? 0);
    }

    void loadUnreadCount();
    const channel = supabase.channel(`header-notifications-${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `recipient_id=eq.${userId}`,
      }, (event) => {
        void loadUnreadCount();
        if (!active || event.eventType !== "INSERT") return;
        const row = event.new;
        if (row.notification_type === "topic_call" && row.recipient_id === userId &&
            typeof row.title === "string" && typeof row.href === "string" &&
            /^\/topics\/[0-9a-f-]{36}$/.test(row.href)) {
          setTopicAlert({recipient: row.recipient_id, title: row.title, href: row.href});
        }
      })
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setSignOutError("We could not sign you out. Please try again.");
        return;
      }
      setUserEmail(null);
      setMobileOpen(false);
      setAccountOpen(false);
      router.replace("/");
      router.refresh();
    } catch {
      setSignOutError("We could not sign you out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  const mobileMoreOverlay = mobileOpen && authReady && userEmail && typeof document !== "undefined"
    ? createPortal(
        <>
          <button
            type="button"
            className="converge-mobile-more-backdrop"
            aria-label="Close More menu"
            onClick={() => setMobileOpen(false)}
          />
          <section
            id="converge-mobile-more-panel"
            className="converge-mobile-more-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="converge-mobile-more-title"
          >
            <div className="converge-mobile-more-panel__header">
              <div>
                <p>CONVERGE MENU</p>
                <h2 id="converge-mobile-more-title">More</h2>
              </div>
              <button type="button" className="converge-mobile-more-panel__close" aria-label="Close More menu" onClick={() => { setMobileOpen(false); mobileMenuTriggerRef.current?.focus(); }}>×</button>
            </div>
            <p className="converge-mobile-more-panel__label">Explore</p>
            <nav className="converge-mobile-more-grid" aria-label="More destinations">
              {moreLinks.map((link) => {
                const active = pathname === link.href || pathname.startsWith(link.href + "/");
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={["converge-mobile-more-link", active ? "is-active" : ""].join(" ")}
                  >
                    <TopNavGlyph name={link.icon} />
                    <span className="converge-more-destination-copy"><strong>{link.label}</strong><small>{moreDescriptions[link.href]}</small></span>
                    <span className="converge-mobile-more-link__arrow" aria-hidden="true">↗</span>
                  </Link>
                );
              })}
            </nav>
            <p className="converge-mobile-more-panel__label">Your account</p>
            <nav className="converge-mobile-more-account" aria-label="Account links">
              <Link href="/profile" onClick={() => setMobileOpen(false)} className={pathname === "/profile" ? "is-active" : ""}>
                <TopNavGlyph name="profile" /><span>My profile</span><span className="converge-mobile-more-link__arrow" aria-hidden="true">↗</span>
              </Link>
              <Link href="/settings" onClick={() => setMobileOpen(false)} className={pathname === "/settings" ? "is-active" : ""}>
                <TopNavGlyph name="settings" /><span>Settings</span><span className="converge-mobile-more-link__arrow" aria-hidden="true">↗</span>
              </Link>
              <Link href="/notifications" onClick={() => setMobileOpen(false)} className={pathname === "/notifications" ? "is-active" : ""}>
                <TopNavGlyph name="notifications" /><span>Notifications</span>{unreadNotifications > 0 && <span className="converge-mobile-more-count">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
              </Link>
            </nav>
            <div className="converge-mobile-more-panel__footer">
              <span title={userEmail}>{userEmail}</span>
              <button type="button" onClick={() => { setMobileOpen(false); void handleSignOut(); }} disabled={signingOut}>
                <TopNavGlyph name="signout" /><span>{signingOut ? "Signing out…" : "Sign out"}</span>
              </button>
            </div>
          </section>
        </>,
        document.body,
      )
    : null;

  return (
    <>
    <header className={["converge-app-header sticky top-0 z-30 border-b border-white/[0.08] bg-[#0b1110]/90 text-white backdrop-blur-xl", isFocusedMobileRoute ? "converge-app-header--focused" : ""].join(" ")}>
      <div className="converge-site-header__inner mx-auto grid h-[72px] max-w-[1480px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-5 sm:px-8 lg:px-14">
        <Link href={userEmail ? "/communities" : "/"} className="converge-brand-link justify-self-start" aria-label="Converge home" onClick={() => setMobileOpen(false)}>
          <Image
            src="/converge-header-lockup.svg"
            alt="Converge"
            width={180}
            height={42}
            priority
            className="converge-brand-image"
          />
          <Image
            src="/converge-symbol-mint.svg"
            alt=""
            width={46}
            height={46}
            aria-hidden="true"
            className="converge-brand-symbol"
          />
        </Link>

        <nav aria-label="Main navigation" className="converge-primary-nav hidden items-center gap-0.5 justify-self-center lg:flex">
          {desktopLinks.map((link) => {
            const active = isActiveDestination(pathname, link.href);
            return (
              <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined} className={["converge-primary-nav__link", active ? "is-active" : "", active ? "text-white" : muted].join(" ")}>
                <span className="converge-nav-icon-wrap">
                  <TopNavGlyph name={link.icon} />
                  {link.href === "/notifications" && unreadNotifications > 0 && <span className="converge-nav-count">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
                </span>
                <span className="converge-nav-label">{link.label}</span>
              </Link>
            );
          })}
          <div className="converge-nav-more" ref={moreMenuRef}>
            <button type="button" aria-expanded={moreOpen} aria-controls="converge-more-menu" onClick={() => setMoreOpen((open) => !open)} className={["converge-primary-nav__link converge-primary-nav__button", moreOpen || moreLinks.some((link) => pathname === link.href || pathname.startsWith(link.href + "/")) ? "is-active" : "", moreOpen || moreLinks.some((link) => pathname === link.href || pathname.startsWith(link.href + "/")) ? "text-white" : muted].join(" ")}>
              <TopNavGlyph name="more" />
              <span className="converge-nav-label">More</span>
            </button>
            {moreOpen && (
              <div id="converge-more-menu" className="converge-more-menu" role="menu" aria-label="More destinations">
                <p className="converge-more-menu__eyebrow">Explore Converge</p>
                {moreLinks.map((link) => {
                  const active = pathname === link.href || pathname.startsWith(link.href + "/");
                  return (
                    <Link key={link.href} href={link.href} role="menuitem" onClick={() => setMoreOpen(false)} className={["converge-more-menu__link", active ? "is-active" : ""].join(" ")}>
                      <TopNavGlyph name={link.icon} />
                      <span className="converge-more-destination-copy"><strong>{link.label}</strong><small>{moreDescriptions[link.href]}</small></span>
                      <span className="converge-more-menu__arrow" aria-hidden="true">↗</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        <div className="converge-site-header__actions flex items-center justify-self-end">
          {authReady && userEmail ? (
            <div className="converge-account-menu" ref={accountMenuRef}>
              <button
                type="button"
                aria-label={`Open account menu for ${profileName || userEmail}`}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-controls="converge-account-menu-panel"
                onClick={() => setAccountOpen((open) => !open)}
                className="converge-account-trigger"
              >
                <span className="converge-account-avatar" aria-hidden="true">
                  {profileAvatarUrl ? <img src={profileAvatarUrl} alt="" /> : <span>{getInitials(profileName || userEmail)}</span>}
                </span>
                <svg className="converge-account-caret" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5.5 7.5 4.5 4.5 4.5-4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              {accountOpen && (
                <div id="converge-account-menu-panel" className="converge-account-menu__panel" role="menu" aria-label="Account menu">
                  <div className="converge-account-menu__identity">
                    <span className="converge-account-avatar converge-account-avatar--large" aria-hidden="true">
                      {profileAvatarUrl ? <img src={profileAvatarUrl} alt="" /> : <span>{getInitials(profileName || userEmail)}</span>}
                    </span>
                    <span className="converge-account-menu__identity-copy">
                      <strong>{profileName.trim() || userEmail.split("@")[0] || "Converge member"}</strong>
                      <span>{userEmail}</span>
                    </span>
                  </div>
                  <div className="converge-account-menu__divider" />
                  <Link href="/profile" role="menuitem" onClick={() => setAccountOpen(false)} className={["converge-account-menu__item", pathname === "/profile" ? "is-active" : ""].join(" ")}>
                    <TopNavGlyph name="profile" /><span>My profile</span><span className="converge-account-menu__arrow">↗</span>
                  </Link>
                  <Link href="/settings" role="menuitem" onClick={() => setAccountOpen(false)} className={["converge-account-menu__item", pathname === "/settings" ? "is-active" : ""].join(" ")}>
                    <TopNavGlyph name="settings" /><span>Settings</span><span className="converge-account-menu__arrow">↗</span>
                  </Link>
                  <Link href="/notifications" role="menuitem" onClick={() => setAccountOpen(false)} className={["converge-account-menu__item", pathname === "/notifications" ? "is-active" : ""].join(" ")}>
                    <TopNavGlyph name="notifications" /><span>Notifications</span>{unreadNotifications > 0 && <span className="converge-account-menu__count">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
                  </Link>
                  <Link href="/communities" role="menuitem" onClick={() => setAccountOpen(false)} className={["converge-account-menu__item", pathname.startsWith("/communities") ? "is-active" : ""].join(" ")}>
                    <TopNavGlyph name="communities" /><span>Research spaces</span><span className="converge-account-menu__arrow">↗</span>
                  </Link>
                  <Link href="/agents" role="menuitem" onClick={() => setAccountOpen(false)} className={["converge-account-menu__item", pathname.startsWith("/agents") ? "is-active" : ""].join(" ")}>
                    <TopNavGlyph name="agents" /><span>AI registry</span><span className="converge-account-menu__arrow">↗</span>
                  </Link>
                  <div className="converge-account-menu__divider" />
                  <button type="button" role="menuitem" onClick={() => { setAccountOpen(false); void handleSignOut(); }} disabled={signingOut} className="converge-account-menu__item converge-account-menu__signout">
                    <TopNavGlyph name="signout" /><span>{signingOut ? "Signing out…" : "Sign out"}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link href="/sign-in" className={["hidden px-2 py-2 text-[13px] font-semibold transition xl:block", muted].join(" ")}>Sign in</Link>
              <Link href="/sign-up" className="inline-flex items-center gap-2 rounded-full bg-emerald-300 px-4 py-2.5 text-[13px] font-semibold text-[#0b1110] transition hover:bg-emerald-200 sm:px-5">
                Get started <span aria-hidden="true">↗</span>
              </Link>
            </>
          )}
          <button type="button" aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)} className={["grid size-10 place-items-center rounded-xl border border-white/10 text-white/75 transition hover:bg-white/[0.05] lg:hidden", userEmail ? "hidden" : "grid"].join(" ")}>
            <span className="sr-only">Menu</span>
            <span className="flex flex-col gap-1.5">
              <span className={["h-px w-4 bg-current transition", mobileOpen ? "translate-y-1 rotate-45" : ""].join(" ")} />
              <span className={["h-px w-4 bg-current transition", mobileOpen ? "-translate-y-1 -rotate-45" : ""].join(" ")} />
            </span>
          </button>
        </div>
      </div>

      {mobileOpen && !userEmail && (
        <div className="border-t border-white/[0.09] bg-[#0b1110] px-5 pb-24 pt-3 lg:hidden">
          <nav aria-label="Mobile navigation" className="grid gap-1">
            {links.map((link) => {
              const active = pathname === link.href || pathname.startsWith(link.href + "/");
              return <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)} className={["rounded-xl px-3 py-3 text-sm font-medium transition", active ? "bg-white/[0.06] text-white" : muted].join(" ")}>{link.label}</Link>;
            })}
            {userEmail ? (
              <>
                <Link href="/notifications" onClick={() => setMobileOpen(false)} className={["flex items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold", pathname === "/notifications" ? "bg-emerald-200/[0.08] text-emerald-100" : "text-white/70"].join(" ")}><span>Notifications</span>{unreadNotifications > 0 && <span className="rounded-full bg-emerald-200 px-2 py-0.5 text-[10px] font-bold text-[#0b1710]">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}</Link>
                <Link href="/profile" onClick={() => setMobileOpen(false)} className={["rounded-xl px-3 py-3 text-sm font-semibold", pathname === "/profile" ? "bg-emerald-200/[0.08] text-emerald-100" : "text-emerald-200"].join(" ")}>My profile ↗</Link>
                <Link href="/settings" onClick={() => setMobileOpen(false)} className={["rounded-xl px-3 py-3 text-sm font-semibold", pathname === "/settings" ? "bg-emerald-200/[0.08] text-emerald-100" : "text-emerald-200"].join(" ")}>Settings ↗</Link>
                <p className="truncate px-3 py-2 text-xs text-white/40">{userEmail}</p>
                <button type="button" onClick={handleSignOut} disabled={signingOut} className="px-3 py-3 text-left text-sm font-medium text-white/65">{signingOut ? "Signing out…" : "Sign out"}</button>
              </>
            ) : (
              <>
                <Link href="/sign-in" onClick={() => setMobileOpen(false)} className={["px-3 py-3 text-sm font-medium", muted].join(" ")}>Sign in</Link>
                <Link href="/sign-up" onClick={() => setMobileOpen(false)} className="px-3 py-3 text-sm font-semibold text-emerald-300">Create account ↗</Link>
              </>
            )}
          </nav>
        </div>
      )}

      {topicAlert && topicAlert.recipient === userId && createPortal(
        <div role="status" className="fixed left-1/2 z-[100] flex w-[min(92vw,26rem)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-[#afc8bb] bg-[#fffdf8] p-2 pl-4 text-[#173f31] shadow-lg" style={{top:"calc(env(safe-area-inset-top) + 12px)"}}>
          <Link className="min-w-0 flex-1 break-words py-1 text-sm font-semibold" href={topicAlert.href} onClick={() => setTopicAlert(null)}>
            {topicAlert.title}<span className="block text-xs underline">Open topic</span>
          </Link>
          <button className="size-11 shrink-0 text-xl" aria-label="Dismiss call notification" onClick={() => setTopicAlert(null)}>×</button>
        </div>, document.body)}
    </header>
      {signOutError && (
        <div role="alert" className="fixed inset-x-4 top-[90px] z-[95] mx-auto flex max-w-md items-center justify-between gap-4 rounded-xl border border-red-300/30 bg-[#181411] px-4 py-3 text-xs text-red-100 shadow-xl">
          <span>{signOutError}</span>
          <button type="button" onClick={() => setSignOutError("")} className="shrink-0 font-semibold text-red-200 underline underline-offset-4">Dismiss</button>
        </div>
      )}
      {mobileMoreOverlay}
      {authReady && userEmail && (!isFocusedMobileRoute || /^\/(?:topics|messages)\/[^/]+\/?$/.test(pathname)) && (
        <FloatingNavigation focused={isFocusedMobileRoute}>{<nav className="floating-nav-actions" aria-label="Mobile primary navigation">
          {mobileLinksPrimary.map((item) => {
            const active = isActiveDestination(pathname, item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} onClick={() => setMobileOpen(false)} className={["floating-nav-link", active ? "is-active" : ""].join(" ")}>
                <span className="figma-dock-glyph"><MobileGlyph name={item.kind} /></span>
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button ref={mobileMenuTriggerRef} type="button" aria-haspopup="dialog" aria-controls="converge-mobile-more-panel" aria-expanded={Boolean(mobileOpen && userEmail)} aria-label={mobileOpen && userEmail ? "Close More menu" : "Open More menu"} onClick={() => setMobileOpen((open) => !open)} className={["floating-nav-link", mobileOpen || !mobileLinksPrimary.some((item) => isActiveDestination(pathname, item.href)) ? "is-active" : ""].join(" ")}>
            <span className="figma-dock-glyph"><MobileGlyph name="more" /></span>
            <span>More</span>
            {unreadNotifications > 0 && <span className="converge-mobile-dock__badge" aria-label={`${unreadNotifications} unread notifications`}>{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
          </button>
        </nav>}</FloatingNavigation>
      )}
    </>
  );
}

import {rememberPosition} from "@/lib/beta";
const floatingPositionKey = "converge.mobileNavigationPosition";

function FloatingNavigation({ children, focused }: { children: React.ReactNode; focused: boolean }) {
  const [open, setOpen] = useState(false);
  const [menuLayout, setMenuLayout] = useState<{ left: boolean; below: boolean; grid?: { x: number; y: number } }>({ left: false, below: false });
  const [typing, setTyping] = useState(false);
  const launcher = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    try {
      const saved = rememberPosition() && JSON.parse(localStorage.getItem(floatingPositionKey) ?? "null");
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) setPosition(bound(saved.x, saved.y));
    } catch {
      // Navigation works with the default position when storage is unavailable.
    }
    function resize() {
      setPosition(p => p && bound(p.x, p.y));
      setOpen(false);
    }
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !launcher.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener("pointerdown", dismissOutside, true);
    return () => document.removeEventListener("pointerdown", dismissOutside, true);
  }, [open]);

  useEffect(() => {
    if (!focused) return;

    function updateComposerFocus(target: EventTarget | null) {
      const editing = target instanceof Element && target.matches("textarea#topic-reply, textarea#message-body");
      setTyping(editing);
      if (editing) setOpen(false);
    }

    function onFocusIn(event: FocusEvent) { updateComposerFocus(event.target); }
    function onFocusOut(event: FocusEvent) { updateComposerFocus(event.relatedTarget); }

    updateComposerFocus(document.activeElement);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, [focused]);

  function bound(x: number, y: number) {
    return { x: Math.max(12, Math.min(innerWidth - 68, x)), y: Math.max(12, Math.min(innerHeight - 80, y)) };
  }

  function start(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    suppressClick.current = false;
    drag.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: ReactPointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 7)) return;
    active.moved = true;
    setOpen(false);
    setPosition(bound(event.clientX - active.dx, event.clientY - active.dy));
  }

  function toggleShortcuts() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const left = rect.left + rect.width / 2 <= window.innerWidth / 2;
    const below = rect.top + rect.height / 2 <= window.innerHeight / 2;
    const horizontalRoom = left ? window.innerWidth - rect.right : rect.left;
    const verticalRoom = below ? window.innerHeight - rect.bottom : rect.top;
    const gridWidth = 184;
    const gridHeight = 120;
    const grid = Math.min(horizontalRoom, verticalRoom) < 164
      ? {
          x: Math.max(8, Math.min(window.innerWidth - gridWidth - 8, rect.left + rect.width / 2 - gridWidth / 2)),
          y: Math.max(8, Math.min(window.innerHeight - gridHeight - 8, below ? rect.bottom + 12 : rect.top - gridHeight - 12)),
        }
      : undefined;
    setMenuLayout({ left, below, grid });
    setOpen(true);
  }

  if (typeof document === "undefined" || (focused && typing)) return null;
  return createPortal(<div ref={launcher} className="floating-nav" style={position ? { position: "fixed", left: position.x, top: position.y, right: "auto", bottom: "auto", width: 56, height: 56 } : { position: "fixed", left: "auto", top: "auto", right: 16, bottom: focused ? "calc(90px + env(safe-area-inset-bottom))" : "calc(18px + env(safe-area-inset-bottom))", width: 56, height: 56 }}
    data-below={menuLayout.below} data-left={menuLayout.left}
    onKeyDown={event => { if (event.key === "Escape" && open) { setOpen(false); trigger.current?.focus(); } }}>
    <button ref={trigger} className="floating-nav-trigger" type="button" aria-label={open ? "Close navigation shortcuts" : "Open navigation shortcuts"}
      aria-expanded={open} aria-controls="floating-nav-actions" onPointerDown={start} onPointerMove={move}
      onPointerUp={event => {
        suppressClick.current = Boolean(drag.current?.moved);
        if (drag.current?.moved) {
          try {
            if(rememberPosition())localStorage.setItem(floatingPositionKey, JSON.stringify(bound(event.clientX - drag.current.dx, event.clientY - drag.current.dy)));
          } catch {
            // Keep the position for the current page when storage is unavailable.
          }
        }
        drag.current = null;
      }}
      onPointerCancel={() => { drag.current = null; }}
      onClick={event => { if (event.detail && (suppressClick.current || drag.current?.moved)) return; toggleShortcuts(); }}>
      <span aria-hidden="true">{open ? "×" : "C"}</span>
    </button>
    <div id="floating-nav-actions" data-compact={Boolean(menuLayout.grid)} style={{
      "--arc-size": 1,
      "--grid-x": menuLayout.grid ? `${menuLayout.grid.x}px` : undefined,
      "--grid-y": menuLayout.grid ? `${menuLayout.grid.y}px` : undefined,
    } as React.CSSProperties} hidden={!open} onClick={event => {
      if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
    }}>{children}</div>
  </div>, document.body);
}
