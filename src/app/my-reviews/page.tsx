import Link from "next/link";
import { Platform, Prisma, ReviewOutcome, ReviewRevisionStatus, ReviewStatus, UserRole } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatCount } from "@/lib/pages/presentation";
import { isSupportedPlatform } from "@/lib/platforms";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const outcomeLabels: Record<ReviewOutcome, string> = {
  as_expected: "مطابق انتظار",
  different_from_photos: "متفاوت با عکس‌ها",
  late: "با تأخیر",
  not_delivered: "ارسال نشد",
  scam: "کلاهبرداری",
};

const statusLabels: Record<ReviewStatus, string> = {
  pending: "در انتظار بررسی",
  published: "منتشرشده",
  hidden: "پنهان‌شده",
};

function jsonObject(value: Prisma.JsonValue): Prisma.JsonObject | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function snapshotValue(
  snapshot: Prisma.JsonObject | null,
  key: string,
): Prisma.JsonValue | undefined {
  return snapshot?.[key];
}

function isReviewOutcome(value: string): value is ReviewOutcome {
  return Object.values(ReviewOutcome).some((outcome) => outcome === value);
}

function formatAmount(amount: number): string {
  return new Intl.NumberFormat("fa-IR").format(amount);
}

export default async function MyReviewsPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([
    getCurrentSession(),
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (session.isRestricted || session.user.role !== UserRole.buyer) {
    notFound();
  }

  const reviews = await prisma.review.findMany({
    where: {
      userId: session.userId,
      page: { platform: { in: [Platform.instagram, Platform.telegram] } },
    },
    include: {
      page: { select: { platform: true, handle: true } },
      revisions: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
      },
      proofAssets: {
        select: { id: true, storageKey: true },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const status =
    typeof params.status === "string" ? params.status : undefined;

  return (
    <main className="min-h-screen bg-canvas">
      <SiteHeader />
      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-7 sm:py-12">
        <p className="text-xs font-extrabold text-primary">حساب خریدار</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
          تجربه‌های من
        </h1>
        {status === "review-quarantined" && (
          <p
            role="status"
            className="mt-5 rounded-2xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm leading-7 text-primary-strong"
          >
            بررسی شما برای بازبینی در انتظار است و هنوز منتشر نشده است.
          </p>
        )}
        {status === "review-published" && (
          <p
            role="status"
            className="mt-5 rounded-2xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm leading-7 text-primary-strong"
          >
            بررسی شما پس از ارزیابی منتشر شد.
          </p>
        )}
        {status === "review-held-from-score" && (
          <p
            role="status"
            className="mt-5 rounded-2xl border border-[#f1dfbf] bg-[#fff9ed] px-4 py-3 text-sm leading-7 text-[#8a5a21]"
          >
            بررسی شما منتشر شد، اما فعلاً در امتیاز صفحه محاسبه نمی‌شود.
          </p>
        )}
        {status === "review-edit-pending" && (
          <p
            role="status"
            className="mt-5 rounded-2xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm leading-7 text-primary-strong"
          >
            پیشنهاد ویرایش برای تأیید مدیر ارسال شد.
          </p>
        )}

        {reviews.length === 0 ? (
          <div className="mt-7 rounded-[28px] border border-line bg-white p-7 text-center">
            <p className="font-bold text-ink">هنوز تجربه‌ای ثبت نکرده‌اید.</p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white"
            >
              جست‌وجوی فروشگاه
            </Link>
          </div>
        ) : (
          <div className="mt-7 space-y-5">
            {reviews.map((review) => {
              const latestRevision = review.revisions[0];
              const proposed = latestRevision
                ? jsonObject(latestRevision.proposedSnapshot)
                : null;
              const proposedBody = snapshotValue(proposed, "body");
              const proposedRating = snapshotValue(proposed, "rating");
              const proposedOutcome = snapshotValue(proposed, "outcome");
              const proposedAmount = snapshotValue(proposed, "amount");
              const proposedDate = snapshotValue(proposed, "purchased_at");
              const proposedProof = snapshotValue(proposed, "proof_path");
              const hasPendingRevision =
                latestRevision?.status === ReviewRevisionStatus.pending;
              const currentProof = review.proofAssets.find(
                (asset) => asset.storageKey === review.proofPath,
              );
              const proposedProofAsset = review.proofAssets.find(
                (asset) =>
                  typeof proposedProof === "string" &&
                  asset.storageKey === proposedProof,
              );
              const editable =
                review.status !== ReviewStatus.hidden && !hasPendingRevision;
              const pageHref = isSupportedPlatform(review.page.platform)
                ? `/pages/${review.page.platform}/${encodeURIComponent(review.page.handle)}`
                : "/";

              return (
                <article
                  key={review.id}
                  className="rounded-[26px] border border-line bg-white p-5 shadow-[0_16px_44px_-38px_rgba(23,46,42,0.5)] sm:p-7"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <Link
                      href={pageHref}
                      className="break-all text-lg font-extrabold text-ink hover:text-primary"
                      dir="ltr"
                    >
                      @{review.page.handle}
                    </Link>
                    <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary-strong">
                      {statusLabels[review.status]}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
                    <span>امتیاز {formatCount(review.rating)} از ۵</span>
                    <span>{outcomeLabels[review.outcome]}</span>
                    {review.amount !== null && (
                      <span>
                        مبلغ: {formatAmount(Number(review.amount))} تومان
                      </span>
                    )}
                    {review.proofPath !== null && (
                      <span>
                        مدرک پیوست شده
                        {currentProof && (
                          <>
                            {" · "}
                            <Link
                              href={`/api/proofs/${currentProof.id}`}
                              className="font-bold text-primary underline"
                            >
                              مشاهده‌ی مدرک
                            </Link>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-8 text-ink">
                    {review.body}
                  </p>

                  {hasPendingRevision && (
                    <section className="mt-5 rounded-2xl border border-primary/20 bg-primary-soft/50 p-4">
                      <p className="font-bold text-primary-strong">
                        پیشنهاد ویرایش در انتظار تأیید
                      </p>
                      <p className="mt-2 text-sm text-muted">
                        {typeof proposedRating === "number" &&
                          `امتیاز ${formatCount(proposedRating)} از ۵`}
                        {typeof proposedOutcome === "string" &&
                          ` · ${isReviewOutcome(proposedOutcome) ? outcomeLabels[proposedOutcome] : "نتیجه‌ی جدید"}`}
                      </p>
                      {typeof proposedBody === "string" && (
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink">
                          {proposedBody}
                        </p>
                      )}
                      {typeof proposedAmount === "number" && (
                        <p className="mt-2 text-sm text-muted">
                          مبلغ: {formatAmount(proposedAmount)} تومان
                        </p>
                      )}
                      {typeof proposedDate === "string" && (
                        <p className="mt-2 text-sm text-muted">
                          تاریخ خرید: {proposedDate}
                        </p>
                      )}
                      {proposedProof !== undefined && (
                        <p className="mt-2 text-sm text-muted">
                          {proposedProof === null
                            ? "مدرک در پیشنهاد حذف می‌شود."
                            : "پیشنهاد شامل مدرک خرید است."}
                          {proposedProofAsset && (
                            <>
                              {" "}
                              <Link
                                href={`/api/proofs/${proposedProofAsset.id}`}
                                className="font-bold text-primary underline"
                              >
                                مشاهده‌ی مدرک پیشنهادی
                              </Link>
                            </>
                          )}
                        </p>
                      )}
                    </section>
                  )}

                  {latestRevision?.status === ReviewRevisionStatus.rejected &&
                    latestRevision.adminNote && (
                      <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm leading-7 text-danger">
                        پیشنهاد ویرایش رد شد: {latestRevision.adminNote}
                      </p>
                    )}

                  <div className="mt-5 flex flex-wrap gap-3 border-t border-line pt-4">
                    {editable && (
                      <Link
                        href={`/my-reviews/${review.id}/edit`}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-4 text-sm font-bold text-ink transition hover:border-primary/35"
                      >
                        ویرایش بررسی
                      </Link>
                    )}
                    <Link
                      href={pageHref}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-white transition hover:bg-primary-strong"
                    >
                      مشاهده‌ی صفحه
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
