"use client";

import { favoritesStore } from "@/lib/favorites";
import { Star } from "./icons";
import { useStarred } from "./hooks";

export function StarButton({ slug, name, className = "" }: { slug: string; name: string; className?: string }) {
  const on = useStarred().has(slug);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Star ${name}`}
      onClick={() => favoritesStore.toggle(slug)}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <Star on={on} />
    </button>
  );
}
