export const RISK_SCORING_VERSION = 1;

export const RISK_WEIGHTS = {
  young_account: 15,
  page_burst: 45,
  new_account_burst: 45,
  severe_unverified_proof: 50,
  rating_outcome_mismatch: 25,
  near_duplicate: 35,
  links_or_contact: 20,
  insulting_language: 25,
  short_severe_review: 15,
  rapid_account_reviews: 60,
  extreme_rating_pattern: 30,
  shared_young_ip: 30,
} as const;

export type RiskReasonCode = keyof typeof RISK_WEIGHTS;
export type RiskReviewStatus = "pending" | "published" | "hidden";

export const RISK_REASON_LABELS: Record<RiskReasonCode, string> = {
  young_account: "حساب تازه",
  page_burst: "افزایش ناگهانی بررسی‌های صفحه",
  new_account_burst: "افزایش بررسی از حساب‌های بسیار تازه",
  severe_unverified_proof: "پیامد شدید بدون مدرک تأییدشده",
  rating_outcome_mismatch: "ناسازگاری امتیاز و نتیجه",
  near_duplicate: "متن بسیار مشابه بررسی کاربر دیگر",
  links_or_contact: "پیوند یا اطلاعات تماس در متن",
  insulting_language: "واژه توهین‌آمیز",
  short_severe_review: "متن کوتاه برای پیامد شدید",
  rapid_account_reviews: "ثبت چند بررسی در زمان کوتاه",
  extreme_rating_pattern: "الگوی امتیازدهی یکسان و حدی",
  shared_young_ip: "نشانی شبکه مشترک میان حساب‌های تازه",
};

export type RiskReviewRecord = {
  id: number;
  userId: number;
  pageId: number;
  rating: number;
  outcome: string;
  body: string;
  status: RiskReviewStatus;
  createdAt: Date | null;
  userCreatedAt: Date | null;
  proofVerifiedAt: Date | null;
  scoreApprovedAt: Date | null;
};

export type RiskSubject = RiskReviewRecord & {
  assessmentAt: Date;
  heldFromScore: boolean;
};

export type RiskAssessment = {
  score: number;
  reasonCodes: RiskReasonCode[];
  status: RiskReviewStatus;
  heldFromScore: boolean;
  scoreHoldReasons: string[];
  state: "published" | "held" | "quarantined" | "hidden";
};

export function riskDisposition(
  score: number,
  approvedForScore: boolean,
  currentStatus: RiskReviewStatus,
  existingHeldFromScore: boolean,
): Pick<RiskAssessment, "status" | "heldFromScore" | "state"> {
  const heldFromScore = !approvedForScore && score >= 30;
  const status =
    currentStatus === "hidden"
      ? "hidden"
      : !approvedForScore && score >= 60
        ? "pending"
        : "published";

  return {
    status,
    heldFromScore:
      currentStatus === "hidden" ? existingHeldFromScore : heldFromScore,
    state:
      status === "hidden"
        ? "hidden"
        : status === "pending"
          ? "quarantined"
          : heldFromScore
            ? "held"
            : "published",
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const severeOutcomes = new Set(["scam", "not_delivered"]);
const insults = ["احمق", "بی‌شعور", "نادان"];

function isWithin(
  record: RiskReviewRecord,
  startAt: Date,
  endAt: Date,
): boolean {
  return (
    record.createdAt !== null &&
    record.createdAt >= startAt &&
    record.createdAt <= endAt
  );
}

function accountWasNewAt(record: RiskReviewRecord, ageMs: number): boolean {
  return (
    record.userCreatedAt !== null &&
    record.createdAt !== null &&
    record.userCreatedAt.getTime() > record.createdAt.getTime() - ageMs
  );
}

export function normalizePersianText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[يى]/gu, "ی")
    .replace(/[ك]/gu, "ک")
    .replace(/[ۀة]/gu, "ه")
    .replace(/[۰-۹]/gu, (digit) =>
      String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)),
    )
    .replace(/[٠-٩]/gu, (digit) =>
      String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)),
    )
    .replace(/\u200c/gu, " ");
}

export function normalizeReviewBody(value: string): string {
  return normalizePersianText(value)
    .replace(/[\p{P}\p{N}]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function commonCharacterCount(left: string[], right: string[]): number {
  if (left.length === 0 || right.length === 0) {
    return 0;
  }

  let previous = new Array<number>(right.length + 1).fill(0);
  let longest = 0;
  let leftStart = 0;
  let rightStart = 0;

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = new Array<number>(right.length + 1).fill(0);
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      if (left[leftIndex - 1] !== right[rightIndex - 1]) {
        continue;
      }

      current[rightIndex] = previous[rightIndex - 1] + 1;
      if (current[rightIndex] > longest) {
        longest = current[rightIndex];
        leftStart = leftIndex - longest;
        rightStart = rightIndex - longest;
      }
    }
    previous = current;
  }

  if (longest === 0) {
    return 0;
  }

  return (
    longest +
    commonCharacterCount(left.slice(0, leftStart), right.slice(0, rightStart)) +
    commonCharacterCount(
      left.slice(leftStart + longest),
      right.slice(rightStart + longest),
    )
  );
}

export function similarTextPercent(left: string, right: string): number {
  const leftChars = Array.from(left);
  const rightChars = Array.from(right);
  if (leftChars.length + rightChars.length === 0) {
    return 0;
  }

  return (
    (200 * commonCharacterCount(leftChars, rightChars)) /
    (leftChars.length + rightChars.length)
  );
}

function hasLinksOrContact(body: string): boolean {
  const normalizedDigits = normalizePersianText(body);
  return (
    /(?:https?:\/\/|www\.)[^\s]+/iu.test(body) ||
    /(?<![\p{L}\p{N}])[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?:\/[^\s]*)?/u.test(
      body,
    ) ||
    /(?<![\p{L}\p{N}_])@[\p{L}\p{N}_.]{2,}/u.test(body) ||
    /(?<!\d)(?:\+?98|0)?9\d{9}(?!\d)/u.test(normalizedDigits)
  );
}

function hasInsult(body: string): boolean {
  const normalized = normalizePersianText(body);
  return insults.some((rawWord) => {
    const word = normalizePersianText(rawWord);
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    return new RegExp(
      `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,
      "u",
    ).test(normalized);
  });
}

export function evaluateReviewRisk(
  subject: RiskSubject,
  records: RiskReviewRecord[],
): RiskAssessment {
  const asOf = subject.assessmentAt;
  const activeAtAssessment = records.filter(
    (record) =>
      record.status !== "hidden" &&
      (record.createdAt === null || record.createdAt <= asOf),
  );
  const reasons: RiskReasonCode[] = [];
  const add = (code: RiskReasonCode, applies: boolean) => {
    if (applies && !reasons.includes(code)) {
      reasons.push(code);
    }
  };
  const subjectIsNew =
    subject.userCreatedAt !== null &&
    subject.userCreatedAt.getTime() > asOf.getTime() - 3 * DAY_MS;
  const pageReviewsInDay = activeAtAssessment.filter(
    (record) =>
      record.pageId === subject.pageId &&
      isWithin(record, new Date(asOf.getTime() - DAY_MS), asOf),
  );
  const newAccountsInPageBurst = pageReviewsInDay.filter((record) =>
    accountWasNewAt(record, DAY_MS),
  );
  const userReviewsInTenMinutes = activeAtAssessment.filter(
    (record) =>
      record.userId === subject.userId &&
      isWithin(record, new Date(asOf.getTime() - 10 * 60 * 1000), asOf),
  );
  const allUserReviews = activeAtAssessment.filter(
    (record) => record.userId === subject.userId,
  );
  const normalizedBody = normalizeReviewBody(subject.body);
  const duplicateCandidates = activeAtAssessment.filter(
    (record) =>
      record.userId !== subject.userId &&
      record.createdAt !== null &&
      record.createdAt >= new Date(asOf.getTime() - 30 * DAY_MS),
  );
  const hasNearDuplicate =
    Array.from(normalizedBody).length >= 30 &&
    duplicateCandidates.some((candidate) => {
      const other = normalizeReviewBody(candidate.body);
      return (
        Array.from(other).length >= 30 &&
        similarTextPercent(normalizedBody, other) >= 90
      );
    });
  const distinctRatings = new Set(allUserReviews.map((review) => review.rating));
  const severe = severeOutcomes.has(subject.outcome);
  const approvedForScore = subject.scoreApprovedAt !== null;

  add("young_account", subjectIsNew);
  add(
    "severe_unverified_proof",
    severe && subject.proofVerifiedAt === null && !approvedForScore,
  );
  add("page_burst", pageReviewsInDay.length >= 5);
  add("new_account_burst", newAccountsInPageBurst.length >= 3);
  add(
    "rating_outcome_mismatch",
    (subject.rating === 5 && severe) ||
      (subject.rating === 1 && subject.outcome === "as_expected"),
  );
  add("near_duplicate", hasNearDuplicate);
  add("links_or_contact", hasLinksOrContact(subject.body));
  add("insulting_language", hasInsult(subject.body));
  add(
    "short_severe_review",
    severe && Array.from(subject.body.trim()).length < 80,
  );
  add(
    "rapid_account_reviews",
    userReviewsInTenMinutes.length >= 3 &&
      new Set(userReviewsInTenMinutes.map((review) => review.pageId)).size >= 3,
  );
  add(
    "extreme_rating_pattern",
    allUserReviews.length >= 3 &&
      distinctRatings.size === 1 &&
      (distinctRatings.has(1) || distinctRatings.has(5)),
  );
  add("shared_young_ip", false);

  const score = reasons.reduce((total, code) => total + RISK_WEIGHTS[code], 0);
  const disposition = riskDisposition(
    score,
    approvedForScore,
    subject.status,
    subject.heldFromScore,
  );
  const scoreHoldReasons: string[] = reasons.filter(
    (reason) => reason === "page_burst" || reason === "new_account_burst",
  );
  if (
    subjectIsNew &&
    reasons.includes("severe_unverified_proof") &&
    !scoreHoldReasons.includes("new_account_severe")
  ) {
    scoreHoldReasons.push("new_account_severe");
  }

  return {
    score,
    reasonCodes: reasons,
    ...disposition,
    scoreHoldReasons,
  };
}
