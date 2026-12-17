import { SiteHeader } from "@/app/_components/SiteHeader";

export default function PageProfileLoading() {
  return (
    <main className="min-h-screen bg-canvas" aria-busy="true">
      <SiteHeader />
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-7 sm:py-12">
        <div className="h-6 w-32 animate-pulse rounded-lg bg-primary-soft" />
        <div className="h-64 animate-pulse rounded-[28px] border border-line bg-white" />
        <div className="h-24 animate-pulse rounded-[24px] border border-line bg-white" />
        <div className="h-48 animate-pulse rounded-[24px] border border-line bg-white" />
        <span className="sr-only">در حال بارگذاری صفحه…</span>
      </div>
    </main>
  );
}
