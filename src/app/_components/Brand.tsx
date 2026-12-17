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

export function Brand({
  compact = false,
  href = "/",
}: {
  compact?: boolean;
  href?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={href === "/support" ? "پیج‌چک، پشتیبانی" : "پیج‌چک، صفحه‌ی اصلی"}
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
