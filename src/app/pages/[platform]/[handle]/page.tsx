import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { ReviewCard } from "@/app/_components/pages/ReviewCard";
import { ReviewPagination } from "@/app/_components/pages/ReviewPagination";
import { ReviewSort } from "@/app/_components/pages/ReviewSort";
import { TrustMeter } from "@/app/_components/pages/TrustMeter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { prisma } from "@/lib/db";
import {
  findPublicPageByHandle,
  getPublicPageStats,
  getPublicReviews,
  PUBLIC_REVIEWS_PER_PAGE,
  canSubmitReports,
} from "@/lib/pages/profile-queries";
import {
  formatCount,
  formatRating,
  platformLabel,
} from "@/lib/pages/presentation";
import {
  parseReviewPage,
  publicPageReviewsUrl,
} from "@/lib/pages/profile-links";
import { canVoteOnPageReviews } from "@/lib/pages/review-eligibility";
import { getCurrentSession } from "@/lib/auth/session";

type RouteParams = {
  platform: string;
  handle: string;
};

type SearchParams = {
  sort?: string | string[];
  page?: string | string[];
  status?: string | string[];
  error?: string | string[];
};

type PageProps = {
  params: Promise<RouteParams>;
  searchParams: Promise<SearchParams>;
};

const flashMessages: Record<string, string> = {
  "review-submitted": "بررسی شما برای نمایش ثبت شد.",
  "review-voted": "رأی شما ثبت شد.",
  "review-vote-removed": "رأی شما برداشته شد.",
  "report-submitted": "گزارش شما برای بررسی مدیران ثبت شد.",
  "review-published": "بررسی شما پس از ارزیابی منتشر شد.",
  "review-held-from-score": "بررسی شما منتشر شد، اما فعلاً در امتیاز صفحه محاسبه نمی‌شود.",
  "review-quarantined": "بررسی شما برای بازبینی بیشتر نگه داشته شد.",
};

const errorMessages: Record<string, string> = {
  report_already_open: "گزارش باز شما برای این بررسی از قبل ثبت شده است.",
  report_rate_limit: "سقف روزانه‌ی گزارش‌ها پر شده است؛ بعداً دوباره تلاش کنید.",
  invalid_report_reason: "لطفاً یک دلیل معتبر برای گزارش انتخاب کنید.",
  report_details_too_long: "توضیح گزارش بیش از حد طولانی است.",
  cannot_report_own_review: "امکان گزارش بررسی خودتان وجود ندارد.",
  review_not_reportable: "این بررسی برای گزارش‌دادن در دسترس نیست.",
};

export async function generateMetadata({
  params,
}: Pick<PageProps, "params">): Promise<Metadata> {
  const { platform, handle } = await params;
  const page = await findPublicPageByHandle(platform, handle);

  if (!page) {
    return {
      title: "صفحه پیدا نشد | پیج‌چک",
      description: "صفحه‌ی درخواستی در پیج‌چک پیدا نشد.",
    };
  }

  const stats = await getPublicPageStats(page.id);
  const label = platformLabel(page.platform);

  return {
    title: `تجربه‌ی خرید از @${page.handle} در ${label} | پیج‌چک`,
    description: `${formatCount(stats.reviewCount)} تجربه‌ی خرید از صفحه‌ی @${page.handle} در ${label}؛ میانگین امتیاز ${formatRating(stats.averageRating)}.`,
  };
}

function pageNumberParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function searchParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export default async function PageProfile({ params, searchParams }: PageProps) {
  const [{ platform, handle }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const page = await findPublicPageByHandle(platform, handle);
  if (!page) {
    notFound();
  }

  const [stats, session] = await Promise.all([
    getPublicPageStats(page.id),
    getCurrentSession(),
  ]);
  const sort = query.sort === "helpful" ? "helpful" : "newest";
  const requestedPage = parseReviewPage(pageNumberParam(query.page));
  const totalPages = Math.max(
    1,
    Math.ceil(stats.reviewCount / PUBLIC_REVIEWS_PER_PAGE),
  );

  if (requestedPage > totalPages) {
    redirect(publicPageReviewsUrl(page, sort, totalPages));
  }

  const [reviews, viewer] = await Promise.all([
    getPublicReviews(page.id, sort, requestedPage, session?.userId ?? null),
    session
      ? prisma.user.findUnique({
          where: { id: session.userId },
          select: { id: true, role: true, createdAt: true },
        })
      : Promise.resolve(null),
  ]);
  const viewerCanVote = canVoteOnPageReviews(viewer, page.claimedBy);
  const viewerCanReport = canSubmitReports(viewer?.role ?? null);
  const status = searchParam(query.status);
  const flashMessage = status ? flashMessages[status] : null;
  const error = searchParam(query.error);
  const errorMessage = error ? errorMessages[error] : null;

  return (
    <main className="min-h-screen bg-canvas">
      <SiteHeader />
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-7 sm:py-12">
        <Link
          href="/"
          className="inline-flex rounded-lg text-sm font-bold text-primary transition hover:text-primary-strong"
        >
          بازگشت به جست‌وجو
        </Link>

        <section className="mt-5 rounded-[28px] border border-line bg-white p-5 shadow-[0_20px_60px_-42px_rgba(23,46,42,0.42)] sm:p-8">
          {flashMessage && (
            <p
              role="status"
              className="mb-5 rounded-2xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm font-semibold text-primary-strong"
            >
              {flashMessage}
            </p>
          )}
          {errorMessage && (
            <p
              role="alert"
              className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-danger"
            >
              {errorMessage}
            </p>
          )}
          {stats.heldReviewCount > 0 && (
            <p className="mb-5 rounded-2xl border border-[#f1dfbf] bg-[#fff9ed] px-4 py-3 text-sm leading-7 text-[#8a5a21]">
              برخی بررسی‌های تازه تا بررسی بیشتر در امتیاز این صفحه محاسبه نمی‌شوند.
            </p>
          )}

          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-extrabold text-primary">
                {platformLabel(page.platform)}
              </p>
              <h1
                className="mt-2 break-all text-3xl font-black tracking-tight text-ink sm:text-4xl"
                dir="ltr"
              >
                @{page.handle}
              </h1>
              <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
                <span>{formatCount(stats.reviewCount)} بررسی منتشرشده</span>
                <span aria-hidden="true">·</span>
                <span>
                  میانگین امتیاز:{" "}
                  <strong className="font-extrabold text-ink">
                    {formatRating(stats.averageRating)}
                  </strong>
                </span>
              </p>
            </div>
            {(!session || session.user.role === UserRole.buyer) && (
              <Link
                href={`/pages/${page.id}/reviews/create`}
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-2xl bg-primary px-5 text-sm font-extrabold text-white shadow-[0_10px_24px_-14px_rgba(8,124,112,0.8)] transition hover:bg-primary-strong"
              >
                ثبت تجربه‌ی خرید
              </Link>
            )}
          </div>

          <TrustMeter stats={stats} />
        </section>

        <section className="mt-9">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-extrabold text-primary">
                نظر خریداران
              </p>
              <h2 className="mt-1 text-2xl font-black text-ink">
                تجربه‌های ثبت‌شده
              </h2>
            </div>
            <ReviewSort
              current={sort}
              newestHref={publicPageReviewsUrl(page, "newest", 1)}
              helpfulHref={publicPageReviewsUrl(page, "helpful", 1)}
            />
          </div>

          <div className="mt-5 space-y-4">
            {reviews.length > 0 ? (
              reviews.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  viewerId={viewer?.id ?? null}
                  canVote={viewerCanVote}
                  canReact={session !== null}
                  canReport={viewerCanReport}
                />
              ))
            ) : (
              <p className="rounded-[24px] border border-line bg-white p-6 text-sm leading-7 text-muted">
                هنوز بررسی منتشرشده‌ای وجود ندارد.
              </p>
            )}
          </div>

          <div className="mt-5">
            <ReviewPagination
              currentPage={requestedPage}
              totalPages={totalPages}
              previousHref={
                requestedPage > 1
                  ? publicPageReviewsUrl(page, sort, requestedPage - 1)
                  : null
              }
              nextHref={
                requestedPage < totalPages
                  ? publicPageReviewsUrl(page, sort, requestedPage + 1)
                  : null
              }
            />
          </div>

          <p className="sr-only" aria-live="polite">
            {formatCount(stats.reviewCount)} بررسی در {formatCount(totalPages)} صفحه
          </p>
        </section>
      </div>
    </main>
  );
}
