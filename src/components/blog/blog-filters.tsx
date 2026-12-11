"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PostCard } from "@/components/blog/post-card";
import type { BlogPostMeta } from "@/lib/blog";

const FILTERS = [
  { label: "All", value: "all" },
  { label: "For Sellers", value: "Sellers" },
  { label: "For Buyers", value: "Buyers" },
] as const;

export function BlogFilters({ posts }: { posts: BlogPostMeta[] }) {
  const [active, setActive] = useState<string>("all");

  const filtered =
    active === "all"
      ? posts
      : posts.filter((p) => p.audience === active || p.audience === "Both");

  return (
    <>
      <div
        className="flex flex-wrap items-center gap-2 mb-8"
        role="group"
        aria-label="Filter articles by audience"
      >
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            type="button"
            variant={active === f.value ? "default" : "outline"}
            size="sm"
            aria-pressed={active === f.value}
            onClick={() => setActive(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 stagger-grid">
          {filtered.map((post) => (
            <PostCard key={post.slug} post={post} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="text-sm text-muted-foreground">
            No articles found for this audience yet.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => setActive("all")}
          >
            View all articles
          </Button>
        </div>
      )}
    </>
  );
}

