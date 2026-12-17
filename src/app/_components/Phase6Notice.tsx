type SearchParams = Record<string, string | string[] | undefined>;

const notices: Record<string, string> = {
  claim_code_regenerated: "کد تازه ساخته شد.",
  claim_approved: "مالکیت صفحه تأیید شد.",
  claim_rejected: "درخواست مالکیت رد شد.",
  claim_revoked: "مالکیت صفحه لغو شد.",
  reply_created: "پاسخ شما ثبت شد.",
  support_ticket_created: "درخواست پشتیبانی ثبت شد.",
  support_message_sent: "پیام شما ارسال شد.",
  support_ticket_closed: "درخواست بسته شد.",
  support_ticket_reopened: "درخواست دوباره باز شد.",
  invalid_claim_action: "اطلاعات عملیات معتبر نیست.",
  claim_verification_confirmation_required: "هر دو تأیید لازم است.",
  claim_verification_expired: "کد منقضی شده است؛ فروشنده باید کد تازه بسازد.",
  unsupported_claim_platform: "این بستر برای ادعای مالکیت پشتیبانی نمی‌شود.",
  page_already_claimed: "این صفحه پیش‌تر به فروشنده‌ی دیگری واگذار شده است.",
  claim_status_conflict: "وضعیت درخواست تغییر کرده است؛ صفحه را تازه‌سازی کنید.",
  claim_not_pending: "فقط درخواست در انتظار بررسی کد تازه می‌گیرد.",
  invalid_reply: "پاسخ باید بین ۱ تا ۲۰۰۰ نویسه باشد.",
  review_not_published: "فقط برای دیدگاه منتشرشده می‌توان پاسخ ثبت کرد.",
  reply_already_exists: "برای این دیدگاه قبلاً پاسخ ثبت شده است.",
  invalid_support_ticket: "موضوع، دسته‌بندی یا متن درخواست معتبر نیست.",
  invalid_support_context: "پیوند به صفحه، دیدگاه یا ادعا معتبر نیست.",
  invalid_support_message: "متن پیام باید بین ۳ تا ۲۰۰۰ نویسه باشد.",
  support_ticket_rate_limit: "در یک ساعت حداکثر ۵ درخواست پشتیبانی ثبت می‌شود.",
  support_message_rate_limit: "در یک ساعت حداکثر ۲۰ پیام پشتیبانی ارسال می‌شود.",
  support_ticket_not_found: "درخواست پشتیبانی پیدا نشد.",
  support_ticket_status_conflict: "وضعیت درخواست تغییر کرده است؛ صفحه را تازه‌سازی کنید.",
  invalid_support_status_action: "عملیات وضعیت معتبر نیست.",
};

export function Phase6Notice({ params }: { params: SearchParams }) {
  const error = typeof params.error === "string" ? params.error : null;
  const status = typeof params.status === "string" ? params.status : null;
  const message = error
    ? notices[error] ?? "عملیات انجام نشد."
    : status
      ? notices[status] ?? null
      : null;

  if (!message) {
    return null;
  }

  return (
    <p
      role={error ? "alert" : "status"}
      className={`mb-5 rounded-xl p-3 text-sm leading-6 ${
        error ? "bg-red-50 text-danger" : "bg-primary-soft text-primary-strong"
      }`}
    >
      {message}
    </p>
  );
}
