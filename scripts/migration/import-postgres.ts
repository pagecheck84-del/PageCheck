import Database from "better-sqlite3";
import { Prisma, PrismaClient } from "@prisma/client";
import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);

function option(name: string, fallback: string): string {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const source = resolve(option("--source", "/home/mehrshad/Desktop/project/pagecheck/database/database.sqlite"));
const dryRun = args.includes("--dry-run");

if (!existsSync(source)) {
  throw new Error(`SQLite source not found: ${source}`);
}
if (!dryRun && !process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for PostgreSQL import.");
}

const db = new Database(source, { readonly: true, fileMustExist: true });
const sourceReal = realpathSync(source);

type Row = Record<string, unknown>;

function rows(table: string): Row[] {
  const exists = db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?",
  ).get(table);
  if (!exists) {
    throw new Error(`Required legacy table missing from SQLite source: ${table}`);
  }
  return db.prepare(`SELECT * FROM "${table}"`).all() as Row[];
}

function dateValue(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (typeof value === "string") {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new Error(`Invalid date value: ${value}`);
    }
    return date;
  }
  throw new Error(`Invalid date value type: ${typeof value}`);
}

function dateOnlyValue(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (
    typeof value !== "string"
    || !/^\d{4}-\d{2}-\d{2}(?: 00:00:00(?:\.000)?)?$/.test(value)
  ) {
    throw new Error(`Invalid date-only value: ${String(value)}`);
  }
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

function booleanValue(value: unknown): boolean {
  return value === 1 || value === true || value === "1";
}

function jsonValue(value: unknown): unknown {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error("Expected JSON text from SQLite.");
  }
  return JSON.parse(value);
}

function bigintValue(value: unknown): bigint | null {
  if (value === null || value === undefined) {
    return null;
  }
  const amount = BigInt(String(value));
  if (amount < BigInt(0) || amount > BigInt("4294967295")) {
    throw new Error(`Review amount outside 0..4294967295: ${amount}`);
  }
  return amount;
}

const sourceTables = [
  "users",
  "password_reset_tokens",
  "sessions",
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
] as const;

const sourceRows: Record<string, Row[]> = {};
for (const table of sourceTables) {
  sourceRows[table] = rows(table);
}

if (dryRun) {
  const counts: Record<string, number> = {};
  for (const table of sourceTables) {
    counts[table] = sourceRows[table].length;
  }
  const userRows = sourceRows.users;
  const usersWithPassword = userRows.filter((row) => typeof row.password === "string" && row.password !== "").length;
  console.log(JSON.stringify({
    mode: "dry-run",
    source: sourceReal,
    counts,
    authenticationRowsTransferredDirectly: usersWithPassword,
  }, null, 2));
  db.close();
  process.exit(0);
}

const prisma = new PrismaClient();

const enumColumns: Record<string, Record<string, string>> = {
  users: { role: "UserRole" },
  pages: { platform: "Platform" },
  page_claims: { platform: "Platform" },
  reviews: { outcome: "ReviewOutcome", status: "ReviewStatus" },
  review_revisions: { status: "ReviewRevisionStatus" },
  reports: { status: "ReportStatus" },
  support_tickets: {
    category: "SupportTicketCategory",
    status: "SupportTicketStatus",
  },
};

const explicitColumnCasts: Record<string, Record<string, string>> = {
  reviews: {
    score_weight: "numeric",
    score_hold_reasons: "jsonb",
    risk_reason_codes: "jsonb",
  },
  review_revisions: {
    before_snapshot: "jsonb",
    proposed_snapshot: "jsonb",
  },
};

async function upsert(
  tx: Prisma.TransactionClient,
  table: string,
  columns: string[],
  conflictColumn: string,
  values: unknown[],
): Promise<void> {
  const placeholders = columns
    .map((column, index) => {
      const enumType = enumColumns[table]?.[column];
      const explicitCast = explicitColumnCasts[table]?.[column];
      if (enumType) {
        return `$${index + 1}::"${enumType}"`;
      }
      return explicitCast ? `$${index + 1}::${explicitCast}` : `$${index + 1}`;
    })
    .join(", ");
  const quotedColumns = columns.map((column) => `"${column}"`).join(", ");
  const updates = columns
    .filter((column) => column !== conflictColumn)
    .map((column) => `"${column}" = EXCLUDED."${column}"`)
    .join(", ");

  const sql = updates === ""
    ? `INSERT INTO "${table}" (${quotedColumns}) VALUES (${placeholders}) ON CONFLICT ("${conflictColumn}") DO NOTHING`
    : `INSERT INTO "${table}" (${quotedColumns}) VALUES (${placeholders}) ON CONFLICT ("${conflictColumn}") DO UPDATE SET ${updates}`;
  await tx.$executeRawUnsafe(sql, ...values);
}

try {
  await prisma.$connect();

  await prisma.$transaction(async (tx) => {
    for (const row of sourceRows.users) {
      await upsert(tx, "users", [
        "id", "name", "email", "email_verified_at", "password", "remember_token",
        "created_at", "updated_at", "role", "banned_at", "ban_reason",
      ], "id", [
        Number(row.id), String(row.name), String(row.email),
        dateValue(row.email_verified_at), String(row.password),
        row.remember_token === null || row.remember_token === undefined ? null : String(row.remember_token),
        dateValue(row.created_at), dateValue(row.updated_at),
        String(row.role ?? "buyer"),
        dateValue(row.banned_at),
        row.ban_reason === null || row.ban_reason === undefined ? null : String(row.ban_reason),
      ]);
    }

    for (const row of sourceRows.password_reset_tokens) {
      await upsert(tx, "password_reset_tokens", ["email", "token", "created_at"], "email", [
        String(row.email), String(row.token), dateValue(row.created_at),
      ]);
    }

    for (const row of sourceRows.sessions) {
      await upsert(tx, "sessions", [
        "id", "user_id", "ip_address", "user_agent", "payload", "last_activity",
      ], "id", [
        String(row.id),
        row.user_id === null || row.user_id === undefined ? null : Number(row.user_id),
        row.ip_address === null || row.ip_address === undefined ? null : String(row.ip_address),
        row.user_agent === null || row.user_agent === undefined ? null : String(row.user_agent),
        String(row.payload),
        Number(row.last_activity),
      ]);
    }

    for (const row of sourceRows.pages) {
      await upsert(tx, "pages", [
        "id", "platform", "handle", "handle_key", "category", "claimed_by", "created_at", "updated_at",
      ], "id", [
        Number(row.id), String(row.platform), String(row.handle), String(row.handle_key),
        row.category === null || row.category === undefined ? null : String(row.category),
        row.claimed_by === null || row.claimed_by === undefined ? null : Number(row.claimed_by),
        dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.page_claims) {
      await upsert(tx, "page_claims", [
        "id", "user_id", "platform", "handle", "handle_key", "status", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.user_id), String(row.platform), String(row.handle),
        String(row.handle_key), String(row.status ?? "pending"),
        dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.reviews) {
      const liveColumns = new Set(Object.keys(row));
      await upsert(tx, "reviews", [
        "id", "user_id", "page_id", "rating", "outcome", "body", "amount", "purchased_at",
        "proof_path", "status", "hidden_reason", "created_at", "updated_at", "score_weight",
        "reviewer_is_new_account", "held_from_score", "score_hold_reasons", "proof_verified_at",
        "score_approved_at", "edited_at", "suspicious_votes_flagged_at",
        "risk_score", "risk_reason_codes", "risk_ip_hash",
      ], "id", [
        Number(row.id), Number(row.user_id), Number(row.page_id), Number(row.rating),
        String(row.outcome), String(row.body), bigintValue(row.amount),
        dateOnlyValue(row.purchased_at),
        row.proof_path === null || row.proof_path === undefined ? null : String(row.proof_path),
        String(row.status ?? "published"),
        row.hidden_reason === null || row.hidden_reason === undefined ? null : String(row.hidden_reason),
        dateValue(row.created_at), dateValue(row.updated_at),
        row.score_weight === null || row.score_weight === undefined ? "1" : String(row.score_weight),
        booleanValue(row.reviewer_is_new_account),
        booleanValue(row.held_from_score),
        liveColumns.has("score_hold_reasons") ? jsonValue(row.score_hold_reasons) : null,
        dateValue(row.proof_verified_at),
        dateValue(row.score_approved_at),
        dateValue(row.edited_at),
        dateValue(row.suspicious_votes_flagged_at),
        liveColumns.has("risk_score") ? Number(row.risk_score ?? 0) : 0,
        liveColumns.has("risk_reason_codes") ? jsonValue(row.risk_reason_codes) : null,
        liveColumns.has("risk_ip_hash") ? (row.risk_ip_hash == null ? null : String(row.risk_ip_hash)) : null,
      ]);
    }

    for (const row of sourceRows.review_revisions) {
      await upsert(tx, "review_revisions", [
        "id", "review_id", "user_id", "pending_review_id", "before_snapshot", "proposed_snapshot",
        "status", "admin_id", "admin_note", "decided_at", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.review_id), Number(row.user_id),
        row.pending_review_id === null || row.pending_review_id === undefined ? null : Number(row.pending_review_id),
        jsonValue(row.before_snapshot), jsonValue(row.proposed_snapshot),
        String(row.status ?? "pending"),
        row.admin_id === null || row.admin_id === undefined ? null : Number(row.admin_id),
        row.admin_note === null || row.admin_note === undefined ? null : String(row.admin_note),
        dateValue(row.decided_at), dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.review_votes) {
      await upsert(tx, "review_votes", [
        "id", "review_id", "user_id", "value", "voter_is_new_account", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.review_id), Number(row.user_id), Number(row.value),
        booleanValue(row.voter_is_new_account), dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.review_replies) {
      await upsert(tx, "review_replies", [
        "id", "review_id", "user_id", "body", "status", "hidden_reason", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.review_id), Number(row.user_id), String(row.body),
        String(row.status ?? "published"),
        row.hidden_reason === null || row.hidden_reason === undefined ? null : String(row.hidden_reason),
        dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.review_reply_votes) {
      await upsert(tx, "review_reply_votes", [
        "id", "review_reply_id", "user_id", "value", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.review_reply_id), Number(row.user_id), Number(row.value),
        dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.reports) {
      await upsert(tx, "reports", [
        "id", "review_id", "user_id", "reason", "status", "admin_note", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.review_id), Number(row.user_id), String(row.reason),
        String(row.status ?? "open"),
        row.admin_note === null || row.admin_note === undefined ? null : String(row.admin_note),
        dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.support_tickets) {
      await upsert(tx, "support_tickets", [
        "id", "user_id", "subject", "category", "status", "review_id", "page_id", "claim_id",
        "last_message_at", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.user_id), String(row.subject), String(row.category),
        String(row.status ?? "open"),
        row.review_id === null || row.review_id === undefined ? null : Number(row.review_id),
        row.page_id === null || row.page_id === undefined ? null : Number(row.page_id),
        row.claim_id === null || row.claim_id === undefined ? null : Number(row.claim_id),
        dateValue(row.last_message_at), dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.support_messages) {
      await upsert(tx, "support_messages", [
        "id", "ticket_id", "sender_id", "body", "is_admin", "read_at", "created_at", "updated_at",
      ], "id", [
        Number(row.id), Number(row.ticket_id), Number(row.sender_id), String(row.body),
        booleanValue(row.is_admin), dateValue(row.read_at), dateValue(row.created_at), dateValue(row.updated_at),
      ]);
    }

    for (const row of sourceRows.admin_actions) {
      await upsert(tx, "admin_actions", [
        "id", "admin_id", "action", "target_type", "target_id", "reason", "created_at",
      ], "id", [
        Number(row.id),
        row.admin_id === null || row.admin_id === undefined ? null : Number(row.admin_id),
        String(row.action), String(row.target_type), Number(row.target_id),
        row.reason === null || row.reason === undefined ? null : String(row.reason),
        dateValue(row.created_at),
      ]);
    }

    const sequences: Array<[string, string]> = [
      ["users", "users_id_seq"],
      ["pages", "pages_id_seq"],
      ["page_claims", "page_claims_id_seq"],
      ["reviews", "reviews_id_seq"],
      ["review_revisions", "review_revisions_id_seq"],
      ["review_votes", "review_votes_id_seq"],
      ["review_replies", "review_replies_id_seq"],
      ["review_reply_votes", "review_reply_votes_id_seq"],
      ["reports", "reports_id_seq"],
      ["support_tickets", "support_tickets_id_seq"],
      ["support_messages", "support_messages_id_seq"],
      ["admin_actions", "admin_actions_id_seq"],
      ["sessions", ""],
    ];

    for (const [table, sequence] of sequences) {
      if (sequence === "") {
        continue;
      }
      await tx.$executeRawUnsafe(
        `SELECT setval('${sequence}', COALESCE((SELECT MAX(id) FROM "${table}"), 1), EXISTS (SELECT 1 FROM "${table}"))`,
      );
    }
  }, {
    maxWait: 15_000,
    timeout: 120_000,
  });

  const counts: Record<string, number> = {};
  for (const table of sourceTables) {
    counts[table] = sourceRows[table].length;
  }
  console.log(JSON.stringify({
    mode: "imported",
    source: sourceReal,
    counts,
  }, null, 2));
} finally {
  db.close();
  await prisma.$disconnect();
}
