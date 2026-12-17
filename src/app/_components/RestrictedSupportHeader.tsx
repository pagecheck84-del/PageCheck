export function RestrictedSupportHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-[68px] max-w-5xl items-center justify-between gap-4 px-4 sm:px-7 lg:px-10">
        <span className="text-lg font-black text-ink">پیج‌چک · پشتیبانی</span>
        <form method="post" action="/api/auth/logout">
          <button
            type="submit"
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line px-4 text-sm font-bold text-ink"
          >
            خروج
          </button>
        </form>
      </div>
    </header>
  );
}
