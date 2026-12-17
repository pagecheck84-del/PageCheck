import Link from "next/link";
import { Phase6Notice } from "@/app/_components/Phase6Notice";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { claimProfileUrl } from "@/features/claims/code";
import { getCurrentSession } from "@/lib/auth/session";
import { isSupportedPlatform } from "@/lib/platforms";
import { prisma } from "@/lib/db";
import { claimStatusLabel } from "@/lib/ui/labels";
import { notFound, redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminClaimsPage({ searchParams }: Props) {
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

  const [pendingClaims, approvedClaims] = await Promise.all([
    prisma.pageClaim.findMany({
      where: {
        status: "pending",
        platform: { in: ["instagram", "telegram"] },
      },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    prisma.pageClaim.findMany({
      where: {
        status: "approved",
        platform: { in: ["instagram", "telegram"] },
      },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
  ]);
  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7">
          <p className="text-sm font-bold text-primary">مدیریت</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
            صف بررسی مالکیت صفحه‌ها
          </h1>
          <nav className="mt-4 flex flex-wrap gap-4 text-sm font-bold">
            <Link href="/admin/support" className="text-primary">درخواست‌های پشتیبانی</Link>
            <Link href="/admin/users" className="text-primary">مدیریت کاربران</Link>
          </nav>
        </header>
        <Phase6Notice params={params} />

        <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-extrabold">درخواست‌های در انتظار</h2>
          {pendingClaims.length === 0 ? (
            <p className="mt-4 text-sm text-muted">درخواستی برای بررسی وجود ندارد.</p>
          ) : (
            <div className="mt-5 space-y-5">
              {pendingClaims.map((claim) => {
                if (!isSupportedPlatform(claim.platform)) {
                  return null;
                }
                const expired =
                  !claim.verificationCodeExpiresAt ||
                  claim.verificationCodeExpiresAt <= new Date();
                return (
                  <article key={claim.id} className="rounded-2xl border border-line p-4 sm:p-5">
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <h3 className="font-bold">
                          {claim.platform === "instagram" ? "اینستاگرام" : "تلگرام"} ·{" "}
                          <span dir="ltr">{claim.handle}</span>
                        </h3>
                        <p className="mt-1 text-sm text-muted">
                          {claim.user.name} · <span dir="ltr">{claim.user.email}</span>
                        </p>
                        <a
                          href={claimProfileUrl(claim.platform, claim.handle)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-sm font-semibold text-primary underline"
                        >
                          مشاهده‌ی صفحه‌ی مورد ادعا
                        </a>
                      </div>
                      <span className={`h-fit rounded-full px-3 py-1 text-xs font-bold ${expired ? "bg-red-50 text-danger" : "bg-amber-50 text-warning"}`}>
                        {expired ? "کد منقضی شده" : "در انتظار تأیید"}
                      </span>
                    </div>

                    <p className="mt-4 text-sm text-muted">کد تأیید:</p>
                    <code dir="ltr" className="mt-1 inline-block rounded-xl bg-surface-raised px-4 py-2 font-mono text-lg font-bold tracking-wider">
                      {claim.verificationCode ?? "—"}
                    </code>
                    {claim.verificationCodeExpiresAt && (
                      <p className="mt-2 text-xs text-muted">
                        پایان اعتبار: {claim.verificationCodeExpiresAt.toLocaleString("fa-IR")}
                      </p>
                    )}

                    <form
                      method="post"
                      action={`/api/admin/claims/${claim.id}`}
                      className="mt-5 space-y-3"
                    >
                      <input type="hidden" name="action" value="approve" />
                      <label className="flex items-start gap-2 text-sm leading-6">
                        <input type="checkbox" name="code_confirmed" value="1" required className="mt-1" />
                        کد روی صفحه با کد نمایش‌داده‌شده در این صف یکسان است.
                      </label>
                      <label className="flex items-start gap-2 text-sm leading-6">
                        <input type="checkbox" name="source_confirmed" value="1" required className="mt-1" />
                        تأیید کردم که کد از خودِ حساب یا کانال مورد ادعا منتشر یا ارسال شده است.
                      </label>
                      <button
                        type="submit"
                        disabled={expired || !claim.verificationCode}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        تأیید مالکیت
                      </button>
                    </form>
                    <form method="post" action={`/api/admin/claims/${claim.id}`} className="mt-3">
                      <input type="hidden" name="action" value="reject" />
                      <button
                        type="submit"
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line px-4 text-sm font-bold text-danger"
                      >
                        رد درخواست
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-8 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-extrabold">مالکیت‌های تأییدشده</h2>
          {approvedClaims.length === 0 ? (
            <p className="mt-4 text-sm text-muted">مالکیت تأییدشده‌ای وجود ندارد.</p>
          ) : (
            <ul className="mt-5 space-y-4">
              {approvedClaims.map((claim) => {
                if (!isSupportedPlatform(claim.platform)) {
                  return null;
                }
                return (
                  <li key={claim.id} className="rounded-2xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="font-bold">
                          {claim.platform === "instagram" ? "اینستاگرام" : "تلگرام"} ·{" "}
                          <span dir="ltr">{claim.handle}</span>
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {claim.user.name} · <span dir="ltr">{claim.user.email}</span>{" "}
                          · {claimStatusLabel(claim.status)}
                        </p>
                        <a
                          href={claimProfileUrl(claim.platform, claim.handle)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-sm font-semibold text-primary underline"
                        >
                          مشاهده‌ی صفحه
                        </a>
                      </div>
                      <form method="post" action={`/api/admin/claims/${claim.id}`} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="action" value="revoke" />
                        <label className="text-sm font-semibold">
                          دلیل لغو
                          <input
                            name="reason"
                            required
                            maxLength={1000}
                            className="mt-1 block min-h-10 rounded-xl border border-line bg-white px-3"
                          />
                        </label>
                        <button
                          type="submit"
                          className="inline-flex min-h-10 items-center justify-center rounded-xl border border-danger/30 px-4 text-sm font-bold text-danger"
                        >
                          لغو مالکیت
                        </button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
