"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useLocationRefresh } from "@/lib/location";
import { noteScreen, lastSearch } from "@/lib/trail";
import { Icon } from "./icons";
import { BookedQuestion } from "./booked-question";

const TABS = [
  { href: "/", label: "Tee times", icon: "list" },
  { href: "/courses/", label: "Courses", icon: "flag" },
  { href: "/rounds/", label: "My rounds", icon: "ticket" },
] as const;

/** The app's three places, under the thumb. Also what mounts app-wide jobs. */
export function Tabs() {
  const pathname = usePathname();
  const router = useRouter();
  useLocationRefresh();
  useEffect(() => noteScreen(pathname), [pathname]);

  return (
    <>
      <BookedQuestion />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-sheet"
        style={{ paddingBottom: "var(--safe-bottom)" }}
      >
        <ul className="mx-auto flex max-w-xl">
          {TABS.map((tab) => {
            const here = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href.slice(0, -1));
            return (
              <li key={tab.href} className="flex-1">
                <Link
                  href={tab.href}
                  aria-current={here ? "page" : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    if (here) {
                      // Already here: back to the top, filters untouched.
                      e.preventDefault();
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    } else if (tab.href === "/" && lastSearch()) {
                      // The search as it was left, day included.
                      e.preventDefault();
                      router.push(`/${lastSearch()}`);
                    }
                  }}
                  className={`flex h-14 border-t-[0.2rem] flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                    here ? "border-accent text-ink" : "border-transparent text-ink-2"
                  }`}
                >
                  <Icon name={tab.icon} />
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
