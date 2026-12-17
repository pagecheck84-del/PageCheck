type SearchParams = Record<string, string | string[] | undefined>;

const errorMessages: Record<string, string> = {
  too_many_requests: "تعداد درخواست‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید.",
  invalid_registration_details: "اطلاعات ثبت‌نام معتبر نیست؛ لطفاً آن‌ها را بررسی کنید.",
  invalid_seller_details: "اطلاعات فروشنده یا صفحه‌ی فروشگاه معتبر نیست.",
  email_unavailable:
    "ثبت این رایانامه ممکن نیست یا سرویس ارسال رایانامه موقتاً در دسترس نیست.",
  email_delivery_failed:
    "ارسال رایانامه انجام نشد. کمی بعد دوباره تلاش کنید یا پیوند تازه‌ای بخواهید.",
  invalid_or_expired_token: "این پیوند نامعتبر است یا مهلت آن به پایان رسیده است.",
  invalid_reset_details: "اطلاعات بازیابی گذرواژه معتبر نیست.",
  invalid_profile_details: "نام یا رایانامه‌ی واردشده معتبر نیست.",
  current_password_incorrect: "گذرواژه‌ی فعلی درست نیست.",
  invalid_password: "گذرواژه باید دست‌کم ۸ نویسه داشته باشد.",
  invalid_session: "نشست انتخاب‌شده معتبر نیست.",
  session_not_found: "این نشست پیدا نشد یا قبلاً پایان یافته است.",
  invalid_reason: "لطفاً دلیل معتبر وارد کنید.",
  handle_unavailable: "این شناسه‌ی صفحه قبلاً ثبت شده است.",
  invalid_handle: "شناسه‌ی صفحه معتبر نیست.",
  invalid_report_action: "عملیات گزارش معتبر نیست.",
  report_already_decided: "این گزارش قبلاً بررسی شده است.",
  invalid_revision_action: "عملیات ویرایش معتبر نیست.",
  invalid_claim_action: "عملیات ادعای مالکیت معتبر نیست.",
  claim_verification_confirmation_required: "هر دو تأیید برای ادامه لازم است.",
  claim_verification_expired: "کد تأیید منقضی شده است؛ کد تازه بگیرید.",
  unsupported_claim_platform: "این بستر برای ادعای مالکیت پشتیبانی نمی‌شود.",
  page_already_claimed: "این صفحه قبلاً به فروشنده‌ی دیگری واگذار شده است.",
  claim_status_conflict: "وضعیت درخواست تغییر کرده است؛ صفحه را تازه‌سازی کنید.",
  claim_not_pending: "این درخواست دیگر در انتظار بررسی نیست.",
  invalid_reply: "متن پاسخ باید بین ۱ تا ۲۰۰۰ نویسه باشد.",
  review_not_published: "فقط برای بررسی منتشرشده می‌توان پاسخ ثبت کرد.",
  reply_already_exists: "برای این بررسی قبلاً پاسخ ثبت شده است.",
  invalid_moderation_action: "عملیات مدیریت معتبر نیست.",
  review_already_hidden: "این بررسی قبلاً پنهان شده است.",
  review_not_hidden: "این بررسی پنهان نیست.",
  reply_already_hidden: "این پاسخ قبلاً پنهان شده است.",
  reply_not_hidden: "این پاسخ پنهان نیست.",
  proof_not_verifiable: "مدرک خرید در حال حاضر قابل تأیید نیست.",
  proof_not_found: "مدرک خرید پیدا نشد.",
  proof_storage_unavailable: "دسترسی به مدرک خرید موقتاً ممکن نیست.",
};

const statusMessages: Record<string, string> = {
  verification_required: "حساب ساخته شد؛ برای فعال‌سازی، رایانامه‌ی خود را تأیید کنید.",
  email_verified: "رایانامه‌ی شما با موفقیت تأیید شد.",
  email_already_verified: "رایانامه‌ی حساب شما از قبل تأیید شده است.",
  verification_link_sent: "پیوند تأیید تازه برای شما فرستاده شد.",
  "If the address is registered, a reset link will be sent.":
    "اگر این رایانامه در پیج‌چک ثبت شده باشد، پیوند بازیابی برای آن فرستاده می‌شود.",
  password_reset: "گذرواژه با موفقیت تغییر کرد؛ اکنون وارد حساب شوید.",
  password_updated: "گذرواژه با موفقیت تغییر کرد.",
  profile_updated: "اطلاعات حساب ذخیره شد.",
  profile_updated_verify_email:
    "اطلاعات حساب ذخیره شد؛ برای تأیید رایانامه‌ی تازه، صندوق ورودی را بررسی کنید.",
  account_deleted: "حساب شما حذف شد.",
  logged_out: "با موفقیت از حساب خارج شدید.",
  session_revoked: "نشست انتخاب‌شده پایان داده شد.",
  user_banned: "حساب کاربر مسدود شد و نشست‌های فعال او پایان یافتند.",
  user_unbanned: "محدودیت حساب کاربر برداشته شد.",
  claim_code_regenerated: "کد تازه ساخته شد.",
  claim_approved: "مالکیت صفحه تأیید شد.",
  claim_rejected: "درخواست مالکیت رد شد.",
  claim_revoked: "مالکیت صفحه لغو شد.",
  reply_created: "پاسخ شما ثبت شد.",
  support_ticket_created: "درخواست پشتیبانی ثبت شد.",
  support_message_sent: "پیام پشتیبانی ارسال شد.",
  support_ticket_closed: "درخواست پشتیبانی بسته شد.",
  support_ticket_reopened: "درخواست پشتیبانی دوباره باز شد.",
  page_handle_updated: "شناسه‌ی نمایشی صفحه به‌روز شد.",
  report_submitted: "گزارش شما برای بررسی ثبت شد.",
  report_resolved: "گزارش بررسی و رسیدگی شد.",
  report_dismissed: "گزارش بررسی و رد شد.",
  review_hidden: "بررسی پنهان شد.",
  review_restored: "بررسی دوباره نمایش داده شد.",
  review_score_approved: "بررسی برای محاسبه‌ی امتیاز تأیید شد.",
  review_proof_verified: "مدرک خرید تأیید شد.",
  review_revision_approved: "ویرایش بررسی تأیید شد.",
  review_revision_rejected: "ویرایش بررسی رد شد.",
  reply_hidden: "پاسخ فروشنده پنهان شد.",
  reply_restored: "پاسخ فروشنده دوباره نمایش داده شد.",
};

export function Feedback({ params }: { params: SearchParams }) {
  const error = typeof params.error === "string" ? params.error : null;
  const status = typeof params.status === "string" ? params.status : null;

  if (!error && !status) {
    return null;
  }

  const message = error
    ? errorMessages[error] ?? "عملیات انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید."
    : status
      ? statusMessages[status] ?? "پیام وضعیت قابل نمایش نیست؛ صفحه را تازه‌سازی کنید."
      : "";

  return (
    <p
      role={error ? "alert" : "status"}
      className={`mb-5 rounded-2xl border px-4 py-3.5 text-sm leading-7 ${
        error
          ? "border-red-200 bg-red-50 text-danger"
          : "border-primary/20 bg-primary-soft text-primary-strong"
      }`}
    >
      {message}
    </p>
  );
}
