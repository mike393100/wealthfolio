#!/usr/bin/env node
// Import data/subaru-taurus-loan.csv (Taurus Motor Finance loan 10550126 on
// the 2016 Subaru Liberty, figures quoted from Mike's yalemm90 Gmail) into a
// running Wealthfolio web server through the REST endpoints the UI uses:
//   LIABILITY_BALANCE -> one manual liability (type Auto loan), linked to the
//                        Subaru vehicle. The earliest row is its creation value;
//                        later rows are recorded balances (Confirm balance), and
//                        a 0.00 row closes the loan (Close loan). Each balance is
//                        a dated value, so net-worth history shows the loan
//                        between its first known balance and the payoff.
//   ASSET_NOTE        -> notes and inferred purchase date on the existing
//                        Subaru vehicle from import-net-worth-plan.mjs. Its
//                        name and A$20,000 value are left alone; no purchase
//                        price is entered.
// NOTE (6 Dec 2026): the original amount, rate, term, purchase date and price were later found in Gmail and are applied by scripts/apply-subaru-contract.mjs (run it after this script). The 'unknown' wording in this header and in the notes this script writes is superseded by that script, which rewrites those notes.
// Create-if-missing by name; an existing balance that differs from the CSV is
// reported, not overwritten. A second run changes nothing.
//
// Usage: node scripts/import-subaru-taurus-loan.mjs [--api http://127.0.0.1:8088] [--csv path] [--dry-run]
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const API = `${arg("--api", "http://127.0.0.1:8088")}/api/v1`;
const CSV = arg("--csv", "data/subaru-taurus-loan.csv");
const DRY_RUN = args.includes("--dry-run");

const CURRENCY = "AUD";
// Created by import-net-worth-plan.mjs; that script matches it by this name,
// so it is not renamed here (a rename would make it create a second car).
const SUBARU = "Subaru Liberty 3.6R QMY90";
const INFERRED_PURCHASE_DATE = "2020-09-11"; // ASSET_NOTE as_of, inferred
const LOAN_HEADER =
  "Taurus Motor Finance loan account 10550126, secured on the 2016 Subaru " +
  "Liberty 3.6R MY16 (VIN JF1BNFKC2GG011641). Paid in full 14 Aug 2025. " +
  "Original amount, start date, interest rate, term and repayments are " +
  "unknown (contract not found), so none is entered; the first balance " +
  "below is the earliest KNOWN balance, not the original amount.";
const ASSET_NOTE_MARK = "Subaru details (data/subaru-taurus-loan.csv):";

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

let changes = 0;
const change = async (message, fn) => {
  changes++;
  if (DRY_RUN) {
    console.log(`[dry-run] would ${message}`);
    return null;
  }
  const result = await fn();
  console.log(`done  ${message}`);
  return result;
};

const rows = parseCsv(readFileSync(CSV, "utf8"));
for (const r of rows) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.as_of)) {
    throw new Error(`Bad date in row "${r.name}": ${r.as_of}`);
  }
  if (r.kind === "LIABILITY_BALANCE" && r.type === "CAR_LOAN") {
    if (!/^\d+(\.\d+)?$/.test(r.amount)) {
      throw new Error(`Bad amount in row "${r.name}": ${r.amount}`);
    }
  } else if (!(r.kind === "ASSET_NOTE" && r.type === "VEHICLE")) {
    throw new Error(`Unsupported row "${r.name}": ${r.kind}/${r.type}`);
  }
}
const balances = rows
  .filter((r) => r.kind === "LIABILITY_BALANCE")
  .sort((a, b) => a.as_of.localeCompare(b.as_of));
const loanNames = new Set(balances.map((r) => r.name));
if (loanNames.size !== 1) throw new Error("Expected one loan in the CSV");
const [LOAN] = loanNames;
const assetNote = rows.find((r) => r.kind === "ASSET_NOTE");

const holdings = await api("GET", "/alternative-holdings");
const byName = new Map(holdings.map((h) => [h.name, h]));
const subaru = byName.get(SUBARU);
if (!subaru) {
  throw new Error(`"${SUBARU}" not found; run scripts/import-net-worth-plan.mjs first`);
}

// ── Liability and its dated balances ────────────────────────────────────────
const [first, ...later] = balances;
let loan = byName.get(LOAN);
if (loan) {
  console.log(`exists liability "${LOAN}" (${loan.id})`);
} else {
  const created = await change(
    `create liability "${LOAN}" = ${first.amount} ${CURRENCY} on ${first.as_of}`,
    () =>
      api("POST", "/alternative-assets", {
        kind: "liability",
        name: LOAN,
        currency: CURRENCY,
        currentValue: first.amount,
        valueDate: first.as_of,
        metadata: { sub_type: "auto_loan" },
        // Manual loan: no original amount, start date, rate or schedule.
        loan: {},
      }),
  );
  loan = created && { id: created.assetId, notes: null, linkedAssetId: null };
}

if (loan) {
  const quotes = await api(
    "GET",
    `/market-data/quotes/history?symbol=${encodeURIComponent(loan.id)}`,
  );
  const byDay = new Map(quotes.map((q) => [q.timestamp.slice(0, 10), q]));
  for (const r of [first, ...later]) {
    const q = byDay.get(r.as_of);
    if (q) {
      const same = Math.abs(Number(q.close) - Number(r.amount)) < 0.005;
      console.log(
        `exists balance ${Number(q.close)} on ${r.as_of}` +
          (same ? "" : `  NOTE: CSV has ${r.amount}; left as is`),
      );
      continue;
    }
    const action =
      Number(r.amount) === 0
        ? { type: "close", date: r.as_of }
        : { type: "confirm_balance", date: r.as_of, balance: Number(r.amount) };
    await change(
      `${action.type === "close" ? "close loan" : `record balance ${r.amount}`} on ${r.as_of}`,
      () => api("POST", `/loans/${encodeURIComponent(loan.id)}/actions`, action),
    );
  }

  const notes =
    `${LOAN_HEADER}\n\n` +
    balances
      .map((r) => `${r.as_of}: A$${r.amount}. ${r.comment} Source: ${r.source}.`)
      .join("\n\n");
  if (loan.notes !== notes) {
    await change(`set notes on "${LOAN}"`, () =>
      api("PUT", `/alternative-assets/${encodeURIComponent(loan.id)}/metadata`, {
        metadata: {},
        notes,
      }),
    );
  }
  if (loan.linkedAssetId !== subaru.id) {
    await change(`link "${LOAN}" to "${SUBARU}"`, () =>
      api("POST", `/alternative-assets/${encodeURIComponent(loan.id)}/link-liability`, {
        targetAssetId: subaru.id,
      }),
    );
  }
}

// ── Subaru vehicle: notes and inferred purchase date ────────────────────────
// Appended below the net-worth plan's note, which that importer keeps first.
const block =
  `${ASSET_NOTE_MARK} ${assetNote.name}. ${assetNote.comment} ` +
  `Purchase date ${INFERRED_PURCHASE_DATE} is INFERRED (first insurance ` +
  `policy), not a contract date. Purchase price unknown, left empty. ` +
  `Financed by Taurus Motor Finance loan 10550126 (see that liability), ` +
  `paid in full 14 Aug 2025. Source: ${assetNote.source}.`;
const current = subaru.notes ?? "";
const base = current.split(`\n\n${ASSET_NOTE_MARK}`)[0];
const subaruNotes = base ? `${base}\n\n${block}` : block;
const purchaseDate = subaru.metadata?.purchase_date;
if (purchaseDate && purchaseDate !== INFERRED_PURCHASE_DATE) {
  console.log(
    `exists purchase date ${purchaseDate} on "${SUBARU}"  NOTE: CSV infers ${INFERRED_PURCHASE_DATE}; left as is`,
  );
}
if (current !== subaruNotes || !purchaseDate) {
  await change(
    `set notes${purchaseDate ? "" : ` and purchase date ${INFERRED_PURCHASE_DATE}`} on "${SUBARU}"`,
    () =>
      api("PUT", `/alternative-assets/${encodeURIComponent(subaru.id)}/metadata`, {
        // A purchase date without a price is display only: no value is added.
        metadata: purchaseDate ? {} : { purchase_date: INFERRED_PURCHASE_DATE },
        notes: subaruNotes,
      }),
  );
}

console.log(
  changes === 0
    ? "Nothing to change: everything in the CSV is already in the app."
    : `${DRY_RUN ? "[dry-run] " : ""}${changes} change(s).`,
);

