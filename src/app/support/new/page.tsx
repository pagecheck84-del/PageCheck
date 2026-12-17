import { Phase6Notice } from "@/app/_components/Phase6Notice";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { isSupportedPlatform } from "@/lib/platforms";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function positiveId(value: string | string[] | undefined): number | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

const categoryLabels = {
  general: "عمومی",
  report_problem: "گزارش مشکل",
  claim_help: "راهنمای مالکیت صفحه",
  account: "حساب کاربری",
  other: "سایر",
} as const;

export default async function NewSupportTicketPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([
    getCurrentSession(),
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (
    (session.user.role !== "buyer" && session.user.role !== "seller") ||
    session.isRestricted
  ) {
    notFound();
  }

  const reviewId = positiveId(params.review_id);
  const claimId = positiveId(params.claim_id);
  const requestedPageId = positiveId(params.page_id);
  const [review, claim, requestedPage] = await Promise.all([
    reviewId
      ? prisma.review.findFirst({
          where: { id: reviewId, userId: session.userId },
          select: {
            id: true,
            pageId: true,
            page: { select: { id: true, platform: true, handle: true } },
          },
        })
      : null,
    claimId
      ? prisma.pageClaim.findFirst({
          where: { id: claimId, userId: session.userId },
          select: { id: true, platform: true, handle: true, handleKey: true },
        })
      : null,
    requestedPageId
      ? prisma.page.findUnique({
          where: { id: requestedPageId },
          select: { id: true, platform: true, handle: true },
        })
      : null,
  ]);
  const claimPage =
    claim && isSupportedPlatform(claim.platform)
      ? await prisma.page.findFirst({
          where: { platform: claim.platform, handleKey: claim.handleKey },
          select: { id: true, platform: true, handle: true },
        })
      : null;
  const contextPage =
    review?.page ??
    (claimPage && isSupportedPlatform(claimPage.platform)
      ? claimPage
      : requestedPage && isSupportedPlatform(requestedPage.platform)
        ? requestedPage
        : null);
  const includeClaimContext =
    claim &&
    isSupportedPlatform(claim.platform) &&
    (!contextPage || (claimPage !== null && claimPage.id === contextPage.id));

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7">
          <p className="text-sm font-bold text-primary">همراهی پیج‌چک</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
            درخواست پشتیبانی تازه
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            توضیحات را بنویسید تا تیم پشتیبانی بتواند موضوع را پیگیری کند.
          </p>
        </header>
        <Phase6Notice params={params} />
        {contextPage && (
          <p className="mb-5 rounded-xl bg-primary-soft p-3 text-sm text-primary-strong">
            موضوع مرتبط: {contextPage.platform === "instagram" ? "اینستاگرام" : "تلگرام"} ·{" "}
            <span dir="ltr">{contextPage.handle}</span>
          </p>
        )}
        <form
          method="post"
          action="/api/support"
          className="space-y-5 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7"
        >
          {contextPage && <input type="hidden" name="page_id" value={contextPage.id} />}
          {review && <input type="hidden" name="review_id" value={review.id} />}
          {includeClaimContext && (
            <input type="hidden" name="claim_id" value={claim.id} />
          )}
          <label className="block text-sm font-semibold text-ink">
            دسته‌بندی
            <select
              name="category"
              required
              defaultValue="general"
              className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4"
            >
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ink">
            موضوع (حداکثر ۱۲۰ نویسه)
            <input
              name="subject"
              required
              maxLength={120}
              className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4"
            />
          </label>
          <label className="block text-sm font-semibold text-ink">
            توضیحات (۳ تا ۲۰۰۰ نویسه)
            <textarea
              name="body"
              required
              minLength={3}
              maxLength={2000}
              rows={6}
              className="mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 leading-7"
            />
          </label>
          <button
            type="submit"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-strong sm:w-auto"
          >
            ثبت درخواست
          </button>
        </form>
      </main>
    </div>
  );
}
