import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink, SiteHeader } from "@/app/_components/SiteHeader";
import { HomeSearch } from "@/app/_components/HomeSearch";
import { PageCard } from "@/app/_components/pages/PageCard";
import { getCurrentSession } from "@/lib/auth/session";
import {
  HandleInputError,
  normalizeHandle,
} from "@/lib/pages/handle-normalizer";
import {
  findPublicPagesByHandle,
  getRecentPublicPages,
} from "@/lib/pages/queries";

export const metadata: Metadata = {
  title: "جست‌وجوی تجربه‌های خرید | پیج‌چک",
  description:
    "تجربه‌ی خریداران از فروشگاه‌های اینستاگرام و تلگرام را بخوانید و آگاهانه‌تر انتخاب کنید.",
};

const handleErrorMessages: Record<string, string> = {
  invalid_url: "پیوند معتبر اینستاگرام یا تلگرام را وارد کنید.",
  missing_username: "آیدی فروشگاه در پیوند پیدا نشد.",
  profile_link_only: "لطفاً پیوند صفحه‌ی اصلی فروشگاه را وارد کنید.",
  instagram_content_link: "پیوند پست یا محتوای اینستاگرام پشتیبانی نمی‌شود.",
  telegram_invite: "پیوند دعوت تلگرام قابل جست‌وجو نیست.",
  invalid_handle: "آیدی معتبر اینستاگرام یا تلگرام را وارد کنید.",
  invalid_instagram_handle: "آیدی اینستاگرام معتبر نیست.",
  invalid_telegram_handle: "آیدی تلگرام معتبر نیست.",
  platform_mismatch: "پیوند با پلتفرم انتخاب‌شده هم‌خوانی ندارد.",
};

type HomePageProps = {
  searchParams: Promise<{ q?: string | string[] }>;
};

function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-5">
      <path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" fill="currentColor" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-5">
      <path d="m5 12.5 4.2 4.2L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const parameters = await searchParams;
  const query = typeof parameters.q === "string" ? parameters.q : "";
  let searchError: string | null = null;
  let normalized = null;

  if (query.trim() !== "") {
    try {
      normalized = normalizeHandle(query);
    } catch (error) {
      if (!(error instanceof HandleInputError)) {
        throw error;
      }
      searchError = handleErrorMessages[error.code];
    }
  }

  const [recentPages, searchResults, session] = await Promise.all([
    getRecentPublicPages(),
    normalized ? findPublicPagesByHandle(normalized) : Promise.resolve(null),
    getCurrentSession(),
  ]);

  if (searchResults?.length === 1) {
    const page = searchResults[0];
    redirect(`/pages/${page.platform}/${encodeURIComponent(page.handle)}`);
  }

  return (
    <main className="min-h-screen overflow-hidden bg-canvas">
      <SiteHeader homePage session={session} />

      <section className="relative px-4 pb-14 pt-8 sm:px-7 sm:pb-20 sm:pt-12 lg:px-10 lg:pt-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 start-[43%] size-[560px] rounded-full bg-[#d8f1e3]/55 blur-[100px]"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div className="max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d8e9df] bg-white/80 px-3.5 py-2 text-xs font-bold text-primary-strong shadow-sm sm:text-sm">
              <span className="grid size-6 place-items-center rounded-full bg-primary-soft">
                <SparkleIcon />
              </span>
              خرید آنلاین، با چشم باز
            </div>
            <h1 className="text-[2.4rem] leading-[1.38] font-black tracking-[-0.045em] text-ink sm:text-5xl sm:leading-[1.35] lg:text-[3.55rem]">
              قبل از خرید،
              <br />
              <span className="relative inline-block text-primary">
                تجربه‌ی واقعی
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 start-0 -z-10 h-3 w-full rounded-full bg-lime/70"
                />
              </span>{" "}
              را ببین.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-8 text-muted sm:text-lg sm:leading-9">
              تجربه‌ی خریداران از فروشگاه‌های اینستاگرام و تلگرام را
              بخوان؛ بعد با خیال آسوده‌تر تصمیم بگیر.
            </p>

            <div className="mt-8 max-w-2xl">
              <HomeSearch
                key={query}
                initialQuery={query}
                error={searchError}
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted">
              <span className="inline-flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-primary" />
                تجربه‌های ثبت‌شده‌ی خریداران
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-[#c4a26a]" />
                انتخاب بر پایه‌ی شفافیت
              </span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[510px] lg:me-0">
            <div
              aria-hidden="true"
              className="absolute -inset-4 rounded-[42px] bg-gradient-to-br from-primary-soft via-[#edf6e9] to-[#f8e9d8] opacity-80 blur-2xl"
            />
            <div className="relative overflow-hidden rounded-[32px] border border-white/80 bg-[#103c36] p-5 text-white shadow-[0_32px_80px_-42px_rgba(8,51,43,0.65)] sm:p-7">
              <div
                aria-hidden="true"
                className="absolute -end-24 -top-28 size-72 rounded-full border border-white/10"
              />
              <div
                aria-hidden="true"
                className="absolute -end-12 -top-16 size-48 rounded-full border border-white/10"
              />
              <div className="relative">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-xs font-semibold tracking-wide text-[#b8d5ca]">
                      راهنمای انتخاب آگاهانه
                    </span>
                    <h2 className="mt-2 text-xl font-extrabold sm:text-2xl">
                      قبل از اعتماد، بررسی کن
                    </h2>
                  </div>
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/10 text-lime">
                    <svg viewBox="0 0 24 24" fill="none" className="size-6">
                      <path d="M12 2.8 19 5.6v5.5c0 4.5-2.8 8.2-7 10.1-4.2-1.9-7-5.6-7-10.1V5.6l7-2.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                      <path d="m8.6 11.9 2.2 2.2 4.8-4.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </div>

                <div className="mt-7 rounded-[24px] border border-white/10 bg-white/[0.08] p-4 sm:p-5">
                  <p className="text-sm font-bold text-white/90">
                    چه چیزی به تصمیم بهتر کمک می‌کند؟
                  </p>
                  <ul className="mt-4 space-y-3">
                    <li className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3">
                      <span className="grid size-9 place-items-center rounded-xl bg-lime/15 text-lime">
                        <CheckIcon />
                      </span>
                      <span className="text-sm font-medium text-white/90">
                        خواندن تجربه‌های خرید واقعی
                      </span>
                    </li>
                    <li className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3">
                      <span className="grid size-9 place-items-center rounded-xl bg-lime/15 text-lime">
                        <CheckIcon />
                      </span>
                      <span className="text-sm font-medium text-white/90">
                        دیدن نکات مثبت و منفی کنار هم
                      </span>
                    </li>
                    <li className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3">
                      <span className="grid size-9 place-items-center rounded-xl bg-lime/15 text-lime">
                        <CheckIcon />
                      </span>
                      <span className="text-sm font-medium text-white/90">
                        تصمیم‌گیری با اطلاعات شفاف‌تر
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-[#b8d5ca]">
                  <span>برای خرید بعدی، با اطمینان بیشتری انتخاب کن.</span>
                  <span aria-hidden="true" className="text-lime">✳</span>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -start-3 hidden items-center gap-3 rounded-2xl border border-line bg-white p-3.5 shadow-[0_16px_40px_-24px_rgba(23,46,42,0.4)] sm:flex">
              <span className="grid size-10 place-items-center rounded-xl bg-[#fff4e8] text-[#c77b32]">
                <svg viewBox="0 0 24 24" fill="none" className="size-5">
                  <path d="M12 3.5 14.6 9l5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1L9.4 9 12 3.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
              </span>
              <span>
                <span className="block text-xs font-extrabold text-ink">صدای خریدارها</span>
                <span className="mt-1 block text-[11px] text-muted">تجربه‌ای که به کار دیگران می‌آید</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {searchResults !== null && (
        <section
          aria-labelledby="search-results-heading"
          className="px-4 pb-12 sm:px-7 lg:px-10"
        >
          <div className="mx-auto max-w-7xl">
            <h2
              id="search-results-heading"
              className="mb-5 text-xl font-black text-ink"
            >
              نتایج جست‌وجو
            </h2>
            {searchResults.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {searchResults.map((page) => (
                  <PageCard key={page.id} page={page} />
                ))}
              </div>
            ) : (
              <p className="rounded-[24px] border border-line bg-white p-6 text-sm leading-7 text-muted">
                فروشگاهی با این آیدی پیدا نشد.
              </p>
            )}
          </div>
        </section>
      )}

      <section
        aria-labelledby="recent-pages-heading"
        className="px-4 pb-14 sm:px-7 sm:pb-20 lg:px-10"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold text-primary">
                تجربه‌های تازه
              </p>
              <h2
                id="recent-pages-heading"
                className="mt-2 text-xl font-black text-ink sm:text-2xl"
              >
                فروشگاه‌هایی که بررسی شده‌اند
              </h2>
            </div>
            <span className="text-xs text-muted">
              {recentPages.length} صفحه
            </span>
          </div>
          {recentPages.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recentPages.map((page) => (
                <PageCard key={page.id} page={page} />
              ))}
            </div>
          ) : (
            <p className="rounded-[24px] border border-line bg-white p-6 text-sm leading-7 text-muted">
              هنوز تجربه‌ای برای نمایش ثبت نشده است.
            </p>
          )}
        </div>
      </section>

      <section
        id="how-it-works"
        className="border-y border-line/80 bg-white/65 px-4 py-12 sm:px-7 sm:py-16 lg:px-10"
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-extrabold tracking-wide text-primary">
                ساده و روشن
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">
                انتخاب مطمئن، سه قدم ساده
              </h2>
            </div>
            <p className="max-w-lg text-sm leading-7 text-muted">
              پیش از سفارش، چند دقیقه برای دیدن تجربه‌های دیگران وقت بگذار.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              {
                number: "۰۱",
                title: "فروشگاه را پیدا کن",
                detail: "آیدی یا لینک صفحه‌ی فروشگاه را جست‌وجو کن.",
                icon: "⌕",
              },
              {
                number: "۰۲",
                title: "تجربه‌ها را بخوان",
                detail: "نظر خریداران را درباره‌ی خریدشان ببین.",
                icon: "≋",
              },
              {
                number: "۰۳",
                title: "آگاهانه تصمیم بگیر",
                detail: "نکات مختلف را بسنج و بعد انتخاب کن.",
                icon: "✓",
              },
            ].map((step) => (
              <article
                key={step.number}
                className="group rounded-[24px] border border-line bg-surface p-5 transition duration-200 hover:-translate-y-1 hover:border-[#c5ded1] hover:shadow-[0_18px_42px_-30px_rgba(23,46,42,0.35)] sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-xl font-extrabold text-primary">
                    {step.icon}
                  </span>
                  <span className="text-xs font-bold tracking-widest text-[#a6b5ae]">
                    {step.number}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-extrabold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-7 text-muted">{step.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="trust" className="px-4 py-12 sm:px-7 sm:py-16 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-[28px] bg-[#e8f2eb] p-6 sm:flex-row sm:items-center sm:p-9">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-primary shadow-sm">
              <svg viewBox="0 0 24 24" fill="none" className="size-6">
                <path d="M12 2.8 19 5.6v5.5c0 4.5-2.8 8.2-7 10.1-4.2-1.9-7-5.6-7-10.1V5.6l7-2.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="m8.6 11.9 2.2 2.2 4.8-4.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <h2 className="text-xl font-black text-ink sm:text-2xl">
                اعتماد، با شفافیت ساخته می‌شود.
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-muted">
                پیج‌چک کمک می‌کند تجربه‌های خرید را کنار هم ببینید؛ تا انتخاب
                شما بر پایه‌ی اطلاعات باشد، نه فقط یک وعده.
              </p>
            </div>
          </div>
          {!session && (
            <ButtonLink href="/register" variant="outline" className="shrink-0">
              به جمع خریداران بپیوندید
            </ButtonLink>
          )}
        </div>
      </section>

      <footer className="border-t border-line bg-white/60 px-4 py-6 sm:px-7 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-xs text-muted sm:flex-row">
          <Link href="/" className="font-extrabold text-ink">پیج‌چک</Link>
          <p>تجربه‌ی واقعی، انتخاب مطمئن‌تر.</p>
          <div className="flex items-center gap-4">
            <Link href="/support" className="transition hover:text-primary">پشتیبانی</Link>
            {!session && (
              <>
                <Link href="/login" className="transition hover:text-primary">ورود</Link>
                <Link href="/register" className="transition hover:text-primary">ثبت‌نام</Link>
              </>
            )}
          </div>
        </div>
      </footer>
    </main>
  );
}
