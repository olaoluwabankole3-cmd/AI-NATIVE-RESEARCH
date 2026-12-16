"use client";

import { useSyncExternalStore } from "react";
import "./training-classroom.css";

const sections = [
  ["training-curriculum", "Lessons", "Lessons", "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"],
  ["training-assessments", "Assignments", "Tasks", "M6 3h12v18H6z M9 8h6 M9 13l2 2 4-4"],
  ["training-ai-tutor", "AI tutor", "Tutor", "M4 17V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10H9l-5 4z M9 10h6 M12 7v6"],
  ["training-learning-analytics", "Progress", "Progress", "M4 4v16h16 M8 16v-4 M13 16V8 M18 16V5"],
  ["community-conversations", "Discussions", "Discuss", "M3 4h14v10H8l-5 4z M20 8h1v13l-5-4h-5"],
] as const;
export type ClassSection = typeof sections[number][0];

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  window.addEventListener("popstate", update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener("popstate", update);
  };
}

export function useClassSection() {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => "");
  return sections.find(([id]) => "#" + id === hash)?.[0] ?? "training-curriculum";
}

export function openClassSection(id: ClassSection) {
  if (location.hash !== "#" + id) {
    history.pushState(null, "", "#" + id);
    window.dispatchEvent(new Event("hashchange"));
  }
}

export function ClassNavigation({ active }: { active: ClassSection }) {
  return <nav className="class-links" aria-label="Classroom">
    {sections.map(([id, label, short, path]) =>
      <button key={id} type="button" aria-label={label}
        aria-current={active === id ? "location" : undefined}
        onClick={() => openClassSection(id)}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={path}/></svg>
        <span>{label}</span><small>{short}</small>
      </button>
    )}
  </nav>;
}
