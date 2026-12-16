import Database from "better-sqlite3";
import { copyFileSync, existsSync, mkdirSync, unlinkSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const source = resolve("/home/mehrshad/Desktop/project/pagecheck/database/database.sqlite");
const copyPath = resolve(".migration-copies/database-risk-migration.sqlite");
const laravelRoot = "/home/mehrshad/Desktop/project/pagecheck";
const migrationPath = "database/migrations/2026_12_16_124145_add_review_risk_scoring_fields_to_reviews_table.php";

if (!existsSync(source)) {
  throw new Error("Original Laravel SQLite database was not found.");
}

const sourceReal = realpathSync(source);
const copyReal = resolve(copyPath);
if (sourceReal === copyReal) {
  throw new Error("Refusing to apply migration to the original database path.");
}

mkdirSync(resolve(".migration-copies"), { recursive: true });
if (existsSync(copyPath)) {
  unlinkSync(copyPath);
}
copyFileSync(source, copyPath);

const child = spawnSync(
  "php",
  ["artisan", "migrate", "--path=" + migrationPath, "--realpath", "--force"],
  {
    cwd: laravelRoot,
    env: {
      ...process.env,
      DB_CONNECTION: "sqlite",
      DB_DATABASE: copyReal,
    },
    encoding: "utf8",
  },
);

if (child.status !== 0) {
  console.error(child.stdout);
  console.error(child.stderr);
  throw new Error("Pending risk migration failed on the separate copy.");
}

const copyDb = new Database(copyReal, { readonly: true, fileMustExist: true });
const columns = copyDb.prepare("PRAGMA table_info(reviews)").all() as Array<{ name: string }>;
const columnNames = new Set(columns.map((column) => column.name));
copyDb.close();

const required = ["risk_score", "risk_reason_codes", "risk_ip_hash"];
const missing = required.filter((name) => !columnNames.has(name));
if (missing.length > 0) {
  throw new Error(`Separate copy is missing risk columns: ${missing.join(", ")}`);
}

console.log(JSON.stringify({
  originalDatabase: "unchanged",
  separateCopy: copyReal,
  appliedMigration: migrationPath,
  verifiedColumns: required,
}, null, 2));
