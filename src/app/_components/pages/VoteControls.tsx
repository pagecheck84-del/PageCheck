"use client";

import Link from "next/link";
import { useState } from "react";
import { formatCount } from "@/lib/pages/presentation";

type Props = {
  kind: "review" | "reply";
  targetId: number;
  likes: number;
  dislikes: number;
  currentVote: number;
  canInteract: boolean;
  loginLinks: boolean;
  label: string;
};

function isVoteResult(
  value: unknown,
): value is { likes: number; dislikes: number; currentVote: number } {
  return (
    typeof value === "object" &&
    value !== null &&
    "likes" in value &&
    typeof value.likes === "number" &&
    "dislikes" in value &&
    typeof value.dislikes === "number" &&
    "currentVote" in value &&
    typeof value.currentVote === "number"
  );
}

export function VoteControls({
  kind,
  targetId,
  likes: initialLikes,
  dislikes: initialDislikes,
  currentVote: initialVote,
  canInteract,
  loginLinks,
  label,
}: Props) {
  const [likes, setLikes] = useState(initialLikes);
  const [dislikes, setDislikes] = useState(initialDislikes);
  const [currentVote, setCurrentVote] = useState(initialVote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(value: 1 | -1) {
    setBusy(true);
    setError(null);
    const endpoint =
      kind === "review"
        ? `/api/reviews/${targetId}/vote`
        : `/api/review-replies/${targetId}/reaction`;
    const removing = kind === "review" && currentVote === value;

    try {
      const response = await fetch(endpoint, {
        method: removing ? "DELETE" : "POST",
        headers: {
          Accept: "application/json",
          ...(removing
            ? {}
            : { "Content-Type": "application/x-www-form-urlencoded" }),
        },
        body: removing
          ? undefined
          : new URLSearchParams({ value: String(value) }),
        credentials: "same-origin",
      });
      const result: unknown = await response.json();
      if (!response.ok || !isVoteResult(result)) {
        setError("ثبت رأی انجام نشد؛ دوباره تلاش کنید.");
        return;
      }

      setLikes(result.likes);
      setDislikes(result.dislikes);
      setCurrentVote(result.currentVote);
    } catch {
      setError("ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  const votes = [
    { value: 1 as const, title: "پسندیدم", count: likes },
    { value: -1 as const, title: "نپسندیدم", count: dislikes },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={label}>
      {votes.map((vote) => {
        const selected = currentVote === vote.value;
        const className = `rounded-full border px-3 py-1.5 text-xs font-semibold ${
          selected
            ? "border-primary/30 bg-primary-soft text-primary-strong"
            : "border-line bg-white text-muted"
        }`;
        const text = `${vote.title} · ${formatCount(vote.count)}`;

        if (canInteract) {
          return (
            <button
              key={vote.value}
              type="button"
              disabled={busy}
              aria-pressed={selected}
              onClick={() => void submit(vote.value)}
              className={`${className} transition hover:border-primary/40 hover:text-primary disabled:cursor-wait disabled:opacity-60`}
            >
              {text}
            </button>
          );
        }
        return loginLinks ? (
          <Link
            key={vote.value}
            href="/login"
            className={`${className} transition hover:border-primary/40 hover:text-primary`}
          >
            {text}
          </Link>
        ) : (
          <span
            key={vote.value}
            className={className}
            aria-label={selected ? `رأی فعلی شما: ${vote.title}` : undefined}
          >
            {text}
          </span>
        );
      })}
      {error && (
        <span role="alert" className="w-full text-xs font-semibold text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
