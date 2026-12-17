import Link from "next/link";
import { Feedback } from "@/app/_components/Feedback";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { getCurrentSession, listActiveSessions } from "@/lib/auth/session";
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function dateLabel(value: Date): string {
  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

export default async function SessionsPage({ searchParams }: Props) {
  const [session, params] = await Promise.all([getCurrentSession(), searchParams]);
  if (!session) {
    redirect("/login");
  }

  const sessions = await listActiveSessions(session.userId, session.id);

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-7 lg:px-10">
        <Link
          href="/profile"
          className="text-sm font-bold text-primary transition hover:text-primary-strong"
        >
          بازگشت به نمایه
        </Link>
        <header className="my-6">
          <p className="text-sm font-bold text-primary">حساب کاربری</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-ink">
            نشست‌های فعال
          </h1>
          <p className="mt-2 text-sm leading-7 text-muted">
            نشست‌هایی را که به حساب شما دسترسی دارند بررسی و در صورت نیاز پایان دهید.
          </p>
        </header>
        <Feedback params={params} />

        <section className="mb-4 rounded-3xl border border-primary/20 bg-primary-soft/60 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-primary-strong">این نشست</h2>
              <p className="mt-1 text-sm text-muted">
                مرورگری که اکنون از آن استفاده می‌کنید.
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-primary-strong">
              فعال
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">
            آغاز نشست: {dateLabel(session.createdAt)}
          </p>
        </section>

        {sessions.length === 0 ? (
          <section className="rounded-3xl border border-line bg-surface p-8 text-center shadow-sm">
            <p className="font-extrabold text-ink">
              نشست فعال دیگری وجود ندارد.
            </p>
            <p className="mt-2 text-sm text-muted">
              در حال حاضر این تنها نشست حساب شماست.
            </p>
          </section>
        ) : (
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-lg font-extrabold text-ink">
              نشست‌های دیگر
            </h2>
            <ul className="space-y-3">
              {sessions.map((activeSession) => (
                <li
                  key={activeSession.id}
                  className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 space-y-2 text-sm">
                    <p className="break-all font-semibold text-ink">
                      {activeSession.userAgent ? (
                        <span dir="ltr">{activeSession.userAgent}</span>
                      ) : (
                        "دستگاه نامشخص"
                      )}
                    </p>
                    <p className="text-muted">
                      نشانی اینترنتی:{" "}
                      <span dir="ltr" className="inline-block">
                        {activeSession.ipAddress ?? "نامشخص"}
                      </span>
                    </p>
                    <p className="text-xs text-muted">
                      آخرین فعالیت: {dateLabel(activeSession.lastActivityAt)}
                    </p>
                  </div>
                  <form
                    method="post"
                    action={`/api/auth/sessions/${encodeURIComponent(activeSession.id)}/revoke`}
                    className="shrink-0"
                  >
                    <button
                      type="submit"
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-red-200 px-4 text-sm font-bold text-danger transition hover:bg-red-50"
                    >
                      پایان‌دادن به نشست
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
