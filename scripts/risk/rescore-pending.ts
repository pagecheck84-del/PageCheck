import { rescorePendingReviews } from "../../src/features/risk/rescore-pending";
import { prisma } from "../../src/lib/db";

if (process.env.PAGECHECK_RISK_RESCORE_CONFIRM !== "I_CONFIRM_DISPOSABLE_BRANCH") {
  throw new Error(
    "Set PAGECHECK_RISK_RESCORE_CONFIRM=I_CONFIRM_DISPOSABLE_BRANCH only after verifying DATABASE_URL targets a disposable branch.",
  );
}

try {
  const result = await rescorePendingReviews(prisma);
  console.log(
    `Risk rescore complete: ${result.reviews} reviews, ${result.revisions} revisions.`,
  );
} finally {
  await prisma.$disconnect();
}
