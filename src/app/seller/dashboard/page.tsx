import { CopyClaimCode } from "@/app/_components/CopyClaimCode";
import { Phase6Notice } from "@/app/_components/Phase6Notice";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { adminInstagramUsername, claimProfileUrl } from "@/features/claims/code";
import { getCurrentSession } from "@/lib/auth/session";
import { isSupportedPlatform } from "@/lib/platforms";
import { prisma } from "@/lib/db";
import { notFound, redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SellerDashboardPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([
    getCurrentSession(),
    searchParams,
  ]);
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== "seller" || session.isRestricted) {
    notFound();
  }

  const [claims, pages] = await Promise.all([
    prisma.pageClaim.findMany({
      where: {
        userId: session.userId,
        status: "pending",
        platform: { in: ["instagram", "telegram"] },
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        platform: true,
        handle: true,
        verificationCode: true,
        verificationCodeExpiresAt: true,
      },
    }),
    prisma.page.findMany({
      where: {
        claimedBy: session.userId,
        platform: { in: ["instagram", "telegram"] },
      },
      orderBy: { handle: "asc" },
      include: {
        reviews: {
          where: { status: "published" },
          orderBy: { createdAt: "desc" },
          include: {
            user: { select: { name: true } },
            reply: { select: { body: true } },
          },
        },
      },
    }),
  ]);

  const adminUsername = adminInstagramUsername();

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7">
          <p className="text-sm font-bold text-primary">پنل فروشنده</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
            صفحه‌ها و پاسخ‌های شما
          </h1>
        </header>
        <Phase6Notice params={params} />

        <section className="mb-8 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-extrabold">درخواست‌های در انتظار بررسی</h2>
          {claims.length === 0 ? (
            <p className="mt-4 text-sm leading-7 text-muted">
              درخواست در انتظاری ندارید.
            </p>
          ) : (
            <div className="mt-5 space-y-5">
              {claims.map((claim) => {
                if (!isSupportedPlatform(claim.platform)) {
                  return null;
                }

                const expiresAt = claim.verificationCodeExpiresAt;
                const expired = !expiresAt || expiresAt <= new Date();
                return (
                  <article
                    key={claim.id}
                    className="rounded-2xl border border-line bg-surface-raised p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold">
                          {claim.platform === "instagram" ? "اینستاگرام" : "تلگرام"} ·{" "}
                          <span dir="ltr">{claim.handle}</span>
                        </h3>
                        <a
                          href={claimProfileUrl(claim.platform, claim.handle)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-sm font-semibold text-primary underline"
                        >
                          مشاهده‌ی صفحه
                        </a>
                      </div>
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-warning">
                        در انتظار تأیید
                      </span>
                    </div>

                    <p className="mt-4 text-sm leading-7 text-muted">
                      {claim.platform === "instagram" ? (
                        <>
                          کد را از همان حساب کاربری در پیام مستقیم برای{" "}
                          <span dir="ltr">@{adminUsername}</span> بفرستید.
                        </>
                      ) : (
                        "کد را در توضیحات کانال یا حساب تلگرامِ مورد ادعا قرار دهید."
                      )}
                    </p>
                    {claim.platform === "instagram" && (
                      <a
                        href={`https://ig.me/m/${adminUsername}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-white"
                      >
                        رفتن به پیام اینستاگرام
                      </a>
                    )}
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <code dir="ltr" className="rounded-xl bg-white px-4 py-2 font-mono text-lg font-bold tracking-wider text-ink">
                        {claim.verificationCode ?? "—"}
                      </code>
                      {claim.verificationCode && (
                        <CopyClaimCode code={claim.verificationCode} />
                      )}
                    </div>
                    <p className="mt-3 text-xs text-muted">
                      {expired
                        ? "کد منقضی شده است؛ برای ادامه کد تازه بگیرید."
                        : `مهلت استفاده تا ${expiresAt.toLocaleDateString("fa-IR")} است.`}
                    </p>
                    <form
                      method="post"
                      action={`/api/seller/claims/${claim.id}/regenerate-code`}
                      className="mt-4"
                    >
                      <button
                        type="submit"
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-white px-4 text-sm font-bold text-ink transition hover:border-primary/40"
                      >
                        ساخت کد تازه
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-extrabold">صفحه‌های تأییدشده</h2>
          {pages.length === 0 ? (
            <p className="mt-4 text-sm leading-7 text-muted">
              هنوز صفحه‌ای به حساب شما متصل نشده است.
            </p>
          ) : (
            <div className="mt-5 space-y-6">
              {pages.map((page) => (
                <article key={page.id} className="rounded-2xl border border-line p-4 sm:p-5">
                  <h3 className="font-bold">
                    {page.platform === "instagram" ? "اینستاگرام" : "تلگرام"} ·{" "}
                    <span dir="ltr">{page.handle}</span>
                  </h3>
                  {page.reviews.length === 0 ? (
                    <p className="mt-3 text-sm text-muted">هنوز دیدگاهی برای این صفحه ثبت نشده است.</p>
                  ) : (
                    <ul className="mt-4 space-y-4">
                      {page.reviews.map((review) => (
                        <li key={review.id} className="rounded-xl bg-surface-raised p-4">
                          <p className="text-sm leading-7 text-ink">{review.body}</p>
                          <p className="mt-2 text-xs text-muted">
                            نظر خریدار: {review.user.name}
                          </p>
                          {review.reply ? (
                            <p className="mt-3 rounded-lg bg-primary-soft p-3 text-sm leading-7 text-primary-strong">
                              پاسخ شما: {review.reply.body}
                            </p>
                          ) : (
                            <form
                              method="post"
                              action={`/api/seller/reviews/${review.id}/reply`}
                              className="mt-4 space-y-3"
                            >
                              <label className="block text-sm font-semibold text-ink">
                                پاسخ (حداکثر ۲۰۰۰ نویسه)
                                <textarea
                                  name="body"
                                  required
                                  maxLength={2000}
                                  rows={3}
                                  className="mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm leading-7"
                                />
                              </label>
                              <button
                                type="submit"
                                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-strong"
                              >
                                ثبت پاسخ
                              </button>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
