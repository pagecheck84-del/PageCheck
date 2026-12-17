-- CreateTable
CREATE TABLE "review_submission_events" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "page_id" INTEGER NOT NULL,
    "review_id" INTEGER NOT NULL,
    "event_type" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_submission_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "review_submission_events_user_id_created_at_index" ON "review_submission_events"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "review_submission_events_review_id_created_at_index" ON "review_submission_events"("review_id", "created_at");

-- AddForeignKey
ALTER TABLE "review_submission_events" ADD CONSTRAINT "review_submission_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_submission_events" ADD CONSTRAINT "review_submission_events_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_submission_events" ADD CONSTRAINT "review_submission_events_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
