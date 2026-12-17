import {
  previewPendingReviewRescore,
  rescorePendingReviews,
} from "../../src/features/risk/rescore-pending";
import { prisma } from "../../src/lib/db";

const dryRun = process.argv.includes("--dry-run");
const pooledUrl = process.env.DATABASE_URL;
const directUrl = process.env.DATABASE_URL_UNPOOLED;
const migrationTestTarget =
  process.env.NEON_BRANCH === "migration-test" &&
  process.env.NEON_BRANCH_ID === "br-jolly-meadow-bhdgmlf8" &&
  pooledUrl !== undefined &&
  directUrl !== undefined &&
  URL.canParse(pooledUrl) &&
  URL.canParse(directUrl) &&
  new URL(pooledUrl).hostname ===
    "ep-blue-fog-bhscjrno-pooler.c-10.eu-central-1.aws.neon.tech" &&
  new URL(directUrl).hostname ===
    "ep-blue-fog-bhscjrno.c-10.eu-central-1.aws.neon.tech";
const disposableTarget =
  process.env.NEON_BRANCH?.startsWith("phase5-test-") ?? false;

if (
  !dryRun &&
  !(
    (process.env.PAGECHECK_RISK_RESCORE_CONFIRM ===
      "I_CONFIRM_DISPOSABLE_BRANCH" &&
      disposableTarget) ||
    (process.env.PAGECHECK_RISK_RESCORE_CONFIRM ===
      "I_APPROVE_MIGRATION_TEST" &&
      migrationTestTarget)
  )
) {
  throw new Error(
    "Set PAGECHECK_RISK_RESCORE_CONFIRM to the branch-specific confirmation only after verifying the target branch and connection URLs.",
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
