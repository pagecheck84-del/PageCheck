import { Prisma, Platform, UserRole } from "@prisma/client";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Feedback } from "@/app/_components/Feedback";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { claimProfileUrl } from "@/features/claims/code";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { isSupportedPlatform } from "@/lib/platforms";
import { claimStatusLabel } from "@/lib/ui/labels";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type PageRow = {
  id: number;
  platform: string;
  handle: string;
  handleKey: string;
  claimedBy: number | null;
  ownerName: string | null;
  ownerEmail: string | null;
  latestClaimStatus: string | null;
  reviewCount: number;
};

const pageSize = 20;
const claimStatuses = ["unclaimed", "pending", "approved", "rejected", "revoked"];

function text(value: string | string[] | undefined, max = 255) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export default async function AdminPagesPage({ searchParams }: Props) {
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
  const requestedStatus = text(params.claim_status);
  const status = claimStatuses.includes(requestedStatus)
    ? requestedStatus
    : "";
  const requestedPage = Number(params.page);

  const filters: Prisma.Sql[] = [
    Prisma.sql`p."platform"::text IN ('instagram', 'telegram')`,
  ];
  if (query) {
    const pattern = `%${query}%`;
    filters.push(Prisma.sql`(
      p."handle_key" ILIKE ${pattern}
      OR COALESCE(u."name", '') ILIKE ${pattern}
      OR COALESCE(u."email", '') ILIKE ${pattern}
    )`);
  }
  if (status === "unclaimed") {
    filters.push(Prisma.sql`p."claimed_by" IS NULL`);
  } else if (status) {
    filters.push(Prisma.sql`latest_claim."status" = ${status}`);
  }
  const where = Prisma.join(filters, " AND ");
  const from = Prisma.sql`
    FROM "pages" p
    LEFT JOIN "users" u ON u."id" = p."claimed_by"
    LEFT JOIN LATERAL (
      SELECT c."status"
      FROM "page_claims" c
      WHERE c."platform" = p."platform" AND c."handle_key" = p."handle_key"
      ORDER BY c."id" DESC
      LIMIT 1
    ) latest_claim ON TRUE
  `;
  const countRows = await prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
    SELECT COUNT(*)::bigint AS "count" ${from} WHERE ${where}
  `);
  const total = Number(countRows[0]?.count ?? 0n);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, totalPages)
      : 1;
  const pages = await prisma.$queryRaw<PageRow[]>(Prisma.sql`
    SELECT
      p."id",
      p."platform"::text AS "platform",
      p."handle",
      p."handle_key" AS "handleKey",
      p."claimed_by" AS "claimedBy",
      u."name" AS "ownerName",
      u."email" AS "ownerEmail",
      latest_claim."status" AS "latestClaimStatus",
      (SELECT COUNT(*)::integer FROM "reviews" r WHERE r."page_id" = p."id") AS "reviewCount"
    ${from}
    WHERE ${where}
    ORDER BY p."handle_key", p."id"
    LIMIT ${pageSize}
    OFFSET ${(safePage - 1) * pageSize}
  `);
  const previous = new URLSearchParams();
  const next = new URLSearchParams();
  if (query) {
    previous.set("q", query);
    next.set("q", query);
  }
  if (status) {
    previous.set("claim_status", status);
    next.set("claim_status", status);
  }
  previous.set("page", String(Math.max(1, safePage - 1)));
  next.set("page", String(safePage + 1));

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7 lg:px-10">
        <Link href="/admin" className="text-sm font-bold text-primary">بازگشت به مدیریت</Link>
        <header className="my-6">
          <h1 className="text-3xl font-black text-ink">مدیریت صفحه‌ها</h1>
          <Feedback params={params} />
        </header>
        <form method="get" action="/admin/pages" className="mb-5 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-3">
          <label className="text-sm font-semibold">جست‌وجو
            <input name="q" maxLength={255} defaultValue={query} className="mt-1 min-h-10 w-full rounded-lg border border-line px-3" />
          </label>
          <label className="text-sm font-semibold">وضعیت ادعای مالکیت
            <select name="claim_status" defaultValue={status} className="mt-1 min-h-10 w-full rounded-lg border border-line bg-white px-3">
              <option value="">همه</option>
              {claimStatuses.map((value) => (
                <option key={value} value={value}>{claimStatusLabel(value)}</option>
              ))}
            </select>
          </label>
          <button className="mt-auto min-h-10 rounded-lg bg-primary px-4 text-sm font-bold text-white">اعمال فیلتر</button>
        </form>

        <section className="space-y-4">
          <p className="text-sm text-muted">{total} صفحه</p>
          {pages.map((page) => {
            if (!isSupportedPlatform(page.platform)) {
              return null;
            }
            return (
              <article key={page.id} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-extrabold text-ink">
                      {page.platform === Platform.instagram ? "اینستاگرام" : "تلگرام"} ·{" "}
                      <span dir="ltr">@{page.handle}</span>
                    </h2>
                    <p className="mt-1 text-sm text-muted">
                      {page.ownerName && (
                        <>
                          {page.ownerName} ·{" "}
                          <span dir="ltr">{page.ownerEmail}</span>
                        </>
                      )}
                      {!page.ownerName && "بدون مالک تأییدشده"}
                      {" · "}{page.reviewCount} بررسی
                      {" · آخرین ادعا: "}{claimStatusLabel(page.latestClaimStatus)}
                    </p>
                    <a
                      href={claimProfileUrl(page.platform, page.handle)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-sm font-bold text-primary underline"
                    >
                      مشاهده‌ی پروفایل
                    </a>
                  </div>
                  <form method="post" action={`/api/admin/pages/${page.id}/handle`} className="flex flex-wrap items-end gap-2">
                    <label className="text-sm font-semibold">ویرایش نام نمایشی
                      <input name="handle" defaultValue={page.handle} required maxLength={255} dir="ltr" className="mt-1 block min-h-10 rounded-lg border border-line px-3 text-left" />
                    </label>
                    <button className="min-h-10 rounded-lg border border-line bg-white px-4 text-sm font-bold">ذخیره</button>
                  </form>
                </div>
              </article>
            );
          })}
          {pages.length === 0 && <p className="rounded-xl bg-surface p-5 text-sm text-muted">صفحه‌ای پیدا نشد.</p>}
          <nav aria-label="صفحه‌بندی" className="flex justify-between text-sm font-bold">
            {safePage > 1 ? <Link href={`/admin/pages?${previous}`} className="text-primary">صفحه‌ی قبل</Link> : <span />}
            {safePage < totalPages ? <Link href={`/admin/pages?${next}`} className="text-primary">صفحه‌ی بعد</Link> : <span />}
          </nav>
        </section>
      </main>
    </div>
  );
}
