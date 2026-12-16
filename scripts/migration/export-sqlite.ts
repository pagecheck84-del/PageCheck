import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const args = process.argv.slice(2);

function option(name: string, fallback: string): string {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const source = resolve(option("--source", "/home/mehrshad/Desktop/project/pagecheck/database/database.sqlite"));
const output = resolve(option("--output", "scripts/migration/output/live-export.json"));
const includeSensitive = false;

if (args.includes("--include-sensitive")) {
  throw new Error("Sensitive authentication export is prohibited. Use direct SQLite-to-PostgreSQL import.");
}

if (!existsSync(source)) {
  throw new Error(`SQLite source not found: ${source}`);
}

const tableNames = [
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
  "migrations",
];

const db = new Database(source, { readonly: true, fileMustExist: true });
const existingTables = new Set(
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    .map((row) => (row as { name: string }).name),
);

const exportData: Record<string, unknown[]> = {};

for (const tableName of tableNames) {
  if (!existingTables.has(tableName)) {
    continue;
  }

  const rows = db.prepare(`SELECT * FROM "${tableName}"`).all() as Array<Record<string, unknown>>;
  exportData[tableName] = rows.map((row) => {
    if (includeSensitive) {
      return row;
    }
    if (tableName === "users") {
      const safe = { ...row };
      delete safe.password;
      delete safe.remember_token;
      return safe;
    }
    if (tableName === "sessions") {
      const safe = { ...row };
      delete safe.payload;
      delete safe.ip_address;
      delete safe.user_agent;
      return safe;
    }
    if (tableName === "password_reset_tokens") {
      const safe = { ...row };
      delete safe.token;
      return safe;
    }
    return row;
  });
}

db.close();

const counts: Record<string, number> = {};
for (const [tableName, rows] of Object.entries(exportData)) {
  counts[tableName] = rows.length;
}

const proofFiles: Array<{ path: string; sha256: string; bytes: number }> = [];
const proofRoot = resolve("/home/mehrshad/Desktop/project/pagecheck/storage/app/private/reviews");
if (existsSync(proofRoot)) {
  for (const name of readdirSync(proofRoot)) {
    const path = join(proofRoot, name);
    if (!statSync(path).isFile()) {
      continue;
    }
    const data = readFileSync(path);
    proofFiles.push({
      path: `reviews/${basename(path)}`,
      sha256: createHash("sha256").update(data).digest("hex"),
      bytes: data.byteLength,
    });
  }
}

mkdirSync(resolve(output, ".."), { recursive: true });
writeFileSync(
  output,
  JSON.stringify(
    {
      source: basename(source),
      sensitiveValuesIncluded: includeSensitive,
      counts,
      tables: exportData,
      proofFiles,
    },
    null,
    2,
  ),
);

console.log(JSON.stringify({ output, sensitiveValuesIncluded: includeSensitive, counts }, null, 2));
