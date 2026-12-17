import {
  previewPendingReviewRescore,
  rescorePendingReviews,
} from "../../src/features/risk/rescore-pending";
import { prisma } from "../../src/lib/db";

const dryRun = process.argv.includes("--dry-run");

if (
  !dryRun &&
  process.env.PAGECHECK_RISK_RESCORE_CONFIRM !== "I_CONFIRM_DISPOSABLE_BRANCH"
) {
  throw new Error(
    "Set PAGECHECK_RISK_RESCORE_CONFIRM=I_CONFIRM_DISPOSABLE_BRANCH only after verifying DATABASE_URL targets a disposable branch.",
  );
}

try {
  if (dryRun) {
    const counts = await previewPendingReviewRescore(prisma);
    console.log("Risk rescore dry-run complete; no database writes were made.");
    console.log(
      `publish: ${counts.publish}, held: ${counts.held}, quarantine: ${counts.quarantine}, skipped: ${counts.skipped}`,
    );
  } else {
    const result = await rescorePendingReviews(prisma);
    console.log(
      `Risk rescore complete: ${result.reviews} reviews, ${result.revisions} revisions.`,
    );
  }
} finally {
  await prisma.$disconnect();
}
