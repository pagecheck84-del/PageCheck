import { Prisma, Platform, ReviewOutcome, ReviewStatus, UserRole } from "@prisma/client";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Feedback } from "@/app/_components/Feedback";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { isSupportedPlatform } from "@/lib/platforms";
import {
  proofStateLabel,
  reviewOutcomeLabel,
  reviewStatusLabel,
} from "@/lib/ui/labels";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pageSize = 20;

function text(value: string | string[] | undefined, max = 255) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function parseDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return undefined;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export default async function AdminReviewsPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([
    getCurrentSession(),
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== UserRole.admin || session.isRestricted) {
    notFound();
  }

  const query = text(params.q);
  const requestedStatus = text(params.status);
  const status = Object.values(ReviewStatus).find((value) => value === requestedStatus);
  const requestedOutcome = text(params.outcome);
  const outcome = Object.values(ReviewOutcome).find((value) => value === requestedOutcome);
  const requestedRating = Number(params.rating);
  const rating =
    Number.isInteger(requestedRating) && requestedRating >= 1 && requestedRating <= 5
      ? requestedRating
      : undefined;
  const reported = params.reported === "1";
  const held = params.held === "1";
  const suspiciousVotes = params.suspicious_votes === "1";
  const from = parseDate(text(params.from, 10));
  const to = parseDate(text(params.to, 10));
  const requestedPage = Number(params.page);
  const where: Prisma.ReviewWhereInput = {
    page: { platform: { in: [Platform.instagram, Platform.telegram] } },
    ...(status ? { status } : {}),
    ...(outcome ? { outcome } : {}),
    ...(rating ? { rating } : {}),
    ...(reported ? { reports: { some: {} } } : {}),
    ...(held ? { heldFromScore: true } : {}),
    ...(suspiciousVotes ? { suspiciousVotesFlaggedAt: { not: null } } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to
              ? { lt: new Date(to.getTime() + 24 * 60 * 60 * 1000) }
              : {}),
          },
        }
      : {}),
    ...(query
      ? {
          OR: [
            { body: { contains: query, mode: "insensitive" } },
            { user: { is: { name: { contains: query, mode: "insensitive" } } } },
            { page: { is: { handleKey: { contains: query.toLowerCase(), mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
  const total = await prisma.review.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, totalPages)
      : 1;
  const reviews = await prisma.review.findMany({
    where,
    include: {
      user: { select: { name: true, email: true } },
      page: { select: { platform: true, handle: true } },
      reply: { select: { id: true, body: true, status: true } },
      proofAssets: {
        select: {
          id: true,
          storageKey: true,
          mimeType: true,
          verificationState: true,
          byteSize: true,
        },
      },
      _count: { select: { reports: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (currentPage - 1) * pageSize,
    take: pageSize,
  });
  const filterParams = new URLSearchParams();
  for (const [key, value] of Object.entries({
    q: query,
    status: status ?? "",
    outcome: outcome ?? "",
    rating: rating ? String(rating) : "",
    reported: reported ? "1" : "",
    held: held ? "1" : "",
    suspicious_votes: suspiciousVotes ? "1" : "",
    from: text(params.from, 10),
    to: text(params.to, 10),
  })) {
    if (value) {
      filterParams.set(key, value);
    }
  }
  const previous = new URLSearchParams(filterParams);
  const next = new URLSearchParams(filterParams);
  previous.set("page", String(currentPage - 1));
  next.set("page", String(currentPage + 1));

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7 lg:px-10">
        <Link href="/admin" className="text-sm font-bold text-primary">بازگشت به مدیریت</Link>
        <header className="my-6">
          <h1 className="text-3xl font-black text-ink">مدیریت بررسی‌ها</h1>
          <Feedback params={params} />
        </header>
        <form method="get" action="/admin/reviews" className="mb-6 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-semibold">جست‌وجو
            <input name="q" maxLength={255} defaultValue={query} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <label className="text-sm font-semibold">وضعیت
            <select name="status" defaultValue={status ?? ""} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه</option>
              {Object.values(ReviewStatus).map((value) => <option key={value} value={value}>{reviewStatusLabel(value)}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">نتیجه‌ی خرید
            <select name="outcome" defaultValue={outcome ?? ""} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه</option>
              {Object.values(ReviewOutcome).map((value) => <option key={value} value={value}>{reviewOutcomeLabel(value)}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">امتیاز
            <select name="rating" defaultValue={rating ?? ""} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه</option>
              {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">از تاریخ
            <input type="date" name="from" defaultValue={text(params.from, 10)} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <label className="text-sm font-semibold">تا تاریخ
            <input type="date" name="to" defaultValue={text(params.to, 10)} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="reported" value="1" defaultChecked={reported} />گزارش‌شده</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="held" value="1" defaultChecked={held} />نگه‌داشته‌شده از امتیاز</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="suspicious_votes" value="1" defaultChecked={suspiciousVotes} />رأی‌های مشکوک</label>
          <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-bold text-white">اعمال فیلتر</button>
        </form>

        <section className="space-y-4">
          <p className="text-sm text-muted">{total} بررسی</p>
          {reviews.map((review) => {
            if (!isSupportedPlatform(review.page.platform)) {
              return null;
            }
            const asset = review.proofAssets.find(
              (candidate) => candidate.storageKey === review.proofPath,
            );
            return (
              <article key={review.id} className="rounded-2xl border border-line bg-surface p-5">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-extrabold text-ink">
                      بررسی #{review.id} ·{" "}
                      <span dir="ltr">@{review.page.handle}</span>
                    </h2>
                    <p className="mt-1 text-sm text-muted">
                      {review.user.name} · <span dir="ltr">{review.user.email}</span> ·{" "}
                      {review.page.platform === Platform.instagram ? "اینستاگرام" : "تلگرام"}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {reviewStatusLabel(review.status)} · امتیاز {review.rating} · ریسک {review.riskScore} · {review._count.reports} گزارش
                    </p>
                  </div>
                  <Link href={`/pages/${review.page.platform}/${encodeURIComponent(review.page.handle)}`} className="text-sm font-bold text-primary">
                    مشاهده‌ی صفحه
                  </Link>
                </header>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-ink">{review.body}</p>
                {asset && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                    <Link href={`/api/proofs/${asset.id}`} className="font-bold text-primary underline">مشاهده‌ی مدرک خصوصی</Link>
                    <span className="text-muted">
                      <span dir="ltr">{asset.mimeType}</span> ·{" "}
                      {new Intl.NumberFormat("fa-IR").format(
                        Math.ceil(asset.byteSize / 1024),
                      )}{" "}
                      کیلوبایت · {proofStateLabel(asset.verificationState)}
                    </span>
                    {review.proofVerifiedAt === null && (
                      <form method="post" action={`/api/admin/reviews/${review.id}/verify-proof`} className="flex flex-wrap items-end gap-2">
                        <label className="text-xs font-bold">دلیل تأیید
                          <input name="reason" required maxLength={1000} className="mt-1 min-h-9 rounded-lg border border-line px-2" />
                        </label>
                        <button className="min-h-9 rounded-lg border border-line bg-white px-3 text-xs font-bold">تأیید مدرک</button>
                      </form>
                    )}
                  </div>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {review.status === ReviewStatus.hidden ? (
                    <form method="post" action={`/api/admin/reviews/${review.id}/moderate`} className="flex items-end gap-2 rounded-xl bg-primary-soft p-3">
                      <input type="hidden" name="action" value="restore" />
                      <input type="hidden" name="return_to" value="/admin/reviews" />
                      <label className="flex-1 text-xs font-bold">دلیل بازگردانی
                        <input name="reason" required maxLength={1000} className="mt-1 min-h-9 w-full rounded-lg border border-line px-2" />
                      </label>
                      <button className="min-h-9 rounded-lg bg-primary px-3 text-xs font-bold text-white">بازگردانی</button>
                    </form>
                  ) : (
                    <form method="post" action={`/api/admin/reviews/${review.id}/moderate`} className="flex items-end gap-2 rounded-xl bg-red-50 p-3">
                      <input type="hidden" name="action" value="hide" />
                      <input type="hidden" name="return_to" value="/admin/reviews" />
                      <label className="flex-1 text-xs font-bold text-danger">دلیل پنهان‌کردن
                        <input name="reason" required maxLength={1000} className="mt-1 min-h-9 w-full rounded-lg border border-line px-2" />
                      </label>
                      <button className="min-h-9 rounded-lg bg-danger px-3 text-xs font-bold text-white">پنهان‌کردن</button>
                    </form>
                  )}
                  {review.status !== ReviewStatus.hidden &&
                    (review.heldFromScore || review.status === ReviewStatus.pending) && (
                      <form method="post" action={`/api/admin/reviews/${review.id}/moderate`} className="flex items-end gap-2 rounded-xl bg-primary-soft p-3">
                        <input type="hidden" name="action" value="approve_for_score" />
                        <input type="hidden" name="return_to" value="/admin/reviews" />
                        <label className="flex-1 text-xs font-bold">دلیل تأیید برای امتیاز
                          <input name="reason" required maxLength={1000} className="mt-1 min-h-9 w-full rounded-lg border border-line px-2" />
                        </label>
                        <button className="min-h-9 rounded-lg bg-primary px-3 text-xs font-bold text-white">تأیید برای امتیاز</button>
                      </form>
                    )}
                  {review.reply && (
                    <form method="post" action={`/api/admin/replies/${review.reply.id}/moderate`} className="flex items-end gap-2 rounded-xl bg-surface-raised p-3 sm:col-span-2">
                      <input type="hidden" name="action" value={review.reply.status === "hidden" ? "restore" : "hide"} />
                      <p className="flex-1 text-sm text-muted">پاسخ فروشنده: {review.reply.body}</p>
                      <label className="text-xs font-bold">{review.reply.status === "hidden" ? "دلیل بازگردانی" : "دلیل پنهان‌کردن"}
                        <input name="reason" required maxLength={1000} className="mt-1 min-h-9 rounded-lg border border-line px-2" />
                      </label>
                      <button className="min-h-9 rounded-lg border border-line bg-white px-3 text-xs font-bold">{review.reply.status === "hidden" ? "بازگردانی پاسخ" : "پنهان‌کردن پاسخ"}</button>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
          {reviews.length === 0 && <p className="rounded-xl bg-surface p-5 text-sm text-muted">بررسی‌ای پیدا نشد.</p>}
          <nav aria-label="صفحه‌بندی" className="flex justify-between text-sm font-bold">
            {currentPage > 1 ? <Link href={`/admin/reviews?${previous}`} className="text-primary">صفحه‌ی قبل</Link> : <span />}
            {currentPage < totalPages ? <Link href={`/admin/reviews?${next}`} className="text-primary">صفحه‌ی بعد</Link> : <span />}
          </nav>
        </section>
      </main>
    </div>
  );
}
