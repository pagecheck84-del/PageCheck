import {
  ReportStatus,
  ReviewOutcome,
  ReviewRevisionStatus,
  ReviewStatus,
  SupportTicketStatus,
  UserRole,
} from "@prisma/client";

const userRoles: Record<UserRole, string> = {
  [UserRole.buyer]: "خریدار",
  [UserRole.seller]: "فروشنده",
  [UserRole.admin]: "مدیر",
};

const reviewStatuses: Record<ReviewStatus, string> = {
  [ReviewStatus.pending]: "در انتظار بررسی",
  [ReviewStatus.published]: "منتشرشده",
  [ReviewStatus.hidden]: "پنهان‌شده",
};

const reviewOutcomes: Record<ReviewOutcome, string> = {
  [ReviewOutcome.as_expected]: "مطابق انتظار",
  [ReviewOutcome.different_from_photos]: "متفاوت با عکس‌ها",
  [ReviewOutcome.late]: "با تأخیر",
  [ReviewOutcome.not_delivered]: "ارسال نشد",
  [ReviewOutcome.scam]: "کلاهبرداری",
};

const revisionStatuses: Record<ReviewRevisionStatus, string> = {
  [ReviewRevisionStatus.pending]: "در انتظار بررسی",
  [ReviewRevisionStatus.approved]: "تأییدشده",
  [ReviewRevisionStatus.rejected]: "ردشده",
};

const reportStatuses: Record<ReportStatus, string> = {
  [ReportStatus.open]: "باز",
  [ReportStatus.resolved]: "بررسی و رسیدگی‌شده",
  [ReportStatus.dismissed]: "ردشده",
};

const supportStatuses: Record<SupportTicketStatus, string> = {
  [SupportTicketStatus.open]: "باز",
  [SupportTicketStatus.answered]: "پاسخ داده‌شده",
  [SupportTicketStatus.closed]: "بسته",
};

const claimStatuses: Record<string, string> = {
  unclaimed: "بدون مالک تأییدشده",
  pending: "در انتظار بررسی",
  approved: "تأییدشده",
  rejected: "ردشده",
  revoked: "لغوشده",
};

const proofStates: Record<string, string> = {
  pending: "در انتظار بررسی",
  verified: "تأییدشده",
  rejected: "تأییدنشد",
};

const actions: Record<string, string> = {
  user_banned: "مسدودکردن کاربر",
  user_unbanned: "رفع مسدودی کاربر",
  claim_approved: "تأیید مالکیت صفحه",
  claim_rejected: "رد درخواست مالکیت",
  claim_revoked: "لغو مالکیت صفحه",
  page_handle_updated: "ویرایش شناسه‌ی صفحه",
  review_hidden: "پنهان‌کردن بررسی",
  review_restored: "بازگردانی بررسی",
  review_score_approved: "تأیید بررسی برای امتیاز",
  review_proof_verified: "تأیید مدرک خرید",
  review_revision_approved: "تأیید ویرایش بررسی",
  review_revision_rejected: "رد ویرایش بررسی",
  review_suspicious_votes_flagged: "علامت‌گذاری رأی‌های مشکوک",
  review_risk_state_changed: "تغییر وضعیت ارزیابی ریسک",
  report_resolved: "رسیدگی به گزارش",
  report_dismissed: "رد گزارش",
  reply_hidden: "پنهان‌کردن پاسخ فروشنده",
  reply_restored: "بازگردانی پاسخ فروشنده",
};

const targetTypes: Record<string, string> = {
  user: "کاربر",
  page: "صفحه",
  review: "بررسی",
  revision: "ویرایش بررسی",
  reply: "پاسخ",
  report: "گزارش",
  claim: "ادعای مالکیت",
  support_ticket: "درخواست پشتیبانی",
};

const reportReasons: Record<string, string> = {
  fake_or_coordinated: "گزارش جعلی یا هماهنگ",
  duplicate_or_spam: "گزارش تکراری یا هرزنامه",
  abusive_or_private: "محتوای توهین‌آمیز یا اطلاعات خصوصی",
  other: "دلیل دیگر",
};

export const adminActionOptions = Object.keys(actions);
export const adminTargetOptions = Object.keys(targetTypes);

export function userRoleLabel(role: UserRole): string {
  return userRoles[role];
}

export function reviewStatusLabel(status: ReviewStatus): string {
  return reviewStatuses[status];
}

export function reviewOutcomeLabel(outcome: ReviewOutcome): string {
  return reviewOutcomes[outcome];
}

export function revisionStatusLabel(status: ReviewRevisionStatus): string {
  return revisionStatuses[status];
}

export function reportStatusLabel(status: ReportStatus): string {
  return reportStatuses[status];
}

export function supportStatusLabel(status: SupportTicketStatus): string {
  return supportStatuses[status];
}

export function claimStatusLabel(status: string | null | undefined): string {
  return status ? (claimStatuses[status] ?? "وضعیت نامشخص") : "ندارد";
}

export function proofStateLabel(state: string): string {
  return proofStates[state] ?? "وضعیت نامشخص";
}

export function adminActionLabel(action: string): string {
  return actions[action] ?? "اقدام مدیریتی";
}

export function adminTargetLabel(targetType: string): string {
  return targetTypes[targetType] ?? "مورد";
}

export function reportReasonLabel(reason: string | null): string {
  return reason ? (reportReasons[reason] ?? "دلیل دیگر") : "بدون دسته‌بندی";
}
