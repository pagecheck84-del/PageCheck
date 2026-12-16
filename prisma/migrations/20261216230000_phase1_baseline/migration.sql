-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('buyer', 'seller', 'admin');

-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('instagram', 'telegram', 'basalam');

-- CreateEnum
CREATE TYPE "ReviewOutcome" AS ENUM ('as_expected', 'different_from_photos', 'late', 'not_delivered', 'scam');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('pending', 'published', 'hidden');

-- CreateEnum
CREATE TYPE "ReviewRevisionStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('open', 'resolved', 'dismissed');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('open', 'answered', 'closed');

-- CreateEnum
CREATE TYPE "SupportTicketCategory" AS ENUM ('general', 'report_problem', 'claim_help', 'account', 'other');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "email_verified_at" TIMESTAMP(3),
    "password" VARCHAR(255) NOT NULL,
    "remember_token" VARCHAR(100),
    "role" "UserRole" NOT NULL DEFAULT 'buyer',
    "banned_at" TIMESTAMP(3),
    "ban_reason" TEXT,
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pages" (
    "id" SERIAL NOT NULL,
    "platform" "Platform" NOT NULL,
    "handle" VARCHAR(255) NOT NULL,
    "handle_key" VARCHAR(255) NOT NULL,
    "category" VARCHAR(255),
    "claimed_by" INTEGER,
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_claims" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "platform" "Platform" NOT NULL,
    "handle" VARCHAR(255) NOT NULL,
    "handle_key" VARCHAR(255) NOT NULL,
    "status" VARCHAR(255) NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "page_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "page_id" INTEGER NOT NULL,
    "rating" SMALLINT NOT NULL,
    "outcome" "ReviewOutcome" NOT NULL,
    "body" TEXT NOT NULL,
    "amount" BIGINT,
    "purchased_at" DATE,
    "proof_path" VARCHAR(255),
    "status" "ReviewStatus" NOT NULL DEFAULT 'published',
    "hidden_reason" VARCHAR(255),
    "score_weight" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "reviewer_is_new_account" BOOLEAN NOT NULL DEFAULT false,
    "held_from_score" BOOLEAN NOT NULL DEFAULT false,
    "score_hold_reasons" JSONB,
    "proof_verified_at" TIMESTAMP(3),
    "score_approved_at" TIMESTAMP(3),
    "edited_at" TIMESTAMP(3),
    "suspicious_votes_flagged_at" TIMESTAMP(3),
    "risk_score" SMALLINT NOT NULL DEFAULT 0,
    "risk_reason_codes" JSONB,
    "risk_ip_hash" VARCHAR(64),
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_revisions" (
    "id" SERIAL NOT NULL,
    "review_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "pending_review_id" INTEGER,
    "before_snapshot" JSONB NOT NULL,
    "proposed_snapshot" JSONB NOT NULL,
    "status" "ReviewRevisionStatus" NOT NULL DEFAULT 'pending',
    "admin_id" INTEGER,
    "admin_note" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "review_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_votes" (
    "id" SERIAL NOT NULL,
    "review_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "value" SMALLINT NOT NULL,
    "voter_is_new_account" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "review_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_replies" (
    "id" SERIAL NOT NULL,
    "review_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "status" VARCHAR(255) NOT NULL DEFAULT 'published',
    "hidden_reason" TEXT,
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "review_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_reply_votes" (
    "id" SERIAL NOT NULL,
    "review_reply_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "value" SMALLINT NOT NULL,
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "review_reply_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" SERIAL NOT NULL,
    "review_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "reason" VARCHAR(255) NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'open',
    "admin_note" TEXT,
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "subject" VARCHAR(120) NOT NULL,
    "category" "SupportTicketCategory" NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'open',
    "review_id" INTEGER,
    "page_id" INTEGER,
    "claim_id" INTEGER,
    "last_message_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_messages" (
    "id" SERIAL NOT NULL,
    "ticket_id" INTEGER NOT NULL,
    "sender_id" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "is_admin" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_actions" (
    "id" SERIAL NOT NULL,
    "admin_id" INTEGER,
    "action" VARCHAR(255) NOT NULL,
    "target_type" VARCHAR(255) NOT NULL,
    "target_id" INTEGER NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "email" VARCHAR(255) NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3),

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" VARCHAR(255) NOT NULL,
    "user_id" INTEGER,
    "ip_address" VARCHAR(45),
    "user_agent" TEXT,
    "payload" TEXT NOT NULL,
    "last_activity" INTEGER NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "pages_handle_key_idx" ON "pages"("handle_key");

-- CreateIndex
CREATE UNIQUE INDEX "pages_platform_handle_key_key" ON "pages"("platform", "handle_key");

-- CreateIndex
CREATE INDEX "page_claims_platform_handle_key_status_index" ON "page_claims"("platform", "handle_key", "status");

-- CreateIndex
CREATE INDEX "reviews_page_id_status_index" ON "reviews"("page_id", "status");

-- CreateIndex
CREATE INDEX "reviews_page_id_created_at_index" ON "reviews"("page_id", "created_at");

-- CreateIndex
CREATE INDEX "reviews_user_id_created_at_index" ON "reviews"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "reviews_risk_ip_hash_index" ON "reviews"("risk_ip_hash");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_user_id_page_id_key" ON "reviews"("user_id", "page_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_revisions_pending_review_id_key" ON "review_revisions"("pending_review_id");

-- CreateIndex
CREATE INDEX "review_revisions_review_id_status_created_at_index" ON "review_revisions"("review_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "review_revisions_review_id_user_id_created_at_index" ON "review_revisions"("review_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "review_revisions_user_id_created_at_index" ON "review_revisions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "review_revisions_status_created_at_index" ON "review_revisions"("status", "created_at");

-- CreateIndex
CREATE INDEX "review_votes_review_id_value_updated_at_index" ON "review_votes"("review_id", "value", "updated_at");

-- CreateIndex
CREATE INDEX "review_votes_review_id_voter_is_new_account_index" ON "review_votes"("review_id", "voter_is_new_account");

-- CreateIndex
CREATE UNIQUE INDEX "review_votes_review_id_user_id_key" ON "review_votes"("review_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_replies_review_id_key" ON "review_replies"("review_id");

-- CreateIndex
CREATE INDEX "review_reply_votes_reply_id_value_index" ON "review_reply_votes"("review_reply_id", "value");

-- CreateIndex
CREATE UNIQUE INDEX "review_reply_votes_review_reply_id_user_id_key" ON "review_reply_votes"("review_reply_id", "user_id");

-- CreateIndex
CREATE INDEX "support_tickets_status_last_message_at_index" ON "support_tickets"("status", "last_message_at");

-- CreateIndex
CREATE INDEX "support_tickets_user_id_last_message_at_index" ON "support_tickets"("user_id", "last_message_at");

-- CreateIndex
CREATE INDEX "support_messages_ticket_id_created_at_index" ON "support_messages"("ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "support_messages_ticket_id_is_admin_read_at_index" ON "support_messages"("ticket_id", "is_admin", "read_at");

-- CreateIndex
CREATE INDEX "admin_actions_target_type_target_id_created_at_index" ON "admin_actions"("target_type", "target_id", "created_at");

-- CreateIndex
CREATE INDEX "admin_actions_action_created_at_index" ON "admin_actions"("action", "created_at");

-- CreateIndex
CREATE INDEX "sessions_user_id_index" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_last_activity_index" ON "sessions"("last_activity");

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_claimed_by_fkey" FOREIGN KEY ("claimed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "page_claims" ADD CONSTRAINT "page_claims_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_revisions" ADD CONSTRAINT "review_revisions_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_revisions" ADD CONSTRAINT "review_revisions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_revisions" ADD CONSTRAINT "review_revisions_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_votes" ADD CONSTRAINT "review_votes_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_votes" ADD CONSTRAINT "review_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_replies" ADD CONSTRAINT "review_replies_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_replies" ADD CONSTRAINT "review_replies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_reply_votes" ADD CONSTRAINT "review_reply_votes_review_reply_id_fkey" FOREIGN KEY ("review_reply_id") REFERENCES "review_replies"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "review_reply_votes" ADD CONSTRAINT "review_reply_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "page_claims"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- Match Laravel's review amount validation: 0 through 4294967295.
ALTER TABLE "reviews"
ADD CONSTRAINT "reviews_amount_range_check"
CHECK ("amount" IS NULL OR ("amount" >= 0 AND "amount" <= 4294967295));

