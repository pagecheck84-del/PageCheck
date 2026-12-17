import Link from "next/link";
import { UserRole } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { ReviewForm } from "@/app/_components/reviews/ReviewForm";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { platformLabel } from "@/lib/pages/presentation";
import { isSupportedPlatform } from "@/lib/platforms";

type Props = {
  params: Promise<{ pageId: string }>;
};

export default async function CreateReviewPage({ params }: Props) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (session.isRestricted || session.user.role !== UserRole.buyer) {
    notFound();
  }

  const { pageId: rawPageId } = await params;
  const pageId = Number(rawPageId);
  if (!Number.isSafeInteger(pageId) || pageId < 1) {
    notFound();
  }

  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: { id: true, platform: true, handle: true },
  });
  if (!page || !isSupportedPlatform(page.platform)) {
    notFound();
  }

  const pageProfileHref = `/pages/${page.platform}/${encodeURIComponent(page.handle)}`;

  return (
    <main className="min-h-screen bg-canvas">
      <SiteHeader />
      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-7 sm:py-12">
        <Link
          href={pageProfileHref}
          className="text-sm font-bold text-primary hover:underline"
        >
          بازگشت به صفحه‌ی فروشگاه
        </Link>
        <p className="mt-7 text-xs font-extrabold text-primary">
          تجربه‌ی خریدارها
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
          ثبت تجربه‌ی خرید
        </h1>
        <p className="mt-3 mb-6 text-sm leading-7 text-muted">
          جزئیات تجربه‌ی واقعی‌تان را بنویسید. بررسی‌های تازه تا آماده‌شدن ارزیابی
          ریسک منتشر نمی‌شوند.
        </p>
        <ReviewForm
          endpoint={`/api/pages/${page.id}/reviews`}
          method="POST"
          redirectTo="/my-reviews?status=review-quarantined"
          cancelHref={pageProfileHref}
          pagePlatform={platformLabel(page.platform)}
          pageHandle={page.handle}
        />
      </section>
    </main>
  );
}
