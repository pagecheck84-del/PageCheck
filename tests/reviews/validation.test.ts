import { describe, expect, it } from "vitest";
import { validateReviewForm } from "@/lib/reviews/validation";

function validFormData(): FormData {
  const formData = new FormData();
  formData.set("rating", "5");
  formData.set("outcome", "as_expected");
  formData.set("body", "سفارش به‌موقع رسید.");
  formData.set("amount", "4294967295");
  formData.set("purchased_at", "2026-10-01");
  return formData;
}

describe("review form validation", () => {
  it("accepts Laravel's valid field boundaries and parses optional values", () => {
    const result = validateReviewForm(validFormData());

    expect(result).toEqual({
      valid: true,
      value: {
        rating: 5,
        outcome: "as_expected",
        body: "سفارش به‌موقع رسید.",
        amount: 4_294_967_295n,
        purchasedAt: new Date("2026-10-01T00:00:00.000Z"),
      },
      removeProof: false,
    });
  });

  it("rejects out-of-range values and invalid dates", () => {
    const formData = validFormData();
    formData.set("rating", "6");
    formData.set("outcome", "unknown");
    formData.set("body", "   ");
    formData.set("amount", "4294967296");
    formData.set("purchased_at", "2026-02-30");

    const result = validateReviewForm(formData);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(Object.keys(result.errors).sort()).toEqual(
        ["amount", "body", "outcome", "purchased_at", "rating"].sort(),
      );
    }
  });

  it("keeps proof upload unavailable while accepting a proof removal proposal", () => {
    const formData = validFormData();
    formData.set("remove_proof", "1");
    const removal = validateReviewForm(formData);
    expect(removal.valid && removal.removeProof).toBe(true);

    const uploaded = validFormData();
    uploaded.set("proof", new Blob(["proof"]), "receipt.png");
    const uploadResult = validateReviewForm(uploaded);
    expect(uploadResult.valid).toBe(false);
    if (!uploadResult.valid) {
      expect(uploadResult.errors.proof).toBe("upload_unavailable");
    }
  });
});
