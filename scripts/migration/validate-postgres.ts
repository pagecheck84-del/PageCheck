import Database from "better-sqlite3";
import { PrismaClient } from "@prisma/client";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);

function option(name: string, fallback: string): string {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const source = resolve(option("--source", "/home/mehrshad/Desktop/project/pagecheck/database/database.sqlite"));
const requiredTables = [
  "users",
  "pages",
  "page_claims",
  "reviews",
  "review_revisions",
  "review_votes",
  "review_replies",
  "review_reply_votes",
  "reports",
  "support_tickets",
  "support_messages",
  "admin_actions",
  "password_reset_tokens",
  "sessions",
];

const requiredEnums: Record<string, string[]> = {
  UserRole: ["buyer", "seller", "admin"],
  Platform: ["instagram", "telegram", "basalam"],
  ReviewOutcome: ["as_expected", "different_from_photos", "late", "not_delivered", "scam"],
  ReviewStatus: ["pending", "published", "hidden"],
  ReviewRevisionStatus: ["pending", "approved", "rejected"],
  ReportStatus: ["open", "resolved", "dismissed"],
  SupportTicketStatus: ["open", "answered", "closed"],
  SupportTicketCategory: ["general", "report_problem", "claim_help", "account", "other"],
};

const requiredUniqueConstraints: Array<{ table: string; columns: string[] }> = [
  { table: "users", columns: ["email"] },
  { table: "pages", columns: ["platform", "handle_key"] },
  { table: "reviews", columns: ["user_id", "page_id"] },
  { table: "review_revisions", columns: ["pending_review_id"] },
  { table: "review_votes", columns: ["review_id", "user_id"] },
  { table: "review_replies", columns: ["review_id"] },
  { table: "review_reply_votes", columns: ["review_reply_id", "user_id"] },
];

const requiredIndexes: Array<{ table: string; columns: string[] }> = [
  { table: "pages", columns: ["handle_key"] },
  { table: "page_claims", columns: ["platform", "handle_key", "status"] },
  { table: "reviews", columns: ["page_id", "status"] },
  { table: "reviews", columns: ["page_id", "created_at"] },
  { table: "reviews", columns: ["user_id", "created_at"] },
  { table: "review_revisions", columns: ["review_id", "status", "created_at"] },
  { table: "review_revisions", columns: ["review_id", "user_id", "created_at"] },
  { table: "review_revisions", columns: ["user_id", "created_at"] },
  { table: "review_revisions", columns: ["status", "created_at"] },
  { table: "review_votes", columns: ["review_id", "value", "updated_at"] },
  { table: "review_votes", columns: ["review_id", "voter_is_new_account"] },
  { table: "review_reply_votes", columns: ["review_reply_id", "value"] },
  { table: "support_tickets", columns: ["status", "last_message_at"] },
  { table: "support_tickets", columns: ["user_id", "last_message_at"] },
  { table: "support_messages", columns: ["ticket_id", "created_at"] },
  { table: "support_messages", columns: ["ticket_id", "is_admin", "read_at"] },
  { table: "admin_actions", columns: ["target_type", "target_id", "created_at"] },
  { table: "admin_actions", columns: ["action", "created_at"] },
  { table: "sessions", columns: ["user_id"] },
  { table: "sessions", columns: ["last_activity"] },
];

const requiredForeignKeys: Array<{ table: string; column: string; foreignTable: string; onDelete: string; onUpdate: string }> = [
  { table: "pages", column: "claimed_by", foreignTable: "users", onDelete: "SET NULL", onUpdate: "NO ACTION" },
  { table: "page_claims", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "reviews", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "reviews", column: "page_id", foreignTable: "pages", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_revisions", column: "review_id", foreignTable: "reviews", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_revisions", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_revisions", column: "admin_id", foreignTable: "users", onDelete: "SET NULL", onUpdate: "NO ACTION" },
  { table: "review_votes", column: "review_id", foreignTable: "reviews", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_votes", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_replies", column: "review_id", foreignTable: "reviews", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_replies", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_reply_votes", column: "review_reply_id", foreignTable: "review_replies", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "review_reply_votes", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "reports", column: "review_id", foreignTable: "reviews", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "reports", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "support_tickets", column: "user_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "support_tickets", column: "review_id", foreignTable: "reviews", onDelete: "SET NULL", onUpdate: "NO ACTION" },
  { table: "support_tickets", column: "page_id", foreignTable: "pages", onDelete: "SET NULL", onUpdate: "NO ACTION" },
  { table: "support_tickets", column: "claim_id", foreignTable: "page_claims", onDelete: "SET NULL", onUpdate: "NO ACTION" },
  { table: "support_messages", column: "ticket_id", foreignTable: "support_tickets", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "support_messages", column: "sender_id", foreignTable: "users", onDelete: "CASCADE", onUpdate: "NO ACTION" },
  { table: "admin_actions", column: "admin_id", foreignTable: "users", onDelete: "SET NULL", onUpdate: "NO ACTION" },
];

const nullableFields: Record<string, string[]> = {
  users: ["email_verified_at", "remember_token", "created_at", "updated_at", "banned_at", "ban_reason"],
  pages: ["category", "claimed_by", "created_at", "updated_at"],
  page_claims: ["created_at", "updated_at"],
  reviews: ["amount", "purchased_at", "proof_path", "hidden_reason", "score_hold_reasons", "proof_verified_at", "score_approved_at", "edited_at", "suspicious_votes_flagged_at", "risk_ip_hash", "risk_reason_codes", "created_at", "updated_at"],
  review_revisions: ["pending_review_id", "admin_id", "admin_note", "decided_at", "created_at", "updated_at"],
  review_votes: ["created_at", "updated_at"],
  review_replies: ["hidden_reason", "created_at", "updated_at"],
  review_reply_votes: ["created_at", "updated_at"],
  reports: ["admin_note", "created_at", "updated_at"],
  support_tickets: ["review_id", "page_id", "claim_id", "created_at", "updated_at"],
  support_messages: ["read_at", "created_at", "updated_at"],
  admin_actions: ["admin_id", "reason"],
  password_reset_tokens: ["created_at"],
  sessions: ["user_id", "ip_address", "user_agent"],
};

async function main(): Promise<void> {
  if (!existsSync(source)) {
    throw new Error(`SQLite source not found: ${source}`);
  }

  const sourceDb = new Database(source, { readonly: true, fileMustExist: true });
  const sourceCounts: Record<string, number> = {};
  for (const table of requiredTables) {
    const exists = sourceDb.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?",
    ).get(table);
    if (!exists) {
      throw new Error(`Required legacy table missing from SQLite source: ${table}`);
    }
    sourceCounts[table] = (sourceDb.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get() as { count: number }).count;
  }
  sourceDb.close();

  if (!process.env.DATABASE_URL) {
    console.log(JSON.stringify({
      status: "source-validation-only",
      sourceCounts,
      note: "DATABASE_URL is not configured.",
    }, null, 2));
    return;
  }

  const prisma = new PrismaClient();

  try {
    await prisma.$connect();

    const tableRows = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
    `;
    const tables = new Set(tableRows.map((row) => row.table_name));
    const missingTables = requiredTables.filter((table) => !tables.has(table));
    if (missingTables.length > 0) {
      throw new Error(`Missing required PostgreSQL tables: ${missingTables.join(", ")}`);
    }

    const enumRows = await prisma.$queryRaw<Array<{ typname: string; enumlabel: string }>>`
      SELECT t.typname, e.enumlabel
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
      ORDER BY t.typname, e.enumsortorder
    `;
    const actualEnums = new Map<string, string[]>();
    for (const row of enumRows) {
      actualEnums.set(row.typname, [...(actualEnums.get(row.typname) ?? []), row.enumlabel]);
    }
    for (const [enumName, expected] of Object.entries(requiredEnums)) {
      const actual = actualEnums.get(enumName);
      if (!actual || JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`Enum mismatch for ${enumName}: expected ${expected.join(",")}, got ${actual?.join(",") ?? "missing"}`);
      }
    }

    const targetCounts: Record<string, number> = {};
    for (const table of requiredTables) {
      const result = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
        `SELECT COUNT(*)::bigint AS count FROM "${table}"`,
      );
      targetCounts[table] = Number(result[0].count);
      if (targetCounts[table] !== sourceCounts[table]) {
        throw new Error(`Row count mismatch for ${table}: source=${sourceCounts[table]}, target=${targetCounts[table]}`);
      }
    }

    const fkRows = await prisma.$queryRaw<Array<{ table_name: string; column_name: string; foreign_table_name: string; delete_rule: string; update_rule: string }>>`
      SELECT
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS foreign_table_name,
        rc.delete_rule,
        rc.update_rule
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.referential_constraints rc
        ON tc.constraint_name = rc.constraint_name
        AND tc.table_schema = rc.constraint_schema
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = rc.unique_constraint_name
        AND ccu.table_schema = rc.constraint_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = 'public'
    `;
    for (const expected of requiredForeignKeys) {
      const actual = fkRows.find((row) =>
        row.table_name === expected.table
        && row.column_name === expected.column
        && row.foreign_table_name === expected.foreignTable,
      );
      if (!actual) {
        throw new Error(`Missing foreign key: ${expected.table}.${expected.column} -> ${expected.foreignTable}`);
      }
      if (actual.delete_rule !== expected.onDelete || actual.update_rule !== expected.onUpdate) {
        throw new Error(
          `Foreign-key action mismatch: ${expected.table}.${expected.column} delete=${actual.delete_rule}/${expected.onDelete}, update=${actual.update_rule}/${expected.onUpdate}`,
        );
      }
    }

    const orphanQueries: Array<{ name: string; sql: string }> = [
      { name: "pages.claimed_by", sql: 'SELECT COUNT(*)::bigint AS count FROM "pages" p LEFT JOIN "users" u ON u.id=p.claimed_by WHERE p.claimed_by IS NOT NULL AND u.id IS NULL' },
      { name: "page_claims.user_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "page_claims" c LEFT JOIN "users" u ON u.id=c.user_id WHERE u.id IS NULL' },
      { name: "reviews.user_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "reviews" r LEFT JOIN "users" u ON u.id=r.user_id WHERE u.id IS NULL' },
      { name: "reviews.page_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "reviews" r LEFT JOIN "pages" p ON p.id=r.page_id WHERE p.id IS NULL' },
      { name: "review_revisions.review_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "review_revisions" x LEFT JOIN "reviews" r ON r.id=x.review_id WHERE r.id IS NULL' },
      { name: "review_votes.review_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "review_votes" x LEFT JOIN "reviews" r ON r.id=x.review_id WHERE r.id IS NULL' },
      { name: "review_replies.review_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "review_replies" x LEFT JOIN "reviews" r ON r.id=x.review_id WHERE r.id IS NULL' },
      { name: "support_tickets.user_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "support_tickets" x LEFT JOIN "users" u ON u.id=x.user_id WHERE u.id IS NULL' },
      { name: "support_messages.ticket_id", sql: 'SELECT COUNT(*)::bigint AS count FROM "support_messages" x LEFT JOIN "support_tickets" t ON t.id=x.ticket_id WHERE t.id IS NULL' },
    ];
    for (const orphan of orphanQueries) {
      const result = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(orphan.sql);
      if (Number(result[0].count) !== 0) {
        throw new Error(`Orphan records found for ${orphan.name}: ${result[0].count}`);
      }
    }

    const uniqueIndexes = await prisma.$queryRaw<Array<{ table_name: string; columns: string[] }>>`
      SELECT
        table_rel.relname AS table_name,
        ARRAY_AGG(attribute.attname ORDER BY indexed_column.ordinality) AS columns
      FROM pg_index index_entry
      JOIN pg_class table_rel ON table_rel.oid = index_entry.indrelid
      JOIN pg_namespace schema_ns ON schema_ns.oid = table_rel.relnamespace
      JOIN LATERAL UNNEST(index_entry.indkey) WITH ORDINALITY
        AS indexed_column(attnum, ordinality) ON true
      JOIN pg_attribute attribute
        ON attribute.attrelid = table_rel.oid
        AND attribute.attnum = indexed_column.attnum
      WHERE schema_ns.nspname = 'public'
        AND index_entry.indisunique
        AND NOT index_entry.indisprimary
      GROUP BY table_rel.relname, index_entry.indexrelid
    `;
    for (const expected of requiredUniqueConstraints) {
      const found = uniqueIndexes.some((row) =>
        row.table_name === expected.table
        && JSON.stringify(row.columns) === JSON.stringify(expected.columns),
      );
      if (!found) {
        throw new Error(`Missing unique constraint: ${expected.table}(${expected.columns.join(", ")})`);
      }
    }

    const indexRows = await prisma.$queryRaw<Array<{ table_name: string; columns: string[] }>>`
      SELECT
        table_rel.relname AS table_name,
        ARRAY_AGG(attribute.attname ORDER BY indexed_column.ordinality) AS columns
      FROM pg_index index_entry
      JOIN pg_class table_rel ON table_rel.oid = index_entry.indrelid
      JOIN pg_namespace schema_ns ON schema_ns.oid = table_rel.relnamespace
      JOIN LATERAL UNNEST(index_entry.indkey) WITH ORDINALITY
        AS indexed_column(attnum, ordinality) ON true
      JOIN pg_attribute attribute
        ON attribute.attrelid = table_rel.oid
        AND attribute.attnum = indexed_column.attnum
      WHERE schema_ns.nspname = 'public'
        AND NOT index_entry.indisprimary
      GROUP BY table_rel.relname, index_entry.indexrelid
    `;
    for (const expected of requiredIndexes) {
      const found = indexRows.some((row) =>
        row.table_name === expected.table
        && JSON.stringify(row.columns) === JSON.stringify(expected.columns),
      );
      if (!found) {
        throw new Error(`Missing index: ${expected.table}(${expected.columns.join(", ")})`);
      }
    }

    const columnRows = await prisma.$queryRaw<Array<{ table_name: string; column_name: string; is_nullable: string }>>`
      SELECT table_name, column_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
    `;
    for (const [table, nullableColumns] of Object.entries(nullableFields)) {
      for (const nullableColumn of nullableColumns) {
        const actual = columnRows.find((row) => row.table_name === table && row.column_name === nullableColumn);
        if (!actual) {
          throw new Error(`Missing nullable-field column: ${table}.${nullableColumn}`);
        }
        if (actual.is_nullable !== "YES") {
          throw new Error(`Nullable mismatch: ${table}.${nullableColumn} is ${actual.is_nullable}`);
        }
      }
    }

    const amountConstraint = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM pg_constraint
      WHERE conname = 'reviews_amount_range_check'
        AND conrelid = '"reviews"'::regclass
    `;
    if (Number(amountConstraint[0].count) !== 1) {
      throw new Error("Missing reviews amount range constraint.");
    }

    const sequenceTables = [
      "users", "pages", "page_claims", "reviews", "review_revisions", "review_votes",
      "review_replies", "review_reply_votes", "reports", "support_tickets",
      "support_messages", "admin_actions",
    ];
    for (const table of sequenceTables) {
      const result = await prisma.$queryRawUnsafe<Array<{ max_id: bigint | null }>>(
        `SELECT MAX(id)::bigint AS max_id FROM "${table}"`,
      );
      const sequence = await prisma.$queryRawUnsafe<Array<{ last_value: bigint }>>(
        `SELECT last_value FROM "${table}_id_seq"`,
      );
      const maxId = result[0].max_id === null ? 0 : Number(result[0].max_id);
      const lastValue = Number(sequence[0].last_value);
      if (lastValue < maxId) {
        throw new Error(`ID sequence is behind ${table}: max=${maxId}, lastValue=${lastValue}`);
      }
    }

    console.log(JSON.stringify({
      status: "validated",
      sourceCounts,
      targetCounts,
      foreignKeysChecked: requiredForeignKeys.length,
      uniqueConstraintsChecked: requiredUniqueConstraints.length,
      indexesChecked: requiredIndexes.length,
      sequencesChecked: sequenceTables.length,
    }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

await main();
