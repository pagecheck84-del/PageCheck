"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { ReviewOutcome } from "@prisma/client";
import type { ReviewFormField } from "@/lib/reviews/validation";

const outcomes: { value: ReviewOutcome; label: string }[] = [
  { value: "as_expected", label: "مطابق انتظار" },
  { value: "different_from_photos", label: "متفاوت با عکس‌ها" },
  { value: "late", label: "با تأخیر" },
  { value: "not_delivered", label: "ارسال نشد" },
  { value: "scam", label: "کلاهبرداری" },
];

const messages: Record<string, string> = {
  invalid_review: "اطلاعات بررسی کامل یا معتبر نیست.",
  review_already_submitted: "برای این فروشگاه قبلاً بررسی ثبت کرده‌اید.",
  review_rate_limit: "در هر ساعت حداکثر ۵ بررسی می‌توانید ثبت کنید.",
  new_account_daily_limit: "حساب‌های تازه در هر روز حداکثر ۲ بررسی می‌توانند ثبت کنند.",
  review_edit_already_pending: "یک پیشنهاد ویرایش برای این بررسی در انتظار تأیید است.",
  review_edit_review_limit: "در ۳۰ روز اخیر به سقف پیشنهاد ویرایش این بررسی رسیده‌اید.",
  review_edit_daily_limit: "به سقف پیشنهاد ویرایش روزانه رسیده‌اید.",
  review_not_editable: "این بررسی قابل ویرایش نیست.",
  review_not_found: "بررسی پیدا نشد.",
  page_not_found: "صفحه‌ی فروشگاه پیدا نشد.",
  forbidden: "اجازه‌ی انجام این کار را ندارید.",
  proof_too_large: "حجم مدرک نباید بیشتر از ۴ مگابایت باشد.",
  proof_request_too_large: "حجم درخواست از حد مجاز بیشتر است.",
  invalid_proof_type: "فقط تصویر JPEG، PNG، WebP یا فایل PDF پذیرفته می‌شود.",
  invalid_proof: "فایل مدرک معتبر نیست.",
};

const fieldLabels: Record<ReviewFormField, string> = {
  rating: "امتیاز باید بین ۱ تا ۵ باشد.",
  outcome: "یکی از نتیجه‌ها را انتخاب کنید.",
  body: "متن بررسی را وارد کنید و حداکثر ۵۰۰۰ نویسه بنویسید.",
  amount: "مبلغ باید عددی بین صفر تا ۴٬۲۹۴٬۹۶۷٬۲۹۵ باشد.",
  purchased_at: "تاریخ خرید معتبر نیست.",
  proof: "فایل مدرک معتبر نیست یا حجم آن بیشتر از ۴ مگابایت است.",
  remove_proof: "درخواست حذف مدرک معتبر نیست.",
};

function isReviewFormField(field: string): field is ReviewFormField {
  return Object.prototype.hasOwnProperty.call(fieldLabels, field);
}

type Props = {
  endpoint: string;
  method: "POST" | "PATCH";
  redirectTo: string;
  cancelHref: string;
  pagePlatform: string;
  pageHandle: string;
  initialValues?: {
    rating: number;
    outcome: ReviewOutcome;
    body: string;
    amount: string;
    purchasedAt: string;
    hasProof: boolean;
    removeProof: boolean;
  };
};

export function ReviewForm({
  endpoint,
  method,
  redirectTo,
  cancelHref,
  pagePlatform,
  pageHandle,
  initialValues,
}: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<ReviewFormField, string>>
  >({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { Accept: "application/json" },
        body: new FormData(event.currentTarget),
      });
      const result: unknown = await response.json();

      if (!response.ok) {
        const code =
          result &&
          typeof result === "object" &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : null;
        const errors: Partial<Record<ReviewFormField, string>> = {};
        if (
          result &&
          typeof result === "object" &&
          "fieldErrors" in result &&
          result.fieldErrors &&
          typeof result.fieldErrors === "object" &&
          !Array.isArray(result.fieldErrors)
        ) {
          for (const [field, value] of Object.entries(result.fieldErrors)) {
            if (isReviewFormField(field) && typeof value === "string") {
              errors[field] = value;
            }
          }
        }
        setFieldErrors(errors);
        setError(
          code
            ? messages[code] ?? "درخواست انجام نشد. دوباره تلاش کنید."
            : "درخواست انجام نشد. دوباره تلاش کنید.",
        );
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("ارتباط برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={pending}
      className="space-y-6 rounded-[28px] border border-line bg-white p-5 shadow-[0_20px_55px_-42px_rgba(23,46,42,0.5)] sm:p-8"
    >
      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-7 text-danger"
        >
          {error}
        </p>
      )}

      <div className="rounded-2xl bg-primary-soft/60 p-4">
        <p className="text-xs font-bold text-primary">صفحه‌ی فروشگاه</p>
        <p className="mt-1 break-all text-lg font-extrabold text-ink">
          {pagePlatform} · <span dir="ltr">@{pageHandle}</span>
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-bold text-ink">امتیاز خرید</legend>
        <div className="flex flex-wrap gap-2" dir="ltr">
          {[1, 2, 3, 4, 5].map((rating) => (
            <label
              key={rating}
              className="cursor-pointer rounded-xl border border-line bg-surface-raised px-4 py-3 text-sm font-bold text-ink has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary"
            >
              <input
                className="sr-only"
                type="radio"
                name="rating"
                value={rating}
                required
                defaultChecked={initialValues?.rating === rating}
              />
              {rating}
            </label>
          ))}
        </div>
        {fieldErrors.rating && (
          <p className="text-xs text-danger">{fieldLabels.rating}</p>
        )}
      </fieldset>

      <div className="space-y-2">
        <label htmlFor="outcome" className="block text-sm font-bold text-ink">
          نتیجه‌ی خرید
        </label>
        <select
          id="outcome"
          name="outcome"
          required
          defaultValue={initialValues?.outcome ?? ""}
          className="min-h-12 w-full rounded-xl border border-line bg-white px-4 text-sm text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
        >
          <option value="" disabled>نتیجه را انتخاب کنید</option>
          {outcomes.map((outcome) => (
            <option key={outcome.value} value={outcome.value}>
              {outcome.label}
            </option>
          ))}
        </select>
        {fieldErrors.outcome && (
          <p className="text-xs text-danger">{fieldLabels.outcome}</p>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor="body" className="block text-sm font-bold text-ink">
          تجربه‌ی خرید شما
        </label>
        <textarea
          id="body"
          name="body"
          required
          maxLength={5000}
          rows={6}
          defaultValue={initialValues?.body ?? ""}
          className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm leading-7 text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
        />
        {fieldErrors.body && (
          <p className="text-xs text-danger">{fieldLabels.body}</p>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="amount" className="block text-sm font-bold text-ink">
            مبلغ خرید به تومان
          </label>
          <input
            id="amount"
            name="amount"
            type="number"
            min="0"
            max="4294967295"
            step="1"
            inputMode="numeric"
            dir="ltr"
            defaultValue={initialValues?.amount ?? ""}
            className="min-h-12 w-full rounded-xl border border-line bg-white px-4 text-left text-sm text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
          {fieldErrors.amount && (
            <p className="text-xs text-danger">{fieldLabels.amount}</p>
          )}
        </div>
        <div className="space-y-2">
          <label
            htmlFor="purchased_at"
            className="block text-sm font-bold text-ink"
          >
            تاریخ خرید
          </label>
          <input
            id="purchased_at"
            name="purchased_at"
            type="date"
            dir="ltr"
            defaultValue={initialValues?.purchasedAt ?? ""}
            className="min-h-12 w-full rounded-xl border border-line bg-white px-4 text-left text-sm text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
          {fieldErrors.purchased_at && (
            <p className="text-xs text-danger">{fieldLabels.purchased_at}</p>
          )}
        </div>
      </div>

      <fieldset className="space-y-2 rounded-2xl border border-dashed border-line p-4">
        <legend className="px-2 text-sm font-bold text-ink">مدرک خرید</legend>
        <input
          type="file"
          name="proof"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          aria-describedby="proof-note"
          className="block w-full text-sm text-muted file:me-3 file:rounded-lg file:border-0 file:bg-surface-raised file:px-3 file:py-2 file:font-semibold"
        />
        <p id="proof-note" className="text-xs leading-6 text-muted">
          تصویر JPEG، PNG، WebP یا PDF تا ۴ مگابایت. مدرک خصوصی است و فقط شما و مدیران می‌توانند آن را ببینند؛ بارگذاری به‌تنهایی امتیاز بررسی را تغییر نمی‌دهد.
        </p>
        {fieldErrors.proof && (
          <p className="text-xs text-danger">{fieldLabels.proof}</p>
        )}
        {initialValues?.hasProof && (
          <>
            <p className="text-xs text-muted">
              مدرک فعلی حفظ می‌شود؛ انتخاب فایل تازه آن را با مدرک پیشنهادی جایگزین می‌کند.
            </p>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                name="remove_proof"
                type="checkbox"
                value="1"
                defaultChecked={initialValues.removeProof}
                className="size-4 rounded border-line accent-primary"
              />
              حذف مدرک فعلی از پیشنهاد ویرایش
            </label>
          </>
        )}
      </fieldset>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <a
          href={cancelHref}
          className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line px-5 text-sm font-bold text-ink transition hover:border-primary/35"
        >
          بازگشت
        </a>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-extrabold text-white transition hover:bg-primary-strong disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "در حال ارسال…" : initialValues ? "ثبت پیشنهاد ویرایش" : "ارسال برای بررسی"}
        </button>
      </div>
    </form>
  );
}
