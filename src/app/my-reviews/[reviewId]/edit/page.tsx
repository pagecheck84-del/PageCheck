import Link from "next/link";
import { ReviewStatus, UserRole } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { ReviewForm } from "@/app/_components/reviews/ReviewForm";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { platformLabel } from "@/lib/pages/presentation";
import { isSupportedPlatform } from "@/lib/platforms";

type Props = {
  params: Promise<{ reviewId: string }>;
};

export default async function EditReviewPage({ params }: Props) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (session.isRestricted || session.user.role !== UserRole.buyer) {
    notFound();
  }

  const { reviewId: rawReviewId } = await params;
  const reviewId = Number(rawReviewId);
  if (!Number.isSafeInteger(reviewId) || reviewId < 1) {
    notFound();
  }

  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: {
      page: { select: { platform: true, handle: true } },
      revisions: {
        where: { status: "pending" },
        select: { id: true },
        take: 1,
      },
    },
  });
  if (
    !review ||
    review.userId !== session.userId ||
    review.status === ReviewStatus.hidden ||
    !isSupportedPlatform(review.page.platform)
  ) {
    notFound();
  }

  const pageHref = `/pages/${review.page.platform}/${encodeURIComponent(review.page.handle)}`;
  const hasPendingRevision = review.revisions.length > 0;

  return (
    <main className="min-h-screen bg-canvas">
      <SiteHeader />
      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-7 sm:py-12">
        <Link
          href="/my-reviews"
          className="text-sm font-bold text-primary hover:underline"
        >
          بازگشت به تجربه‌های من
        </Link>
        <p className="mt-7 text-xs font-extrabold text-primary">
          تجربه‌ی خرید
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
          پیشنهاد ویرایش
        </h1>
        <p className="mt-3 mb-6 text-sm leading-7 text-muted">
          نسخه‌ی فعلی تا تأیید پیشنهاد شما بدون تغییر می‌ماند.
        </p>
        {hasPendingRevision ? (
          <div className="rounded-[28px] border border-primary/20 bg-white p-6">
            <p className="font-bold text-primary-strong">
              یک پیشنهاد ویرایش در انتظار تأیید است.
            </p>
            <Link
              href="/my-reviews"
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white"
            >
              مشاهده‌ی تجربه‌های من
            </Link>
          </div>
        ) : (
          <ReviewForm
            endpoint={`/api/reviews/${review.id}`}
            method="PATCH"
            redirectTo="/my-reviews?status=review-edit-pending"
            cancelHref="/my-reviews"
            pagePlatform={platformLabel(review.page.platform)}
            pageHandle={review.page.handle}
            initialValues={{
              rating: review.rating,
              outcome: review.outcome,
              body: review.body,
              amount: review.amount?.toString() ?? "",
              purchasedAt:
                review.purchasedAt?.toISOString().slice(0, 10) ?? "",
              hasProof: review.proofPath !== null,
              removeProof: false,
            }}
          />
        )}
        <Link
          href={pageHref}
          className="mt-5 inline-block text-sm font-bold text-muted hover:text-primary"
        >
          مشاهده‌ی صفحه‌ی فروشگاه
        </Link>
      </section>
    </main>
  );
}
