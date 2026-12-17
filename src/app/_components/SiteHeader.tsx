import Link from "next/link";
import { AccountMenu } from "@/app/_components/AccountMenu";
import { Brand } from "@/app/_components/Brand";
import { getCurrentSession, type AuthContext } from "@/lib/auth/session";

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

export async function SiteHeader({
  homePage = false,
  session: providedSession,
}: {
  homePage?: boolean;
  session?: AuthContext | null;
}) {
  const session =
    providedSession === undefined
      ? await getCurrentSession()
      : providedSession;

  return (
    <header className="relative z-10 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-7 lg:px-10">
        <Brand href={session?.isRestricted ? "/support" : "/"} />
        {session ? (
          <AccountMenu
            name={session.user.name}
            role={session.user.role}
            isRestricted={session.isRestricted}
          />
        ) : (
          <nav aria-label="ناوبری اصلی" className="flex items-center gap-2 sm:gap-5">
            {homePage && (
              <>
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
              </>
            )}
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
