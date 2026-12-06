#!/usr/bin/env node
// Import data/spending-income-plan-2026-12.csv (Mike's money-plan typical month,
// NOT bank data) into a running Wealthfolio web server and wire it into the
// native Spending module. Same REST endpoints the UI uses:
//   /accounts, /spending/settings, /taxonomies, /taxonomies/categories,
//   /activities/import/check, /activities/import, /spending/cash-activities/search,
//   /spending/assignments/bulk, /spending/budget, /spending/budget/targets
//
// Every step is create-if-missing / update-if-different, so reruns change nothing.
//
// Usage: node scripts/import-spending-plan.mjs [--api http://127.0.0.1:8088] [--csv path] [--dry-run]
// Requires the server to be bound to loopback (no auth) — see SETUP-WINDOWS.md.
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const API = `${arg("--api", "http://127.0.0.1:8088")}/api/v1`;
const CSV = arg("--csv", "data/spending-income-plan-2026-12.csv");
const DRY_RUN = args.includes("--dry-run");

const ACCOUNT = {
  name: "Household cashflow (plan snapshot)",
  accountType: "CASH",
  group: "Cashflow",
  currency: "AUD",
  isDefault: false,
  isActive: true,
  trackingMode: "TRANSACTIONS",
};

const SPENDING = "spending_categories";
const INCOME = "income_sources";
const NOTE =
  "From Mike's 11 Nov 2026 money plan (typical month, Jul-11 Nov 2026 average), not bank data. " +
  "Budget target = that typical month, not a recommended target.";

// CSV category -> Wealthfolio category. `id` = seeded category to reuse;
// `create` = custom top-level category (budget targets need top-level ones).
// `budget: false` = no budget target (balancing row only).
const CATEGORY_MAP = {
  "Salary (NDRA take-home)": {
    taxonomy: INCOME,
    create: { key: "plan_salary_ndra", color: "#4F8A5B" },
  },
  "Reimbursements (people credits)": {
    taxonomy: INCOME,
    create: { key: "plan_reimbursements_people", color: "#6B8E54" },
  },
  "Plan balancing (excluded)": {
    taxonomy: INCOME,
    create: {
      key: "plan_balancing_excluded",
      color: "#9C998E",
      description:
        "Not real money. Balancing entry so the plan-snapshot account ends at A$0.00. Listed in Spending's excluded categories.",
    },
    budget: false,
    exclude: true,
  },
  "Home loan": {
    taxonomy: SPENDING,
    create: { key: "plan_home_loan", color: "#4F6B92" },
  },
  "One-offs": {
    taxonomy: SPENDING,
    create: { key: "plan_one_offs", color: "#A35742" },
  },
  Shopping: { taxonomy: SPENDING, id: "cat_shopping" },
  Utilities: { taxonomy: SPENDING, id: "cat_bills" },
  Other: {
    taxonomy: SPENDING,
    create: { key: "plan_other", color: "#9C998E" },
  },
  Subscriptions: {
    taxonomy: SPENDING,
    create: { key: "plan_subscriptions", color: "#8E7CB3" },
  },
  Health: { taxonomy: SPENDING, id: "cat_health" },
  "Car and transport": {
    taxonomy: SPENDING,
    create: { key: "plan_car_transport", color: "#24837B" },
  },
  Groceries: { taxonomy: SPENDING, id: "cat_groceries" },
  Insurance: {
    taxonomy: SPENDING,
    create: { key: "plan_insurance", color: "#B89A4C" },
  },
  "Eating out": { taxonomy: SPENDING, id: "cat_food" },
  SPER: { taxonomy: SPENDING, create: { key: "plan_sper", color: "#BC5215" } },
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

const cents = (v) => Math.round(Number(v) * 100);
const dry = (msg) => console.log(`[dry-run] would ${msg}`);

const csvRows = parseCsv(readFileSync(CSV, "utf8"));
for (const r of csvRows) {
  const m = CATEGORY_MAP[r.category];
  if (!m)
    throw new Error(`No category mapping for CSV category "${r.category}"`);
  if (r.account !== ACCOUNT.name)
    throw new Error(`Unexpected account "${r.account}"`);
  const expected = m.taxonomy === INCOME ? "DEPOSIT" : "WITHDRAWAL";
  if (r.type !== expected)
    throw new Error(`"${r.category}" is ${r.type}, expected ${expected}`);
}

// 1. Account
const accounts = await api("GET", "/accounts");
let account = accounts.find((a) => a.name === ACCOUNT.name);
if (account) {
  console.log(`Using existing account "${account.name}" (${account.id})`);
} else if (DRY_RUN) {
  dry(
    `create account "${ACCOUNT.name}"; nothing else can be checked until it exists`,
  );
  process.exit(0);
} else {
  account = await api("POST", "/accounts", ACCOUNT);
  console.log(`Created account "${account.name}" (${account.id})`);
}

// 2. Categories
const taxonomyCategories = {};
for (const t of [SPENDING, INCOME]) {
  taxonomyCategories[t] = (await api("GET", `/taxonomies/${t}`)).categories;
}
const categoryIdFor = {};
for (const [csvName, m] of Object.entries(CATEGORY_MAP)) {
  const existing = m.id
    ? taxonomyCategories[m.taxonomy].find((c) => c.id === m.id)
    : taxonomyCategories[m.taxonomy].find((c) => c.key === m.create.key);
  if (existing) {
    categoryIdFor[csvName] = existing.id;
    continue;
  }
  if (m.id)
    throw new Error(`Seeded category ${m.id} missing from ${m.taxonomy}`);
  if (DRY_RUN) {
    dry(`create ${m.taxonomy} category "${csvName}"`);
    continue;
  }
  const created = await api("POST", "/taxonomies/categories", {
    taxonomyId: m.taxonomy,
    parentId: null,
    name: csvName,
    key: m.create.key,
    color: m.create.color,
    description: m.create.description ?? NOTE,
    sortOrder: 100,
  });
  categoryIdFor[csvName] = created.id;
  console.log(`Created ${m.taxonomy} category "${csvName}" (${created.id})`);
}

// 3. Spending settings: enable, enrol the account, exclude the balancing category
const settings = await api("GET", "/spending/settings");
const wantAccountIds = [...new Set([...settings.accountIds, account.id])];
const wantExcluded = [
  ...new Set([
    ...settings.excludedCategoryIds,
    ...Object.entries(CATEGORY_MAP)
      .filter(([name, m]) => m.exclude && categoryIdFor[name])
      .map(([name]) => categoryIdFor[name]),
  ]),
];
const sameSet = (a, b) =>
  a.length === b.length && a.every((x) => b.includes(x));
if (
  settings.enabled &&
  sameSet(settings.accountIds, wantAccountIds) &&
  sameSet(settings.excludedCategoryIds, wantExcluded)
) {
  console.log("Spending settings already include the account and exclusion");
} else if (DRY_RUN) {
  dry(
    `update spending settings: accountIds=${wantAccountIds} excluded=${wantExcluded}`,
  );
} else {
  await api("PUT", "/spending/settings", {
    enabled: true,
    accountIds: wantAccountIds,
    excludedCategoryIds: wantExcluded,
  });
  console.log(
    "Updated spending settings (enabled, account enrolled, balancing category excluded)",
  );
}

// 4. Activities (server-side duplicate check makes reruns skip existing rows)
const rows = csvRows.map((r, i) => ({
  date: r.date,
  symbol: "",
  activityType: r.type,
  quantity: null,
  unitPrice: null,
  currency: r.currency,
  fee: "0",
  amount: r.amount,
  comment: r.comment || null,
  accountId: account.id,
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
  const label = `line ${a.lineNumber} ${a.activityType} ${a.amount} ${csvRows[a.lineNumber - 2].category}`;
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
  console.log(`ok    ${label}`);
  toImport.push(a);
}
if (bad) {
  console.error(`${bad} row(s) failed validation; nothing imported.`);
  process.exit(1);
}
if (toImport.length === 0) console.log("No new activities to import.");
else if (DRY_RUN) dry(`import ${toImport.length} activities`);
else {
  const result = await api("POST", "/activities/import", {
    activities: toImport,
  });
  console.log(`Imported: ${JSON.stringify(result.summary ?? result)}`);
}

// 5. Category assignments: match each CSV row to its activity by date/type/amount
const search = await api("POST", "/spending/cash-activities/search", {
  accountIds: [account.id],
  limit: 1000,
});
const day = (d) => String(d).slice(0, 10);
const assignments = [];
for (const r of csvRows) {
  const matches = search.items.filter(
    (a) =>
      day(a.activityDate) === r.date &&
      a.activityType === r.type &&
      cents(Math.abs(Number(a.amount))) === cents(r.amount),
  );
  if (matches.length === 0) {
    if (!DRY_RUN)
      throw new Error(
        `No imported activity found for "${r.category}" ${r.date} ${r.amount}`,
      );
    continue;
  }
  if (matches.length > 1)
    throw new Error(
      `Ambiguous activity match for "${r.category}" ${r.date} ${r.amount}`,
    );
  const act = matches[0];
  const m = CATEGORY_MAP[r.category];
  const categoryId = categoryIdFor[r.category];
  const current = act.assignments.find((x) => x.taxonomyId === m.taxonomy);
  if (current?.categoryId === categoryId && act.assignments.length === 1)
    continue;
  if (!categoryId) continue; // dry run before categories exist
  assignments.push({
    activityId: act.id,
    taxonomyId: m.taxonomy,
    categoryId,
    label: r.category,
  });
}
if (assignments.length === 0)
  console.log("Category assignments already up to date");
else if (DRY_RUN) assignments.forEach((a) => dry(`assign "${a.label}"`));
else {
  await api(
    "POST",
    "/spending/assignments/bulk",
    assignments.map(({ label: _label, ...a }) => a),
  );
  console.log(`Assigned categories to ${assignments.length} activities`);
}

// 6. Default monthly budget targets = the plan's typical-month amount
const budget = await api("GET", "/spending/budget?periodKey=default");
let budgetChanges = 0;
for (const r of csvRows) {
  const m = CATEGORY_MAP[r.category];
  const categoryId = categoryIdFor[r.category];
  if (m.budget === false || !categoryId) continue;
  const existing = budget.state.targets.find(
    (t) =>
      t.periodKey === "default" &&
      t.targetType === "category" &&
      t.taxonomyId === m.taxonomy &&
      t.categoryId === categoryId,
  );
  if (existing && cents(existing.amount) === cents(r.amount)) continue;
  budgetChanges++;
  if (DRY_RUN) {
    dry(`set default budget "${r.category}" = ${r.amount}`);
    continue;
  }
  await api("POST", "/spending/budget/targets?periodKey=default", {
    id: existing?.id ?? null,
    periodKey: "default",
    targetType: "category",
    taxonomyId: m.taxonomy,
    categoryId,
    groupId: null,
    amount: r.amount,
  });
  console.log(`Set default budget "${r.category}" = ${r.amount}`);
}
if (budgetChanges === 0) console.log("Budget targets already up to date");
if (DRY_RUN) console.log("[dry-run] done; nothing written");
