#!/usr/bin/env node
// Import data/net-worth-plan-2026-11-11.csv (Mike's money-plan balance sheet,
// snapshot 11 Nov 2026) into a running Wealthfolio web server through the
// REST endpoints the UI uses:
//   ASSET        -> alternative asset (POST /alternative-assets), valued at as_of
//   LIABILITY    -> liability alternative asset (mortgage / lease), or a
//                   CREDIT_CARD account for type CREDIT_CARD (the app models
//                   credit cards as accounts, not liabilities)
//   CASH_ACCOUNT -> CASH account (tracking mode Transactions, group "Bank cash")
//                   with one opening-balance DEPOSIT dated as_of
// Everything is create-if-missing by name. Existing items are never revalued
// or deleted (a later valuation entered in the app wins); differences are
// reported. Only notes and liability links are brought in line with the CSV.
// New accounts are NOT enrolled in Spending.
//
// Usage: node scripts/import-net-worth-plan.mjs [--api http://127.0.0.1:8088] [--csv path] [--dry-run]
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const API = `${arg("--api", "http://127.0.0.1:8088")}/api/v1`;
const CSV = arg("--csv", "data/net-worth-plan-2026-11-11.csv");
const DRY_RUN = args.includes("--dry-run");

const CASH_GROUP = "Bank cash";
const CARD_GROUP = "Credit cards";
const OPENING_COMMENT = (asOf) =>
  `Opening balance from money plan snapshot as of ${asOf}, not bank data`;

// CSV type -> alternative asset kind and sub_type (values from the quick-add form).
const ASSET_TYPES = {
  PROPERTY: { kind: "property", subType: "residence" },
  VEHICLE: { kind: "vehicle", subType: "car" },
  COLLECTIBLE: { kind: "collectible" },
  OTHER: { kind: "other" },
};
// The app has no lease type; "other" is the closest liability type.
const LIABILITY_TYPES = { MORTGAGE: "mortgage", LEASE: "other" };
// Liability -> asset it finances (UI aggregation: property equity, vehicle).
const LINKS = {
  "GSB home loan xxxx4888": "Home, 2 Brookton Court Helensvale",
  "Tesla novated lease (Liberty / Driva)":
    "Tesla Model Y (novated lease) - offset to lease",
};
// Loan terms stated in the home-loan row's comment (original amount, drawn date).
const LOAN_TERMS = {
  "GSB home loan xxxx4888": {
    originalAmount: 852000,
    originationDate: "2026-06-05",
  },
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

const noteFor = (r) =>
  `${r.comment}\n\nAs of ${r.as_of}. Source: ${r.source}.` +
  (r.rate_pct ? ` Interest rate ${r.rate_pct}%.` : "");

const rows = parseCsv(readFileSync(CSV, "utf8"));
for (const r of rows) {
  if (!/^\d+(\.\d+)?$/.test(r.amount) || !/^\d{4}-\d{2}-\d{2}$/.test(r.as_of)) {
    throw new Error(
      `Bad amount/date in row "${r.name}": ${r.amount} ${r.as_of}`,
    );
  }
  const known =
    (r.kind === "ASSET" && ASSET_TYPES[r.type]) ||
    (r.kind === "LIABILITY" &&
      (LIABILITY_TYPES[r.type] || r.type === "CREDIT_CARD")) ||
    (r.kind === "CASH_ACCOUNT" && r.type === "CASH");
  if (!known)
    throw new Error(`Unsupported row "${r.name}": ${r.kind}/${r.type}`);
}

// ── Alternative assets and liabilities ──────────────────────────────────────
const holdings = await api("GET", "/alternative-holdings");
const byName = new Map(holdings.map((h) => [h.name, h]));
const altRows = rows.filter(
  (r) =>
    r.kind === "ASSET" || (r.kind === "LIABILITY" && r.type !== "CREDIT_CARD"),
);
// Assets first, so liabilities can link to them.
altRows.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "ASSET" ? -1 : 1));

for (const r of altRows) {
  const isLiability = r.kind === "LIABILITY";
  let h = byName.get(r.name);
  if (h) {
    const value = Number(h.marketValue);
    const date = h.valuationDate.slice(0, 10);
    const same = Math.abs(value - Number(r.amount)) < 0.005 && date === r.as_of;
    console.log(
      `exists ${h.kind} "${r.name}" (${h.id}): ${value} on ${date}` +
        (same ? "" : `  NOTE: CSV has ${r.amount} on ${r.as_of}; left as is`),
    );
  } else {
    const spec = isLiability
      ? { kind: "liability", subType: LIABILITY_TYPES[r.type] }
      : ASSET_TYPES[r.type];
    const terms = LOAN_TERMS[r.name];
    const request = {
      kind: spec.kind,
      name: r.name,
      currency: r.currency,
      currentValue: r.amount,
      // No purchase price/date: the app requires the purchase to be before the
      // valuation, and the home's only figure is its settlement on as_of.
      valueDate: r.as_of,
      metadata: spec.subType ? { sub_type: spec.subType } : undefined,
      // Manual loan (no schedule): the balance stays the entered one.
      loan: isLiability
        ? {
            originalAmount: terms?.originalAmount,
            originationDate: terms?.originationDate,
            interestRate: r.rate_pct ? Number(r.rate_pct) : undefined,
          }
        : undefined,
    };
    const created = await change(
      `create ${spec.kind} "${r.name}" = ${r.amount} ${r.currency} on ${r.as_of}`,
      () => api("POST", "/alternative-assets", request),
    );
    h = created && { id: created.assetId, notes: null, linkedAssetId: null };
    if (h) byName.set(r.name, h);
  }
  if (!h) continue; // dry run, not created yet

  const notes = noteFor(r);
  // Later importers (import-subaru-taurus-loan.mjs) append below this note.
  if (h.notes !== notes && !h.notes?.startsWith(`${notes}\n\n`)) {
    await change(`set notes on "${r.name}"`, () =>
      api("PUT", `/alternative-assets/${encodeURIComponent(h.id)}/metadata`, {
        metadata: {},
        notes,
      }),
    );
  }
  const target = LINKS[r.name] && byName.get(LINKS[r.name]);
  if (target && h.linkedAssetId !== target.id) {
    await change(`link "${r.name}" to "${LINKS[r.name]}"`, () =>
      api(
        "POST",
        `/alternative-assets/${encodeURIComponent(h.id)}/link-liability`,
        {
          targetAssetId: target.id,
        },
      ),
    );
  }
}

// ── Accounts: bank cash and the credit card ─────────────────────────────────
const accounts = await api("GET", "/accounts");
const accountRows = rows.filter(
  (r) => r.kind === "CASH_ACCOUNT" || r.type === "CREDIT_CARD",
);
const deposits = [];
for (const r of accountRows) {
  const isCard = r.type === "CREDIT_CARD";
  let account = accounts.find((a) => a.name === r.name);
  if (account) {
    console.log(`exists account "${r.name}" (${account.id})`);
  } else {
    account = await change(
      `create ${isCard ? "CREDIT_CARD" : "CASH"} account "${r.name}"`,
      () =>
        api("POST", "/accounts", {
          name: r.name,
          accountType: isCard ? "CREDIT_CARD" : "CASH",
          group: isCard ? CARD_GROUP : CASH_GROUP,
          currency: r.currency,
          isDefault: false,
          isActive: true,
          trackingMode: "TRANSACTIONS",
        }),
    );
  }
  if (isCard) {
    // Balance 0 needs no activity; the limit is recorded in data/README.md
    // because accounts have no notes field.
    if (Number(r.amount) !== 0) {
      console.warn(
        `warn  "${r.name}" balance ${r.amount} is not entered (only 0 is supported here)`,
      );
    }
    continue;
  }
  if (!account) continue; // dry run
  deposits.push({
    date: r.as_of,
    symbol: "",
    activityType: "DEPOSIT",
    currency: r.currency,
    fee: "0",
    amount: r.amount,
    comment: OPENING_COMMENT(r.as_of),
    accountId: account.id,
    isDraft: false,
    isValid: false,
    lineNumber: rows.indexOf(r) + 2,
    name: r.name,
  });
}

if (deposits.length) {
  const checked = await api("POST", "/activities/import/check", {
    activities: deposits.map(({ name: _name, ...a }) => a),
  });
  const toImport = [];
  for (const a of checked) {
    const label = `line ${a.lineNumber} DEPOSIT ${a.amount} ${a.currency}`;
    if (a.duplicateOfId) {
      console.log(`skip  ${label}: already imported (${a.duplicateOfId})`);
    } else if (!a.isValid || (a.errors && Object.keys(a.errors).length)) {
      throw new Error(`${label}: ${JSON.stringify(a.errors)}`);
    } else toImport.push(a);
  }
  if (toImport.length) {
    await change(`import ${toImport.length} opening-balance deposit(s)`, () =>
      api("POST", "/activities/import", { activities: toImport }),
    );
  }
}

// Spending must keep only its own accounts: report if any of ours is enrolled.
const spending = await api("GET", "/spending/settings");
const ours = new Set(
  (await api("GET", "/accounts"))
    .filter((a) => accountRows.some((r) => r.name === a.name))
    .map((a) => a.id),
);
if (spending.accountIds.some((id) => ours.has(id))) {
  console.warn(
    "warn  a net-worth account is enrolled in Spending; remove it there",
  );
}

console.log(
  changes === 0
    ? "Nothing to change: everything in the CSV is already in the app."
    : `${DRY_RUN ? "[dry-run] " : ""}${changes} change(s).`,
);
