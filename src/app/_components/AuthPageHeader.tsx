import Link from "next/link";
import { Brand } from "@/app/_components/SiteHeader";

export function AuthPageHeader({
  href = "/login",
  label = "ورود به حساب",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <header className="relative z-10 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-7 lg:px-10">
        <Brand />
        <Link
          href={href}
          className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-white/70 px-4 text-sm font-bold text-ink transition hover:border-primary/35 hover:bg-white"
        >
          {label}
        </Link>
      </div>
    </header>
  );
}
