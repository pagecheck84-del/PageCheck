import Link from "next/link";
import type { ReviewOutcome } from "@prisma/client";
import type { PublicReview } from "@/lib/pages/profile-queries";
import { formatCount } from "@/lib/pages/presentation";

const outcomeLabels: Record<ReviewOutcome, string> = {
  as_expected: "مطابق انتظار",
  different_from_photos: "متفاوت با عکس‌ها",
  late: "با تأخیر",
  not_delivered: "ارسال نشد",
  scam: "کلاهبرداری",
};

function VoteSummary({
  label,
  likes,
  dislikes,
  currentVote,
  loginLinks,
}: {
  label: string;
  likes: number;
  dislikes: number;
  currentVote: number;
  loginLinks: boolean;
}) {
  const votes = [
    { value: 1, title: "پسندیدم", count: likes },
    { value: -1, title: "نپسندیدم", count: dislikes },
  ];

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label={label}
    >
      {votes.map((vote) => {
        const selected = currentVote === vote.value;
        const className = `rounded-full border px-3 py-1.5 text-xs font-semibold ${
          selected
            ? "border-primary/30 bg-primary-soft text-primary-strong"
            : "border-line bg-white text-muted"
        }`;
        const text = `${vote.title} · ${formatCount(vote.count)}`;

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
            aria-label={
              selected ? `رأی فعلی شما: ${vote.title}` : undefined
            }
            data-current-vote={selected || undefined}
          >
            {text}
          </span>
        );
      })}
    </div>
  );
}

export function ReviewCard({
  review,
  authenticated,
}: {
  review: PublicReview;
  authenticated: boolean;
}) {
  const hasProblemOutcome = review.outcome !== "as_expected";
  const editedDate = review.editedAt
    ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(
        review.editedAt,
      )
    : null;

  return (
    <article className="rounded-[24px] border border-line bg-white p-5 shadow-[0_12px_36px_-30px_rgba(23,46,42,0.38)] sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-extrabold text-ink">{review.reviewerName}</p>
          <p className="mt-1 text-sm text-muted">
            امتیاز {formatCount(review.rating)} از ۵
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${
              hasProblemOutcome
                ? "bg-[#fff0ee] text-danger"
                : "bg-primary-soft text-primary-strong"
            }`}
          >
            {outcomeLabels[review.outcome]}
          </span>
          {review.proofVerified && (
            <span className="rounded-full bg-[#eef4ff] px-3 py-1.5 text-xs font-bold text-[#3d5d9b]">
              دارای مدرک تأییدشده
            </span>
          )}
        </div>
      </div>

      <p className="mt-4 whitespace-pre-wrap text-start text-sm leading-8 text-ink">
        {review.body}
      </p>

      {editedDate && (
        <p className="mt-3 text-xs text-muted">
          ویرایش‌شده · {editedDate}
        </p>
      )}

      {review.reply && (
        <section className="mt-5 rounded-2xl border-s-2 border-primary bg-[#f7faf7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-extrabold text-primary-strong">
              پاسخ فروشنده
            </p>
            <span className="text-xs font-semibold text-muted">
              {review.reply.authorName}
            </span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink">
            {review.reply.body}
          </p>
          <div className="mt-3">
            <VoteSummary
              label="واکنش‌ها به پاسخ فروشنده"
              likes={review.reply.likesCount}
              dislikes={review.reply.dislikesCount}
              currentVote={review.reply.currentVote}
              loginLinks={false}
            />
          </div>
        </section>
      )}

      <div className="mt-5 border-t border-line pt-4">
        <VoteSummary
          label="رأی‌های بررسی"
          likes={review.likesCount}
          dislikes={review.dislikesCount}
          currentVote={review.currentVote}
          loginLinks={!authenticated}
        />
      </div>
    </article>
  );
}
