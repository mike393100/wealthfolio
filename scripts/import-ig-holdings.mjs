#!/usr/bin/env node
// Import data/ig-holdings-2026-12-06.csv into a running Wealthfolio web server
// through the same REST endpoints the frontend import wizard uses:
//   GET/POST /api/v1/accounts, POST /api/v1/activities/import/check,
//   POST /api/v1/activities/import
//
// Usage: node scripts/import-ig-holdings.mjs [--api http://127.0.0.1:8088] [--csv path] [--dry-run]
// Requires the server to be bound to loopback (no auth) — see SETUP-WINDOWS.md.
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const API = `${arg("--api", "http://127.0.0.1:8088")}/api/v1`;
const CSV = arg("--csv", "data/ig-holdings-2026-12-06.csv");
const DRY_RUN = args.includes("--dry-run");

const ACCOUNT = {
  name: "IG Share Trading",
  accountType: "SECURITIES",
  group: "IG Australia",
  currency: "AUD",
  isDefault: false,
  isActive: true,
  trackingMode: "TRANSACTIONS",
};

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
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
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

const accounts = await api("GET", "/accounts");
let account = accounts.find((a) => a.name === ACCOUNT.name);
if (!account) {
  if (DRY_RUN) {
    console.log(`[dry-run] would create account "${ACCOUNT.name}"`);
    process.exit(0);
  }
  account = await api("POST", "/accounts", ACCOUNT);
  console.log(`Created account "${account.name}" (${account.id})`);
} else {
  console.log(`Using existing account "${account.name}" (${account.id})`);
}

const rows = parseCsv(readFileSync(CSV, "utf8")).map((r, i) => ({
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
  accountId: account.id,
  isDraft: false,
  isValid: false,
  lineNumber: i + 2,
}));

const checked = await api("POST", "/activities/import/check", { activities: rows });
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
  console.log(`ok    ${label} -> ${a.exchangeMic ?? ""} ${a.quoteCcy ?? ""} ${a.symbolName ?? ""}`);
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
const result = await api("POST", "/activities/import", { activities: toImport });
console.log(`Imported: ${JSON.stringify(result.summary ?? result, null, 2)}`);
