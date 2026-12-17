import { ReviewOutcome } from "@prisma/client";

export type ReviewFormField =
  | "rating"
  | "outcome"
  | "body"
  | "amount"
  | "purchased_at"
  | "proof"
  | "remove_proof";

export type ReviewFormErrors = Partial<Record<ReviewFormField, string>>;

export type ReviewInput = {
  rating: number;
  outcome: ReviewOutcome;
  body: string;
  amount: bigint | null;
  purchasedAt: Date | null;
};

export type ReviewFormValidation =
  | {
      valid: true;
      value: ReviewInput;
      removeProof: boolean;
      proofFile: File | null;
    }
  | { valid: false; errors: ReviewFormErrors };

const MAX_AMOUNT = 4_294_967_295;
const MAX_BODY_LENGTH = 5_000;

function isReviewOutcome(value: string): value is ReviewOutcome {
  return Object.values(ReviewOutcome).some((outcome) => outcome === value);
}

export function validateReviewForm(formData: FormData): ReviewFormValidation {
  const errors: ReviewFormErrors = {};
  const ratingValue = formData.get("rating");
  const ratingText = typeof ratingValue === "string" ? ratingValue : "";
  const rating = Number(ratingText);
  if (
    (ratingValue !== null && typeof ratingValue !== "string") ||
    !/^[1-5]$/.test(ratingText) ||
    !Number.isInteger(rating)
  ) {
    errors.rating = "invalid_rating";
  }

  const outcomeValue = formData.get("outcome");
  const outcomeText = typeof outcomeValue === "string" ? outcomeValue : "";
  if (
    (outcomeValue !== null && typeof outcomeValue !== "string") ||
    !isReviewOutcome(outcomeText)
  ) {
    errors.outcome = "invalid_outcome";
  }

  const bodyValue = formData.get("body");
  const body = typeof bodyValue === "string" ? bodyValue.trim() : "";
  if ((bodyValue !== null && typeof bodyValue !== "string") || !body) {
    errors.body = "required";
  } else if (Array.from(body).length > MAX_BODY_LENGTH) {
    errors.body = "too_long";
  }

  const amountValue = formData.get("amount");
  const amountText = typeof amountValue === "string" ? amountValue.trim() : "";
  let amount: bigint | null = null;
  if (amountValue !== null && typeof amountValue !== "string") {
    errors.amount = "invalid_amount";
  } else if (amountText !== "") {
    if (!/^\d+$/.test(amountText) || Number(amountText) > MAX_AMOUNT) {
      errors.amount = "invalid_amount";
    } else {
      amount = BigInt(amountText);
    }
  }

  const purchasedAtValue = formData.get("purchased_at");
  const purchasedAtText =
    typeof purchasedAtValue === "string" ? purchasedAtValue.trim() : "";
  let purchasedAt: Date | null = null;
  if (
    purchasedAtValue !== null &&
    typeof purchasedAtValue !== "string"
  ) {
    errors.purchased_at = "invalid_date";
  } else if (purchasedAtText !== "") {
    const parsedDate = new Date(`${purchasedAtText}T00:00:00.000Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(purchasedAtText) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== purchasedAtText
    ) {
      errors.purchased_at = "invalid_date";
    } else {
      purchasedAt = parsedDate;
    }
  }

  const proofValue = formData.get("proof");
  let proofFile: File | null = null;
  if (proofValue instanceof File) {
    if (proofValue.size > 0) {
      proofFile = proofValue;
    }
  } else if (proofValue !== null && proofValue !== "") {
    errors.proof = "invalid_file";
  }

  const removeProofValue = formData.get("remove_proof");
  const removeProof =
    removeProofValue === "1" ||
    removeProofValue === "on" ||
    removeProofValue === "true";
  if (
    removeProofValue !== null &&
    typeof removeProofValue !== "string"
  ) {
    errors.remove_proof = "invalid_boolean";
  }

  if (
    Object.keys(errors).length > 0 ||
    !isReviewOutcome(outcomeText)
  ) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: { rating, outcome: outcomeText, body, amount, purchasedAt },
    removeProof,
    proofFile,
  };
}
