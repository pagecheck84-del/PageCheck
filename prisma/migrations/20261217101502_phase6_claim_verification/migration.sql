ALTER TABLE "page_claims"
    ADD COLUMN "verification_code" VARCHAR(24),
    ADD COLUMN "verification_code_expires_at" TIMESTAMP(3),
    ADD COLUMN "verification_code_used_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "page_claims_one_active_platform_handle_unique"
    ON "page_claims"("platform", "handle_key")
    WHERE "status" IN ('pending', 'approved');
