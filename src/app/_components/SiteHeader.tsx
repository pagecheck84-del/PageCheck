import Link from "next/link";

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-primary text-white shadow-[0_8px_20px_-10px_rgba(8,124,112,0.7)]"
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-6">
        <path
          d="M12 2.8 19 5.6v5.5c0 4.5-2.8 8.2-7 10.1-4.2-1.9-7-5.6-7-10.1V5.6l7-2.8Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="m8.6 11.9 2.2 2.2 4.8-4.9"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="پیج‌چک، صفحه‌ی اصلی"
      className="inline-flex items-center gap-2.5 rounded-xl"
    >
      <BrandMark />
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-extrabold tracking-tight text-ink">
          پیج‌چک
        </span>
        {!compact && (
          <span className="mt-1 text-[10px] font-medium tracking-wide text-muted">
            تجربه‌ی واقعی، انتخاب مطمئن
          </span>
        )}
      </span>
    </Link>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "quiet" | "outline";
  className?: string;
}) {
  const styles = {
    primary:
      "bg-primary text-white shadow-[0_10px_24px_-14px_rgba(8,124,112,0.8)] hover:bg-primary-strong",
    quiet: "bg-primary-soft text-primary-strong hover:bg-[#d2eee5]",
    outline:
      "border border-line bg-white/70 text-ink hover:border-primary/35 hover:bg-white",
  };

  return (
    <Link
      href={href}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition duration-200 ${styles[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function SiteHeader({ loginPage = false }: { loginPage?: boolean }) {
  return (
    <header className="relative z-10 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-7 lg:px-10">
        <Brand />
        {loginPage ? (
          <nav aria-label="ناوبری" className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-muted transition hover:text-ink sm:inline-flex"
            >
              صفحه‌ی اصلی
            </Link>
            <span className="hidden text-sm text-muted sm:inline">
              حساب ندارید؟
            </span>
            <ButtonLink href="/register" variant="outline" className="min-h-10 px-4">
              ثبت‌نام
            </ButtonLink>
          </nav>
        ) : (
          <nav aria-label="ناوبری اصلی" className="flex items-center gap-2 sm:gap-5">
            <Link
              href="#how-it-works"
              className="hidden rounded-lg px-2 py-2 text-sm font-semibold text-muted transition hover:text-ink md:inline-flex"
            >
              چطور کار می‌کند؟
            </Link>
            <Link
              href="#trust"
              className="hidden rounded-lg px-2 py-2 text-sm font-semibold text-muted transition hover:text-ink md:inline-flex"
            >
              اصول اعتماد
            </Link>
            <Link
              href="/login"
              className="rounded-lg px-2 py-2 text-sm font-bold text-ink transition hover:text-primary"
            >
              ورود
            </Link>
            <ButtonLink href="/register" className="min-h-10 px-4 sm:px-5">
              ساخت حساب
            </ButtonLink>
          </nav>
        )}
      </div>
    </header>
  );
}
