import { randomUUID } from "node:crypto";
import {
  Platform,
  ReportStatus,
  ReviewOutcome,
  ReviewRevisionStatus,
  ReviewStatus,
  UserRole,
} from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { POST as moderateReview } from "@/app/api/admin/reviews/[reviewId]/moderate/route";
import { POST as moderateReport } from "@/app/api/admin/reports/[reportId]/route";
import { POST as moderateRevision } from "@/app/api/admin/revisions/[revisionId]/route";
import { POST as reactToReply } from "@/app/api/review-replies/[replyId]/reaction/route";
import { POST as reportReview } from "@/app/api/reviews/[reviewId]/reports/route";
import {
  DELETE as removeReviewVote,
  POST as voteOnReview,
} from "@/app/api/reviews/[reviewId]/vote/route";
import { POST as submitReview } from "@/app/api/pages/[pageId]/reviews/route";
import { rescorePendingReviews } from "@/features/risk/rescore-pending";
import { createSession } from "@/lib/auth/session";
import { clearRateLimit } from "@/lib/auth/rate-limit";
import { prisma } from "@/lib/db";

const enabled = process.env.RUN_ANTIFRAUD_DB_INTEGRATION === "1";
const suffix = randomUUID().replaceAll("-", "").slice(0, 14);
const emailPrefix = `pagecheck-phase5-${suffix}-`;
const userIds: number[] = [];
const pageIds: number[] = [];
let pageCounter = 0;
let userCounter = 0;

async function createUser(
  role: UserRole = UserRole.buyer,
  createdAt = new Date(Date.now() - 5 * 86_400_000),
  bannedAt: Date | null = null,
) {
  const ordinal = userCounter++;
  const user = await prisma.user.create({
    data: {
      name: `Phase 5 ${ordinal}`,
      email: `${emailPrefix}${String(ordinal).padStart(2, "0")}@example.test`,
      password: "unused",
      role,
      createdAt,
      updatedAt: createdAt,
      bannedAt,
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user;
}

async function createTestPage(claimedBy: number | null = null) {
  const handle = `Phase5${suffix}${String(pageCounter++).padStart(2, "0")}`;
  const page = await prisma.page.create({
    data: {
      platform: Platform.instagram,
      handle,
      handleKey: handle.toLowerCase(),
      claimedBy,
    },
    select: { id: true },
  });
  pageIds.push(page.id);
  return page;
}

async function createSeedReview(
  userId: number,
  pageId: number,
  status: ReviewStatus = ReviewStatus.published,
  createdAt = new Date(),
  overrides: {
    rating?: number;
    outcome?: ReviewOutcome;
    body?: string;
    heldFromScore?: boolean;
    scoreApprovedAt?: Date | null;
    hiddenReason?: string | null;
  } = {},
) {
  return prisma.review.create({
    data: {
      userId,
      pageId,
      rating: overrides.rating ?? 4,
      outcome: overrides.outcome ?? ReviewOutcome.different_from_photos,
      body: overrides.body ?? `محتوای تست ${suffix} برای بررسی ${pageCounter}`,
      status,
      heldFromScore: overrides.heldFromScore ?? false,
      scoreApprovedAt: overrides.scoreApprovedAt ?? null,
      hiddenReason: overrides.hiddenReason ?? null,
      createdAt,
      updatedAt: createdAt,
    },
    select: { id: true },
  });
}

async function sessionFor(userId: number, restricted = false) {
  return createSession(
    userId,
    restricted,
    new Request("https://pagecheck.test"),
    prisma,
  );
}

function formRequest(
  path: string,
  token: string,
  method: string,
  fields: Record<string, string> = {},
  origin = "https://pagecheck.test",
) {
  const body =
    method === "GET" || method === "DELETE"
      ? undefined
      : new URLSearchParams(fields);
  return new Request(`https://pagecheck.test${path}`, {
    method,
    headers: {
      Accept: "application/json",
      cookie: `pagecheck_session=${token}`,
      ...(origin ? { origin } : {}),
      ...(body
        ? { "content-type": "application/x-www-form-urlencoded" }
        : {}),
    },
    body,
  });
}

function reviewForm(body: string) {
  const formData = new FormData();
  formData.set("rating", "5");
  formData.set("outcome", ReviewOutcome.not_delivered);
  formData.set("body", body);
  formData.set("amount", "0");
  formData.set("purchased_at", "");
  return formData;
}

function reportFields() {
  return { reason_code: "fake_or_coordinated", details: "" };
}

describe.skipIf(!enabled)("Phase 5 anti-fraud workflows on a disposable Neon branch", () => {
  afterAll(async () => {
    for (const userId of userIds) {
      await Promise.all([
        clearRateLimit("review-votes", String(userId), prisma),
        clearRateLimit("reply-reactions", String(userId), prisma),
        clearRateLimit("review-reports", String(userId), prisma),
      ]);
    }
    await prisma.page.deleteMany({ where: { id: { in: pageIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }, 90_000);

  it("scores a submission before it can become public", async () => {
    const buyer = await createUser(
      UserRole.buyer,
      new Date(Date.now() - 2 * 86_400_000),
    );
    const page = await createTestPage();
    const session = await sessionFor(buyer.id);
    const body =
      "این خرید به دستم نرسید و فروشگاه هیچ پاسخی به پیام‌های من نداد. ".repeat(3);

    const response = await submitReview(
      new Request(`https://pagecheck.test/api/pages/${page.id}/reviews`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          cookie: `pagecheck_session=${session.token}`,
          origin: "https://pagecheck.test",
        },
        body: reviewForm(body),
      }),
      { params: Promise.resolve({ pageId: String(page.id) }) },
    );
    expect(response.status).toBe(201);

    const review = await prisma.review.findUniqueOrThrow({
      where: {
        reviews_user_id_page_id_unique: { userId: buyer.id, pageId: page.id },
      },
    });
    expect(review.status).toBe(ReviewStatus.pending);
    expect(review.riskScore).toBe(90);
    expect(review.riskReasonCodes).toEqual(
      expect.arrayContaining([
        "young_account",
        "severe_unverified_proof",
        "rating_outcome_mismatch",
      ]),
    );
    expect(review.riskScoringVersion).toBe(1);
    expect(review.scoreWeight.toNumber()).toBe(0.25);
  }, 90_000);

  it("enforces buyer vote eligibility, the 3-day cohort, sample floor, and sticky alerts", async () => {
    const author = await createUser();
    const page = await createTestPage();
    const review = await createSeedReview(author.id, page.id);
    const voters = await Promise.all([
      createUser(UserRole.buyer, new Date(Date.now() - 2 * 86_400_000)),
      createUser(UserRole.buyer, new Date(Date.now() - 2 * 86_400_000)),
      createUser(UserRole.buyer, new Date(Date.now() - 2 * 86_400_000)),
      createUser(),
      createUser(),
    ]);

    for (const [index, voter] of voters.entries()) {
      const session = await sessionFor(voter.id);
      const response = await voteOnReview(
        formRequest(
          `/api/reviews/${review.id}/vote`,
          session.token,
          "POST",
          { value: index === 0 ? "-1" : "1" },
        ),
        { params: Promise.resolve({ reviewId: String(review.id) }) },
      );
      expect(response.status).toBe(200);
      if (index < 4) {
        expect(
          (
            await prisma.review.findUniqueOrThrow({
              where: { id: review.id },
              select: { suspiciousVotesFlaggedAt: true },
            })
          ).suspiciousVotesFlaggedAt,
        ).toBeNull();
      }
    }

    const flaggedReview = await prisma.review.findUniqueOrThrow({
      where: { id: review.id },
      select: { status: true, suspiciousVotesFlaggedAt: true },
    });
    expect(flaggedReview.suspiciousVotesFlaggedAt).not.toBeNull();
    expect(flaggedReview.status).toBe(ReviewStatus.published);
    expect(
      await prisma.adminAction.count({
        where: {
          action: "review_suspicious_votes_flagged",
          targetType: "review",
          targetId: review.id,
        },
      }),
    ).toBe(1);

    const firstSession = await sessionFor(voters[0].id);
    const changed = await voteOnReview(
      formRequest(
        `/api/reviews/${review.id}/vote`,
        firstSession.token,
        "POST",
        { value: "1" },
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(changed.status).toBe(200);
    expect(
      await prisma.reviewVote.count({ where: { reviewId: review.id } }),
    ).toBe(5);

    const removed = await removeReviewVote(
      formRequest(
        `/api/reviews/${review.id}/vote`,
        firstSession.token,
        "DELETE",
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(removed.status).toBe(200);
    expect(
      await prisma.reviewVote.count({
        where: { reviewId: review.id, userId: voters[0].id },
      }),
    ).toBe(0);

    const newBuyer = await createUser(
      UserRole.buyer,
      new Date(Date.now() - 60 * 60 * 1000),
    );
    const newSession = await sessionFor(newBuyer.id);
    const tooYoung = await voteOnReview(
      formRequest(
        `/api/reviews/${review.id}/vote`,
        newSession.token,
        "POST",
        { value: "1" },
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(tooYoung.status).toBe(403);

    const seller = await createUser(UserRole.seller);
    const sellerSession = await sessionFor(seller.id);
    const forbiddenSeller = await voteOnReview(
      formRequest(
        `/api/reviews/${review.id}/vote`,
        sellerSession.token,
        "POST",
        { value: "1" },
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(forbiddenSeller.status).toBe(403);

    const bannedBuyer = await createUser(
      UserRole.buyer,
      new Date(Date.now() - 5 * 86_400_000),
      new Date(),
    );
    const bannedSession = await sessionFor(bannedBuyer.id, true);
    const restrictedVote = await voteOnReview(
      formRequest(
        `/api/reviews/${review.id}/vote`,
        bannedSession.token,
        "POST",
        { value: "1" },
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(restrictedVote.status).toBe(403);

    const csrfDenied = await voteOnReview(
      formRequest(
        `/api/reviews/${review.id}/vote`,
        firstSession.token,
        "POST",
        { value: "1" },
        "",
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(csrfDenied.status).toBe(403);
  }, 90_000);

  it("allows published-reply reactions for authenticated roles and toggles the same value off", async () => {
    const author = await createUser();
    const seller = await createUser(
      UserRole.seller,
      new Date(Date.now() - 60 * 60 * 1000),
    );
    const page = await createTestPage();
    const review = await createSeedReview(author.id, page.id);
    const reply = await prisma.reviewReply.create({
      data: {
        reviewId: review.id,
        userId: seller.id,
        body: "پاسخ فروشنده",
        status: "published",
      },
      select: { id: true },
    });
    const session = await sessionFor(seller.id);

    const first = await reactToReply(
      formRequest(
        `/api/review-replies/${reply.id}/reaction`,
        session.token,
        "POST",
        { value: "1" },
      ),
      { params: Promise.resolve({ replyId: String(reply.id) }) },
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ likes: 1, currentVote: 1 });

    const second = await reactToReply(
      formRequest(
        `/api/review-replies/${reply.id}/reaction`,
        session.token,
        "POST",
        { value: "1" },
      ),
      { params: Promise.resolve({ replyId: String(reply.id) }) },
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({
      likes: 0,
      dislikes: 0,
      currentVote: 0,
    });
  }, 90_000);

  it("limits reports, prevents duplicate open reports, and signals eligible reporter clusters", async () => {
    const author = await createUser();
    const page = await createTestPage();
    const review = await createSeedReview(author.id, page.id);
    const reporters = [
      await createUser(UserRole.buyer, new Date(Date.now() - 3 * 86_400_000)),
      await createUser(UserRole.buyer, new Date(Date.now() - 3 * 86_400_000)),
      await createUser(UserRole.buyer, new Date(Date.now() - 3 * 86_400_000)),
    ];

    let thirdReport: Response | null = null;
    for (const [index, reporter] of reporters.entries()) {
      const session = await sessionFor(reporter.id);
      const response = await reportReview(
        formRequest(
          `/api/reviews/${review.id}/reports`,
          session.token,
          "POST",
          reportFields(),
        ),
        { params: Promise.resolve({ reviewId: String(review.id) }) },
      );
      expect(response.status).toBe(201);
      if (index === 2) {
        thirdReport = response;
      }
    }
    expect(await thirdReport?.json()).toMatchObject({
      message: "report_submitted",
      clustered: true,
    });

    const firstSession = await sessionFor(reporters[0].id);
    const duplicate = await reportReview(
      formRequest(
        `/api/reviews/${review.id}/reports`,
        firstSession.token,
        "POST",
        reportFields(),
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(duplicate.status).toBe(409);

    const recentReporter = await createUser(
      UserRole.buyer,
      new Date(Date.now() - 60 * 60 * 1000),
    );
    const recentSession = await sessionFor(recentReporter.id);
    const recentReport = await reportReview(
      formRequest(
        `/api/reviews/${review.id}/reports`,
        recentSession.token,
        "POST",
        reportFields(),
      ),
      { params: Promise.resolve({ reviewId: String(review.id) }) },
    );
    expect(recentReport.status).toBe(201);
    expect(await recentReport.json()).toMatchObject({ clustered: true });

    for (let index = 0; index < 4; index += 1) {
      const extraAuthor = await createUser();
      const extraPage = await createTestPage();
      const extraReview = await createSeedReview(extraAuthor.id, extraPage.id);
      const response = await reportReview(
        formRequest(
          `/api/reviews/${extraReview.id}/reports`,
          firstSession.token,
          "POST",
          reportFields(),
        ),
        { params: Promise.resolve({ reviewId: String(extraReview.id) }) },
      );
      expect(response.status).toBe(201);
    }
    const sixthPage = await createTestPage();
    const sixthAuthor = await createUser();
    const sixthReview = await createSeedReview(
      sixthAuthor.id,
      sixthPage.id,
    );
    const limited = await reportReview(
      formRequest(
        `/api/reviews/${sixthReview.id}/reports`,
        firstSession.token,
        "POST",
        reportFields(),
      ),
      { params: Promise.resolve({ reviewId: String(sixthReview.id) }) },
    );
    expect(limited.status).toBe(429);
  }, 90_000);

  it("audits score approval, moderation, revision decisions, and report resolution", async () => {
    const admin = await createUser(UserRole.admin);
    const adminSession = await sessionFor(admin.id);
    const author = await createUser();
    const page = await createTestPage();
    const heldReview = await createSeedReview(
      author.id,
      page.id,
      ReviewStatus.pending,
      new Date(),
      { heldFromScore: true, outcome: ReviewOutcome.scam },
    );

    const approval = await moderateReview(
      formRequest(
        `/api/admin/reviews/${heldReview.id}/moderate`,
        adminSession.token,
        "POST",
        { action: "approve_for_score", reason: "شواهد بررسی شد." },
      ),
      { params: Promise.resolve({ reviewId: String(heldReview.id) }) },
    );
    expect(approval.status).toBe(200);
    const approved = await prisma.review.findUniqueOrThrow({
      where: { id: heldReview.id },
    });
    expect(approved.scoreApprovedAt).not.toBeNull();
    expect(approved.status).toBe(ReviewStatus.published);
    expect(approved.heldFromScore).toBe(false);
    expect(
      await prisma.adminAction.count({
        where: {
          action: "review_score_approved",
          targetId: heldReview.id,
        },
      }),
    ).toBe(1);

    const revisionPage = await createTestPage();
    const revisionReview = await createSeedReview(author.id, revisionPage.id);
    const revision = await prisma.reviewRevision.create({
      data: {
        reviewId: revisionReview.id,
        userId: author.id,
        pendingReviewId: revisionReview.id,
        beforeSnapshot: {
          rating: 4,
          outcome: ReviewOutcome.different_from_photos,
          body: "نسخه‌ی پیشین",
          amount: null,
          purchased_at: null,
          proof_path: null,
        },
        proposedSnapshot: {
          rating: 5,
          outcome: ReviewOutcome.as_expected,
          body: `نسخه‌ی پیشنهادی متفاوت ${suffix} که جزئیات خرید را توضیح می‌دهد.`,
          amount: 0,
          purchased_at: null,
          proof_path: null,
        },
        status: ReviewRevisionStatus.pending,
        createdAt: new Date(),
      },
      select: { id: true },
    });
    const revisionResponse = await moderateRevision(
      formRequest(
        `/api/admin/revisions/${revision.id}`,
        adminSession.token,
        "POST",
        { action: "approve", admin_note: "بررسی شد." },
      ),
      { params: Promise.resolve({ revisionId: String(revision.id) }) },
    );
    expect(revisionResponse.status).toBe(200);
    expect(
      await prisma.reviewRevision.findUniqueOrThrow({
        where: { id: revision.id },
      }),
    ).toMatchObject({ status: ReviewRevisionStatus.approved });
    expect(
      (await prisma.review.findUniqueOrThrow({
        where: { id: revisionReview.id },
      })).body,
    ).toContain("نسخه‌ی پیشنهادی");

    const reportPage = await createTestPage();
    const reportReviewSeed = await createSeedReview(author.id, reportPage.id);
    const reporter = await createUser();
    const report = await prisma.report.create({
      data: {
        reviewId: reportReviewSeed.id,
        userId: reporter.id,
        reason: "needs moderation",
        reasonCode: "other",
        status: ReportStatus.open,
      },
      select: { id: true },
    });
    const resolution = await moderateReport(
      formRequest(
        `/api/admin/reports/${report.id}`,
        adminSession.token,
        "POST",
        {
          action: "resolve",
          admin_note: "تأیید شد.",
          hide_review: "1",
          hide_reason: "محتوا بررسی شد.",
        },
      ),
      { params: Promise.resolve({ reportId: String(report.id) }) },
    );
    expect(resolution.status).toBe(200);
    expect(
      await prisma.report.findUniqueOrThrow({ where: { id: report.id } }),
    ).toMatchObject({ status: ReportStatus.resolved });
    expect(
      await prisma.review.findUniqueOrThrow({
        where: { id: reportReviewSeed.id },
      }),
    ).toMatchObject({ status: ReviewStatus.hidden, hiddenReason: "محتوا بررسی شد." });
  }, 90_000);

  it("rescores old submissions and pending revisions once without changing manual moderation", async () => {
    const oldDate = new Date(Date.now() - 20 * 86_400_000);
    const author = await createUser(
      UserRole.buyer,
      new Date(oldDate.getTime() - 4 * 86_400_000),
    );
    const page = await createTestPage();
    const pending = await createSeedReview(
      author.id,
      page.id,
      ReviewStatus.pending,
      oldDate,
      { body: `متن قدیمی و کم‌ریسک ${suffix} برای ارزیابی مجدد.` },
    );
    await prisma.reviewSubmissionEvent.create({
      data: {
        userId: author.id,
        pageId: page.id,
        reviewId: pending.id,
        eventType: "review_submitted",
        createdAt: oldDate,
      },
    });
    const pendingRevision = await prisma.reviewRevision.create({
      data: {
        reviewId: pending.id,
        userId: author.id,
        pendingReviewId: pending.id,
        beforeSnapshot: { body: "old content" },
        proposedSnapshot: {
          rating: 4,
          outcome: ReviewOutcome.different_from_photos,
          body: `پیشنهاد ویرایش قدیمی ${suffix} با جزئیات خرید.`,
          amount: null,
          purchased_at: null,
          proof_path: null,
        },
        status: ReviewRevisionStatus.pending,
        createdAt: new Date(oldDate.getTime() + 60_000),
      },
      select: { id: true },
    });

    const hiddenPage = await createTestPage();
    const hidden = await createSeedReview(
      author.id,
      hiddenPage.id,
      ReviewStatus.hidden,
      oldDate,
      { hiddenReason: "تصمیم انسانی" },
    );
    await prisma.reviewSubmissionEvent.create({
      data: {
        userId: author.id,
        pageId: page.id,
        reviewId: hidden.id,
        eventType: "review_submitted",
        createdAt: oldDate,
      },
    });

    const first = await rescorePendingReviews(prisma, 1);
    expect(first.reviews).toBeGreaterThanOrEqual(1);
    expect(first.revisions).toBeGreaterThanOrEqual(1);
    const scored = await prisma.review.findUniqueOrThrow({
      where: { id: pending.id },
    });
    expect(scored.riskScoringVersion).toBe(1);
    expect(scored.riskAssessedAt?.getTime()).toBe(oldDate.getTime());
    expect(scored.status).toBe(ReviewStatus.published);
    expect(
      await prisma.reviewRevision.findUniqueOrThrow({
        where: { id: pendingRevision.id },
      }),
    ).toMatchObject({
      riskScoringVersion: 1,
      riskScore: 0,
    });

    const unchangedHidden = await prisma.review.findUniqueOrThrow({
      where: { id: hidden.id },
    });
    expect(unchangedHidden).toMatchObject({
      status: ReviewStatus.hidden,
      hiddenReason: "تصمیم انسانی",
      riskScoringVersion: 0,
    });

    const second = await rescorePendingReviews(prisma, 1);
    expect(second).toEqual({ reviews: 0, revisions: 0 });
  }, 90_000);
});
