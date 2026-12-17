import Link from "next/link";
import { ReviewRevisionStatus, ReviewStatus } from "@prisma/client";
import { Feedback } from "@/app/_components/Feedback";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { platformLabel } from "@/lib/pages/presentation";
import { isSupportedPlatform } from "@/lib/platforms";
import {
  proofStateLabel,
  reportReasonLabel,
  reviewStatusLabel,
} from "@/lib/ui/labels";
import {
  RISK_REASON_LABELS,
} from "@/lib/risk/signals";
import { notFound, redirect } from "next/navigation";

type ClusterRow = { review_id: number; reporter_count: number };
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function reasonLabels(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((code): code is string => typeof code === "string")
    .map((code) => {
      const entry = Object.entries(RISK_REASON_LABELS).find(
        ([key]) => key === code,
      );
      return entry?.[1] ?? code;
    });
}

function dateLabel(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(value)
    : "—";
}

export default async function ReviewRiskQueuePage({ searchParams }: Props) {
  const [session, params] = await Promise.all([
    getCurrentSession(),
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== "admin" || session.isRestricted) {
    notFound();
  }

  const [reviews, revisions, reports, clusters] = await Promise.all([
    prisma.review.findMany({
      where: {
        OR: [
          { status: ReviewStatus.pending },
          { heldFromScore: true },
          { suspiciousVotesFlaggedAt: { not: null } },
        ],
      },
      include: {
        user: { select: { name: true } },
        page: { select: { platform: true, handle: true } },
        proofAssets: {
          select: { id: true, storageKey: true, mimeType: true, verificationState: true },
        },
      },
      orderBy: [
        { suspiciousVotesFlaggedAt: { sort: "desc", nulls: "last" } },
        { riskScore: "desc" },
        { createdAt: "asc" },
      ],
      take: 100,
    }),
    prisma.reviewRevision.findMany({
      where: { status: ReviewRevisionStatus.pending },
      include: {
        review: {
          include: {
            user: { select: { name: true } },
            page: { select: { platform: true, handle: true } },
            proofAssets: {
              select: {
                id: true,
                storageKey: true,
                mimeType: true,
                verificationState: true,
              },
            },
          },
        },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    prisma.report.findMany({
      where: { status: "open" },
      include: {
        user: { select: { name: true, createdAt: true } },
        review: {
          include: {
            user: { select: { name: true } },
            page: { select: { platform: true, handle: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.$queryRaw<ClusterRow[]>`
      SELECT reports."review_id", COUNT(DISTINCT reports."user_id")::integer AS reporter_count
      FROM "reports"
      JOIN "users" ON "users"."id" = reports."user_id"
      WHERE reports."created_at" >= NOW() - INTERVAL '24 hours'
        AND "users"."created_at" IS NOT NULL
        AND "users"."created_at" <= reports."created_at" - INTERVAL '24 hours'
      GROUP BY reports."review_id"
    `,
  ]);
  const clusterCount = new Map(
    clusters.map((row) => [row.review_id, row.reporter_count]),
  );

  return (
    <main className="min-h-screen bg-canvas">
      <SiteHeader />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-7 sm:py-12">
        <Link href="/admin/users" className="text-sm font-bold text-primary">
          بازگشت به مدیریت
        </Link>
        <h1 className="mt-4 text-3xl font-black text-ink">
          صف موقت بررسی ریسک
        </h1>
        <div className="mt-4">
          <Feedback params={params} />
        </div>
        <p className="mt-2 text-sm leading-7 text-muted">
          این ابزار موقت تا آماده‌شدن ابزارهای کامل مدیریت است. نشانه‌ها برای
          بررسی انسانی هستند و به‌تنهایی محتوا را حذف نمی‌کنند.
        </p>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-extrabold text-ink">
            بررسی‌های نگه‌داشته‌شده یا مشکوک ({reviews.length})
          </h2>
          {reviews.length === 0 && (
            <p className="rounded-2xl border border-line bg-white p-5 text-sm text-muted">
              موردی در صف نیست.
            </p>
          )}
          {reviews.map((review) => (
            <article
              key={review.id}
              className="rounded-2xl border border-line bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-ink">
                    بررسی #{review.id} از{" "}
                    <span dir="ltr">@{review.page.handle}</span>
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    {review.user.name} ·{" "}
                    {isSupportedPlatform(review.page.platform)
                      ? platformLabel(review.page.platform)
                      : "بستر پشتیبانی‌نشده"}{" "}
                    · امتیاز ریسک {review.riskScore} · وضعیت{" "}
                    {reviewStatusLabel(review.status)}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    ثبت: {dateLabel(review.createdAt)} · آخرین ارزیابی:{" "}
                    {dateLabel(review.riskAssessedAt)}
                  </p>
                </div>
                <Link
                  href={`/pages/${review.page.platform}/${encodeURIComponent(review.page.handle)}`}
                  className="text-sm font-bold text-primary"
                  dir="ltr"
                >
                  مشاهده صفحه
                </Link>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-ink">
                {review.body}
              </p>
              {review.proofPath && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                  {review.proofAssets
                    .filter((asset) => asset.storageKey === review.proofPath)
                    .map((asset) => (
                      <span key={asset.id} className="flex flex-wrap items-center gap-3">
                        <Link
                          href={`/api/proofs/${asset.id}`}
                          className="font-bold text-primary underline"
                        >
                          مشاهده‌ی مدرک خصوصی
                        </Link>
                        <span className="text-muted">
                          <span dir="ltr">{asset.mimeType}</span> ·{" "}
                          {proofStateLabel(asset.verificationState)}
                        </span>
                        {review.proofVerifiedAt === null && (
                          <form
                            method="post"
                            action={`/api/admin/reviews/${review.id}/verify-proof`}
                            className="flex flex-wrap items-end gap-2"
                          >
                            <label className="text-xs font-bold">
                              دلیل تأیید
                              <input
                                name="reason"
                                required
                                maxLength={1000}
                                className="mt-1 min-h-9 rounded-lg border border-line px-2"
                              />
                            </label>
                            <button className="min-h-9 rounded-lg border border-line bg-white px-3 text-xs font-bold">
                              تأیید مدرک و ارزیابی دوباره
                            </button>
                          </form>
                        )}
                      </span>
                    ))}
                </div>
              )}
              <ul className="mt-3 flex flex-wrap gap-2 text-xs">
                {reasonLabels(review.riskReasonCodes).map((label) => (
                  <li
                    key={label}
                    className="rounded-full bg-[#fff5dd] px-3 py-1.5 font-bold text-[#805c1f]"
                  >
                    {label}
                  </li>
                ))}
                {review.suspiciousVotesFlaggedAt && (
                  <li className="rounded-full bg-[#fff0ee] px-3 py-1.5 font-bold text-danger">
                    رأی‌های مشکوک · {dateLabel(review.suspiciousVotesFlaggedAt)}
                  </li>
                )}
              </ul>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <form
                  method="post"
                  action={`/api/admin/reviews/${review.id}/moderate`}
                  className="rounded-xl bg-primary-soft p-3"
                >
                  <input type="hidden" name="action" value="approve_for_score" />
                  <label className="block text-xs font-bold text-primary-strong">
                    دلیل تأیید برای امتیاز
                    <textarea
                      name="reason"
                      required
                      maxLength={1000}
                      className="mt-2 min-h-20 w-full rounded-lg border border-line bg-white p-2 text-sm text-ink"
                    />
                  </label>
                  <button className="mt-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white">
                    تأیید برای محاسبه امتیاز
                  </button>
                </form>
                <form
                  method="post"
                  action={`/api/admin/reviews/${review.id}/moderate`}
                  className="rounded-xl bg-[#fff5f3] p-3"
                >
                  <input type="hidden" name="action" value="hide" />
                  <label className="block text-xs font-bold text-danger">
                    دلیل پنهان‌کردن
                    <textarea
                      name="reason"
                      required
                      maxLength={1000}
                      className="mt-2 min-h-20 w-full rounded-lg border border-line bg-white p-2 text-sm text-ink"
                    />
                  </label>
                  <button className="mt-2 rounded-lg bg-danger px-4 py-2 text-sm font-bold text-white">
                    پنهان‌کردن بررسی
                  </button>
                </form>
              </div>
            </article>
          ))}
        </section>

        <section className="mt-10 space-y-4">
          <h2 className="text-xl font-extrabold text-ink">
            پیشنهادهای ویرایش ({revisions.length})
          </h2>
          {revisions.map((revision) => {
            const snapshot = revision.proposedSnapshot;
            const proposedProofPath =
              typeof snapshot === "object" &&
              snapshot !== null &&
              !Array.isArray(snapshot) &&
              typeof snapshot.proof_path === "string"
                ? snapshot.proof_path
                : null;
            const proposedProof = revision.review.proofAssets.find(
              (asset) => asset.storageKey === proposedProofPath,
            );
            return (
              <article
                key={revision.id}
                className="rounded-2xl border border-line bg-white p-5"
              >
              <h3 className="font-extrabold text-ink">
                ویرایش #{revision.id} برای بررسی #{revision.reviewId} ·{" "}
                {revision.user.name}
              </h3>
              <p className="mt-1 text-sm text-muted">
                <span dir="ltr">@{revision.review.page.handle}</span> · امتیاز ریسک پیشنهادی{" "}
                {revision.riskScore ?? "ارزیابی‌نشده"} · {dateLabel(revision.createdAt)}
              </p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-ink">
                {typeof snapshot === "object" &&
                snapshot !== null &&
                !Array.isArray(snapshot) &&
                typeof snapshot.body === "string"
                  ? snapshot.body
                  : "محتوای پیشنهادی نامعتبر است."}
              </p>
              {proposedProof && (
                <p className="mt-2 text-sm">
                  <Link
                    href={`/api/proofs/${proposedProof.id}`}
                    className="font-bold text-primary underline"
                  >
                    مشاهده‌ی مدرک پیشنهادی
                  </Link>
                  <span className="mr-2 text-muted">
                    <span dir="ltr">{proposedProof.mimeType}</span> ·{" "}
                    {proofStateLabel(proposedProof.verificationState)}
                  </span>
                </p>
              )}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <form
                  method="post"
                  action={`/api/admin/revisions/${revision.id}`}
                  className="rounded-xl bg-primary-soft p-3"
                >
                  <input type="hidden" name="action" value="approve" />
                  <label className="block text-xs font-bold text-primary-strong">
                    یادداشت (اختیاری)
                    <textarea
                      name="admin_note"
                      maxLength={1000}
                      className="mt-2 min-h-16 w-full rounded-lg border border-line bg-white p-2 text-sm text-ink"
                    />
                  </label>
                  <button className="mt-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white">
                    تأیید ویرایش
                  </button>
                </form>
                <form
                  method="post"
                  action={`/api/admin/revisions/${revision.id}`}
                  className="rounded-xl bg-[#fff5f3] p-3"
                >
                  <input type="hidden" name="action" value="reject" />
                  <label className="block text-xs font-bold text-danger">
                    دلیل رد
                    <textarea
                      name="reason"
                      required
                      maxLength={1000}
                      className="mt-2 min-h-16 w-full rounded-lg border border-line bg-white p-2 text-sm text-ink"
                    />
                  </label>
                  <button className="mt-2 rounded-lg bg-danger px-4 py-2 text-sm font-bold text-white">
                    رد ویرایش
                  </button>
                </form>
              </div>
            </article>
            );
          })}
        </section>

        <section className="mt-10 space-y-4">
          <h2 className="text-xl font-extrabold text-ink">
            گزارش‌های باز ({reports.length})
          </h2>
          {reports.map((report) => {
            const reporters = clusterCount.get(report.reviewId) ?? 0;
            const age =
              report.user.createdAt !== null &&
              report.user.createdAt.getTime() <=
                (report.createdAt?.getTime() ?? 0) - 24 * 60 * 60 * 1000;
            return (
              <article
                key={report.id}
                className="rounded-2xl border border-line bg-white p-5"
              >
                <h3 className="font-extrabold text-ink">
                  گزارش #{report.id} برای بررسی #{report.reviewId} ·{" "}
                  {report.user.name}
                </h3>
                <p className="mt-1 text-sm text-muted">
                  <span dir="ltr">@{report.review.page.handle}</span> ·{" "}
                  {reportReasonLabel(report.reasonCode)} ·{" "}
                  {dateLabel(report.createdAt)}
                </p>
                <p className="mt-3 text-sm leading-7 text-ink">{report.reason}</p>
                {reporters >= 3 && (
                  <p className="mt-2 rounded-lg bg-[#fff5dd] px-3 py-2 text-sm font-bold text-[#805c1f]">
                    نشانه‌ی خوشه: {reporters} گزارشگر واجد شرایط در ۲۴ ساعت
                  </p>
                )}
                {!age && (
                  <p className="mt-2 text-xs text-muted">
                    این گزارشگر در شمارش خوشه حساب نمی‌شود؛ حساب هنگام گزارش کمتر از ۲۴ ساعت داشته است.
                  </p>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <form
                    method="post"
                    action={`/api/admin/reports/${report.id}`}
                    className="rounded-xl bg-primary-soft p-3"
                  >
                    <input type="hidden" name="action" value="resolve" />
                    <label className="block text-xs font-bold text-primary-strong">
                      یادداشت رسیدگی
                      <textarea
                        name="admin_note"
                        maxLength={1000}
                        className="mt-2 min-h-16 w-full rounded-lg border border-line bg-white p-2 text-sm text-ink"
                      />
                    </label>
                    <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-ink">
                      <input type="checkbox" name="hide_review" value="1" />
                      بررسی را نیز پنهان کن
                    </label>
                    <label className="mt-2 block text-xs font-bold text-danger">
                      دلیل پنهان‌کردن (در صورت انتخاب)
                      <input
                        name="hide_reason"
                        maxLength={1000}
                        className="mt-2 w-full rounded-lg border border-line bg-white p-2 text-sm text-ink"
                      />
                    </label>
                    <button className="mt-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white">
                      رسیدگی به گزارش
                    </button>
                  </form>
                  <form
                    method="post"
                    action={`/api/admin/reports/${report.id}`}
                    className="rounded-xl bg-[#f5f6f7] p-3"
                  >
                    <input type="hidden" name="action" value="dismiss" />
                    <label className="block text-xs font-bold text-muted">
                      دلیل رد
                      <textarea
                        name="admin_note"
                        maxLength={1000}
                        className="mt-2 min-h-16 w-full rounded-lg border border-line bg-white p-2 text-sm text-ink"
                      />
                    </label>
                    <button className="mt-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-bold text-ink">
                      رد گزارش
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}
