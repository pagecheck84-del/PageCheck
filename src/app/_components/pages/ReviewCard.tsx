import type { ReviewOutcome } from "@prisma/client";
import { VoteControls } from "@/app/_components/pages/VoteControls";
import type { PublicReview } from "@/lib/pages/profile-queries";
import { formatCount } from "@/lib/pages/presentation";

const outcomeLabels: Record<ReviewOutcome, string> = {
  as_expected: "مطابق انتظار",
  different_from_photos: "متفاوت با عکس‌ها",
  late: "با تأخیر",
  not_delivered: "ارسال نشد",
  scam: "کلاهبرداری",
};

export function ReviewCard({
  review,
  viewerId,
  canVote,
  canReact,
  canReport,
}: {
  review: PublicReview;
  viewerId: number | null;
  canVote: boolean;
  canReact: boolean;
  canReport: boolean;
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
            <VoteControls
              kind="reply"
              targetId={review.reply.id}
              label="واکنش‌ها به پاسخ فروشنده"
              likes={review.reply.likesCount}
              dislikes={review.reply.dislikesCount}
              currentVote={review.reply.currentVote}
              canInteract={canReact}
              loginLinks={viewerId === null}
            />
          </div>
        </section>
      )}

      <div className="mt-5 border-t border-line pt-4">
        <VoteControls
          kind="review"
          targetId={review.id}
          label="رأی‌های بررسی"
          likes={review.likesCount}
          dislikes={review.dislikesCount}
          currentVote={review.currentVote}
          canInteract={canVote && viewerId !== review.reviewerId}
          loginLinks={viewerId === null}
        />
        {canReport && viewerId !== review.reviewerId && (
          <details className="mt-4 rounded-xl border border-line bg-white p-3">
            <summary className="cursor-pointer text-xs font-bold text-muted">
              گزارش این بررسی
            </summary>
            <form
              method="post"
              action={`/api/reviews/${review.id}/reports`}
              className="mt-3 space-y-3"
            >
              <label className="block text-xs font-semibold text-ink">
                دلیل گزارش
                <select
                  name="reason_code"
                  required
                  defaultValue=""
                  className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm"
                >
                  <option value="" disabled>
                    انتخاب کنید
                  </option>
                  <option value="fake_or_coordinated">
                    گزارش جعلی یا هماهنگ
                  </option>
                  <option value="duplicate_or_spam">
                    گزارش تکراری یا هرزنامه
                  </option>
                  <option value="abusive_or_private">
                    محتوای توهین‌آمیز یا اطلاعات خصوصی
                  </option>
                  <option value="other">دلیل دیگر</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-ink">
                توضیح (اختیاری)
                <textarea
                  name="details"
                  maxLength={200}
                  className="mt-1.5 min-h-20 w-full rounded-lg border border-line bg-canvas p-3 text-sm"
                />
              </label>
              <button
                type="submit"
                className="rounded-lg border border-line px-4 py-2 text-xs font-bold text-ink transition hover:border-primary/40 hover:text-primary"
              >
                ارسال گزارش
              </button>
            </form>
          </details>
        )}
      </div>
    </article>
  );
}
