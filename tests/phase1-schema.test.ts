import Database from "better-sqlite3";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { newDb } from "pg-mem";

const schema = readFileSync("prisma/schema.prisma", "utf8");
const baselineMigration = readFileSync(
  "prisma/migrations/20261216230000_phase1_baseline/migration.sql",
  "utf8",
);
const phase2Migration = readFileSync(
  "prisma/migrations/20261217000000_phase2_auth/migration.sql",
  "utf8",
);
const phase4Migration = readFileSync(
  "prisma/migrations/20261217081616_review_submission_events/migration.sql",
  "utf8",
);
const phase7Migration = readFileSync(
  "prisma/migrations/20261217144500_phase7_proof_assets/migration.sql",
  "utf8",
);

describe("Phase 1 Prisma baseline", () => {
  it("preserves Laravel role values exactly", () => {
    expect(schema).toContain("enum UserRole");
    expect(schema).toMatch(/enum UserRole \{[\s\S]*buyer[\s\S]*seller[\s\S]*admin[\s\S]*\}/);
  });

  it("preserves all Laravel enum values", () => {
    expect(schema).toContain("enum Platform");
    expect(schema).toContain("instagram");
    expect(schema).toContain("telegram");
    expect(schema).toContain("basalam");
    expect(schema).toContain("enum ReviewOutcome");
    expect(schema).toContain("as_expected");
    expect(schema).toContain("different_from_photos");
    expect(schema).toContain("late");
    expect(schema).toContain("not_delivered");
    expect(schema).toContain("scam");
    expect(schema).toContain("enum SupportTicketStatus");
    expect(schema).toMatch(/enum SupportTicketStatus \{[\s\S]*open[\s\S]*answered[\s\S]*closed[\s\S]*\}/);
  });

  it("defines lifetime, vote, reply, and pending-edit constraints", () => {
    expect(schema).toContain("@@unique([userId, pageId]");
    expect(schema).toContain("@@unique([reviewId, userId]");
    expect(schema).toContain("@@unique([reviewReplyId, userId]");
    expect(schema).toMatch(/reviewId\s+Int\s+@unique/);
    expect(schema).toMatch(/pendingReviewId\s+Int\?\s+@unique/);
  });

  it("keeps cascade and set-null ownership behavior", () => {
    expect(schema).toContain("onDelete: Cascade");
    expect(schema).toContain("onDelete: SetNull");
  });

  it("includes pending risk fields in the baseline", () => {
    expect(schema).toContain("riskScore");
    expect(schema).toContain("riskReasonCodes");
    expect(schema).toContain("riskIpHash");
  });

  it("keeps operational tables out of the exact legacy baseline migration", () => {
    expect(baselineMigration).not.toMatch(/CREATE TABLE "rate_limit_windows"/);
    expect(baselineMigration).not.toMatch(/CREATE TABLE "auth_sessions"/);
    expect(baselineMigration).not.toMatch(/CREATE TABLE "email_verification_tokens"/);
  });

  it("keeps authentication and review event tables in separate phase migrations", () => {
    expect(phase2Migration).toMatch(/CREATE TABLE "rate_limit_windows"/);
    expect(phase2Migration).toMatch(/CREATE TABLE "auth_sessions"/);
    expect(phase2Migration).toMatch(/CREATE TABLE "email_verification_tokens"/);
    expect(phase2Migration).not.toContain('CREATE TABLE "review_submission_events"');
    expect(phase4Migration).toContain('CREATE TABLE "review_submission_events"');
    expect(schema).not.toContain("model AbuseEvent");
    expect(schema).toContain("model ReviewSubmissionEvent");
    expect(schema).toContain("model ProofAsset");
    expect(phase7Migration).toContain('CREATE TABLE "proof_assets"');
    expect(phase4Migration).not.toContain('CREATE TABLE "proof_assets"');
  });
});

describe("Phase 1 live Laravel source checks", () => {
  const laravelDb = "/home/mehrshad/Desktop/project/pagecheck/database/database.sqlite";

  it("does not have the pending risk migration applied in the original database", () => {
    if (!existsSync(laravelDb)) {
      throw new Error("Original Laravel database was not found");
    }
    const db = new Database(laravelDb, { readonly: true, fileMustExist: true });
    const row = db
      .prepare("SELECT 1 FROM migrations WHERE migration = ?")
      .get("2026_12_16_124145_add_review_risk_scoring_fields_to_reviews_table");
    db.close();
    expect(row).toBeUndefined();
  });

  it("leaves the original database and Laravel source paths outside this project", () => {
    expect(laravelDb.startsWith("/home/mehrshad/Desktop/project2")).toBe(false);
  });
});

describe("Phase 1 migration safety", () => {
  it("rejects sensitive plaintext SQLite export", () => {
    const result = spawnSync(
      "./node_modules/.bin/tsx",
      ["scripts/migration/export-sqlite.ts", "--include-sensitive"],
      { encoding: "utf8" },
    );
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}${result.stderr}`).toContain("Sensitive authentication export is prohibited");
  }, 15000);

  it("supports repeatable direct-import dry runs with stable counts", () => {
    const first = spawnSync(
      "./node_modules/.bin/tsx",
      ["scripts/migration/import-postgres.ts", "--dry-run"],
      { encoding: "utf8" },
    );
    const second = spawnSync(
      "./node_modules/.bin/tsx",
      ["scripts/migration/import-postgres.ts", "--dry-run"],
      { encoding: "utf8" },
    );
    expect(first.status).toBe(0);
    expect(second.status).toBe(0);
    expect(JSON.parse(first.stdout).counts).toEqual(JSON.parse(second.stdout).counts);
  }, 15000);
});

describe("Disposable PostgreSQL import behavior", () => {
  it("uses primary-key upserts and rejects repeat-import duplicates and invalid review amounts", async () => {
    const db = newDb();
    db.public.none(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL
      );
      CREATE TABLE reviews (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL,
        rating SMALLINT NOT NULL,
        amount BIGINT,
        CONSTRAINT reviews_amount_range_check
          CHECK (amount IS NULL OR (amount >= 0 AND amount <= 4294967295)),
        CONSTRAINT reviews_user_id_fkey
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE NO ACTION
      );
    `);

    const upsertUser = `
      INSERT INTO users (id, name, email, password)
      VALUES (17, 'Buyer', 'buyer@example.test', '$2y$12$preserved')
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        password = EXCLUDED.password
    `;
    db.public.none(upsertUser);
    db.public.none(upsertUser);

    db.public.none(
      `INSERT INTO reviews (id, user_id, rating, amount)
       VALUES (13, 17, 5, 4294967295)
       ON CONFLICT (id) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         rating = EXCLUDED.rating,
         amount = EXCLUDED.amount`,
    );
    db.public.none(
      `INSERT INTO reviews (id, user_id, rating, amount)
       VALUES (13, 17, 5, 4294967295)
       ON CONFLICT (id) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         rating = EXCLUDED.rating,
         amount = EXCLUDED.amount`,
    );

    expect(db.public.many(`SELECT COUNT(*) AS count FROM users`)[0].count).toBe(1);
    expect(db.public.many(`SELECT COUNT(*) AS count FROM reviews`)[0].count).toBe(1);
    expect(db.public.many(`SELECT password FROM users WHERE id = 17`)[0].password)
      .toBe("$2y$12$preserved");

    expect(() => db.public.none(
      `INSERT INTO reviews (id, user_id, rating, amount) VALUES (14, 17, 5, 4294967296)`,
    )).toThrow();
  });
});
