#!/usr/bin/env node
// Import data/physical-and-crypto-2026-12-06.csv (physical gold/silver + BTC)
// into a running Wealthfolio web server through the same REST endpoints the
// import wizard uses (see scripts/import-ig-holdings.mjs). Creates the
// "Physical Metals" and "Crypto" accounts if missing; the CSV's `account`
// column picks the account for each row. Rows already imported are skipped.
//
// Usage: node scripts/import-physical-and-crypto.mjs [--api http://127.0.0.1:8088] [--csv path] [--dry-run]
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const API = `${arg("--api", "http://127.0.0.1:8088")}/api/v1`;
const CSV = arg("--csv", "data/physical-and-crypto-2026-12-06.csv");
const DRY_RUN = args.includes("--dry-run");

const ACCOUNTS = [
  { name: "Physical Metals", group: "Physical" },
  { name: "Crypto", group: "Crypto" },
].map((a) => ({
  ...a,
  accountType: "SECURITIES",
  currency: "AUD",
  isDefault: false,
  isActive: true,
  trackingMode: "TRANSACTIONS",
}));

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== "")) rows.push(row);
  const [header, ...body] = rows;
  return body.map((r) =>
    Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])),
  );
}

async function api(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

const num = (v) => (v === "" ? null : v);

const existing = await api("GET", "/accounts");
const accountIds = {};
for (const spec of ACCOUNTS) {
  let account = existing.find((a) => a.name === spec.name);
  if (account) {
    console.log(`Using existing account "${account.name}" (${account.id})`);
  } else if (DRY_RUN) {
    console.log(`[dry-run] would create account "${spec.name}"`);
    continue;
  } else {
    account = await api("POST", "/accounts", spec);
    console.log(`Created account "${account.name}" (${account.id})`);
  }
  accountIds[spec.name] = account.id;
}

const csvRows = parseCsv(readFileSync(CSV, "utf8"));
const unknown = csvRows.filter(
  (r) => !ACCOUNTS.some((a) => a.name === r.account),
);
if (unknown.length) {
  console.error(
    `Unknown account(s) in CSV: ${[...new Set(unknown.map((r) => r.account))].join(", ")}`,
  );
  process.exit(1);
}
if (csvRows.some((r) => !accountIds[r.account])) {
  console.log(
    "[dry-run] accounts don't exist yet; skipping server-side validation",
  );
  process.exit(0);
}

const rows = csvRows.map((r, i) => ({
  date: r.date,
  symbol: r.symbol,
  activityType: r.type,
  instrumentType: r.instrumentType || null,
  quantity: num(r.quantity),
  unitPrice: num(r.unit_price),
  currency: r.currency,
  fee: num(r.fee),
  amount: num(r.amount),
  comment: r.comment || null,
  fxRate: num(r.fxRate),
  subtype: r.subtype || null,
  isExternal: r.isExternal ? r.isExternal.toLowerCase() === "true" : undefined,
  accountId: accountIds[r.account],
  isDraft: false,
  isValid: false,
  lineNumber: i + 2,
}));

const checked = await api("POST", "/activities/import/check", {
  activities: rows,
});
let bad = 0;
const toImport = [];
for (const a of checked) {
  const label = `line ${a.lineNumber} ${a.activityType} ${a.symbol || a.currency}`;
  if (a.duplicateOfId) {
    console.log(`skip  ${label}: already imported (${a.duplicateOfId})`);
    continue;
  }
  if (!a.isValid || (a.errors && Object.keys(a.errors).length)) {
    bad++;
    console.error(`ERROR ${label}: ${JSON.stringify(a.errors)}`);
    continue;
  }
  if (a.warnings && Object.keys(a.warnings).length) {
    console.warn(`warn  ${label}: ${JSON.stringify(a.warnings)}`);
  }
  console.log(
    `ok    ${label} -> ${a.exchangeMic ?? ""} ${a.quoteCcy ?? ""} ${a.symbolName ?? ""}`,
  );
  toImport.push(a);
}
if (bad) {
  console.error(`${bad} row(s) failed validation; nothing imported.`);
  process.exit(1);
}
if (DRY_RUN || toImport.length === 0) {
  console.log(DRY_RUN ? "[dry-run] not importing" : "Nothing new to import.");
  process.exit(0);
}
const result = await api("POST", "/activities/import", {
  activities: toImport,
});
console.log(`Imported: ${JSON.stringify(result.summary ?? result, null, 2)}`);
