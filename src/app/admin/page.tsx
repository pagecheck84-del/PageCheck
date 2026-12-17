import Link from "next/link";
import {
  Platform,
  ReportStatus,
  ReviewStatus,
  SupportTicketStatus,
  UserRole,
} from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  claimStatusLabel,
  reportStatusLabel,
  reviewStatusLabel,
} from "@/lib/ui/labels";

const adminLinks = [
  { href: "/admin/users", label: "کاربران" },
  { href: "/admin/pages", label: "صفحه‌ها" },
  { href: "/admin/reviews", label: "بررسی‌ها" },
  { href: "/admin/claims", label: "ادعاهای مالکیت" },
  { href: "/admin/review-risk", label: "صف ریسک و گزارش‌ها" },
  { href: "/admin/support", label: "پشتیبانی" },
  { href: "/admin/logs", label: "گزارش اقدامات" },
];

export default async function AdminDashboardPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (session.user.role !== UserRole.admin || session.isRestricted) {
    notFound();
  }

  const [
    users,
    buyers,
    sellers,
    pages,
    reviews,
    hiddenReviews,
    openReports,
    pendingClaims,
    openSupportTickets,
    latestReviews,
    latestReports,
    latestClaims,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: UserRole.buyer } }),
    prisma.user.count({ where: { role: UserRole.seller } }),
    prisma.page.count({
      where: { platform: { in: [Platform.instagram, Platform.telegram] } },
    }),
    prisma.review.count({
      where: {
        page: { platform: { in: [Platform.instagram, Platform.telegram] } },
      },
    }),
    prisma.review.count({
      where: {
        status: ReviewStatus.hidden,
        page: { platform: { in: [Platform.instagram, Platform.telegram] } },
      },
    }),
    prisma.report.count({
      where: {
        status: ReportStatus.open,
        review: {
          page: { platform: { in: [Platform.instagram, Platform.telegram] } },
        },
      },
    }),
    prisma.pageClaim.count({
      where: {
        status: "pending",
        platform: { in: [Platform.instagram, Platform.telegram] },
      },
    }),
    prisma.supportTicket.count({ where: { status: SupportTicketStatus.open } }),
    prisma.review.findMany({
      where: {
        page: { platform: { in: [Platform.instagram, Platform.telegram] } },
      },
      take: 5,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { user: { select: { name: true } }, page: { select: { handle: true } } },
    }),
    prisma.report.findMany({
      where: {
        review: {
          page: { platform: { in: [Platform.instagram, Platform.telegram] } },
        },
      },
      take: 5,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        review: { include: { page: { select: { handle: true } } } },
        user: { select: { name: true } },
      },
    }),
    prisma.pageClaim.findMany({
      where: {
        status: "pending",
        platform: { in: [Platform.instagram, Platform.telegram] },
      },
      take: 5,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { user: { select: { name: true } } },
    }),
  ]);

  const counts = [
    ["کاربران", users],
    ["خریداران", buyers],
    ["فروشندگان", sellers],
    ["صفحه‌ها", pages],
    ["بررسی‌ها", reviews],
    ["بررسی‌های پنهان", hiddenReviews],
    ["گزارش‌های باز", openReports],
    ["ادعاهای در انتظار", pendingClaims],
    ["درخواست‌های پشتیبانی باز", openSupportTickets],
  ];

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-7">
          <p className="text-sm font-bold text-primary">مدیریت پیج‌چک</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
            نمای کلی
          </h1>
        </header>

        <nav className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {adminLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-2xl border border-line bg-surface p-4 font-bold text-primary shadow-sm transition hover:border-primary/40"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {counts.map(([label, count]) => (
            <article key={label} className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-sm text-muted">{label}</p>
              <p className="mt-2 text-2xl font-black text-ink">{count}</p>
            </article>
          ))}
        </section>

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <section className="rounded-3xl border border-line bg-surface p-5">
            <h2 className="text-lg font-extrabold">آخرین بررسی‌ها</h2>
            <ul className="mt-4 space-y-3">
              {latestReviews.map((review) => (
                <li key={review.id} className="border-t border-line pt-3 text-sm">
                  <p className="font-bold">
                    بررسی #{review.id} ·{" "}
                    <span dir="ltr">@{review.page.handle}</span>
                  </p>
                  <p className="mt-1 text-muted">{review.user.name} · {reviewStatusLabel(review.status)}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-3xl border border-line bg-surface p-5">
            <h2 className="text-lg font-extrabold">آخرین گزارش‌ها</h2>
            <ul className="mt-4 space-y-3">
              {latestReports.map((report) => (
                <li key={report.id} className="border-t border-line pt-3 text-sm">
                  <p className="font-bold">
                    گزارش #{report.id} ·{" "}
                    <span dir="ltr">@{report.review.page.handle}</span>
                  </p>
                  <p className="mt-1 text-muted">{report.user.name} · {reportStatusLabel(report.status)}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-3xl border border-line bg-surface p-5">
            <h2 className="text-lg font-extrabold">ادعاهای در انتظار</h2>
            <ul className="mt-4 space-y-3">
              {latestClaims.map((claim) => (
                <li key={claim.id} className="border-t border-line pt-3 text-sm">
                  <p className="font-bold">
                    مالکیت #{claim.id} · <span dir="ltr">@{claim.handle}</span>
                  </p>
                  <p className="mt-1 text-muted">
                    {claim.user.name} ·{" "}
                    {claim.platform === Platform.instagram ? "اینستاگرام" : "تلگرام"} ·{" "}
                    {claimStatusLabel(claim.status)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
