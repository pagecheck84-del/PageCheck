DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "reports"
        WHERE "status" = 'open'
        GROUP BY "review_id", "user_id"
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Cannot add one-open-report-per-reporter constraint: duplicate open reports exist';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "review_votes" WHERE "value" NOT IN (-1, 1)
    ) OR EXISTS (
        SELECT 1 FROM "review_reply_votes" WHERE "value" NOT IN (-1, 1)
    ) THEN
        RAISE EXCEPTION 'Cannot add vote value constraints: invalid vote values exist';
    END IF;
END $$;

ALTER TABLE "reviews"
    ADD COLUMN "risk_scoring_version" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "risk_assessed_at" TIMESTAMP(3);

ALTER TABLE "review_revisions"
    ADD COLUMN "risk_score" SMALLINT,
    ADD COLUMN "risk_reason_codes" JSONB,
    ADD COLUMN "risk_scoring_version" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "risk_assessed_at" TIMESTAMP(3);

ALTER TABLE "reports"
    ADD COLUMN "reason_code" VARCHAR(32);

CREATE INDEX "reports_review_id_created_at_index"
    ON "reports"("review_id", "created_at");

CREATE INDEX "reports_user_id_created_at_index"
    ON "reports"("user_id", "created_at");

CREATE UNIQUE INDEX "reports_one_open_per_reporter_review_unique"
    ON "reports"("review_id", "user_id")
    WHERE "status" = 'open';

ALTER TABLE "review_votes"
    ADD CONSTRAINT "review_votes_value_check" CHECK ("value" IN (-1, 1));

ALTER TABLE "review_reply_votes"
    ADD CONSTRAINT "review_reply_votes_value_check" CHECK ("value" IN (-1, 1));
