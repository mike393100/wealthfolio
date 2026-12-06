#!/usr/bin/env node
// Fill remaining descriptive fields from facts already in the repo data files /
// money plan (11 Nov 2026): asset notes and metadata, NAB card account number
// (last four only), and two plan-based goals. Idempotent (notes use a marker
// line; goals and metadata are only added when missing). Never changes values,
// quantities or cost bases. Usage: node scripts/fill-details.mjs [--api URL] [--dry-run]
const args = process.argv.slice(2);
const ai = args.indexOf("--api");
const API = `${ai === -1 ? "http://127.0.0.1:8088" : args[ai + 1]}/api/v1`;
const DRY = args.includes("--dry-run");

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

const MARK = "Details (added 6 Dec 2026 from the money plan):";
const NOTES = [
  {
    match: /^BMW X5/,
    text: `${MARK} 2017 BMW X5 xDrive30d, rego 693IV9. AAMI comprehensive policy MPA154216324: A$149.70 a month (A$1,796.47 a year; A$1,497.43 the year before), standard excess A$700 plus A$550 Flexi excess, AAMI market value A$40,000. Mike's own Feb 2026 valuation A$35,000; the money plan's sale scenario uses A$27,000 (hypothetical, not entered). No finance on the car. Overdue service and a starter-battery warning noted in the plan. The AAMI premium is inside the Insurance line of the Spending plan (typical month A$163.67), so it is not entered again as a separate recurring expense.`,
  },
  {
    match: /^Tesla Model Y/,
    text: `${MARK} 2026 Tesla Model Y L Premium AWD MY26, pearl white, rego 993A7E. Vehicle price A$79,229.15 (settlement 9 Sep 2026 paid Tesla A$72,876.15 plus A$6,353.00 GST-claimable). Novated lease through Liberty Novated Leasing, arranged by Driva: A$74,412.08 over 60 months from settlement, rent A$1,344.02 a month incl. GST, residual A$22,550.07 incl. GST. Pre-tax salary sacrifice A$377.23 a week (about A$230 a week of take-home). Likely FBT-exempt electric car (price under the 2026-27 fuel-efficient LCT threshold of A$91,661). Insurance is paid by Driva from the running-cost budget.`,
  },
  {
    match: /^Subaru Liberty/,
    text: `${MARK} AAMI policy MPA158865562, third-party property damage only: A$43.66 a month (A$523.92 a year), A$20 million liability, excess A$700, period 21 Feb 2026 to 21 Feb 2027. The overnight address on that policy was still the old Biggera Waters house when the plan was written. The plan keeps this as the cheap second car (about A$900 a year estimated registration).`,
  },
  {
    match: /^Home, 2 Brookton/,
    text: `${MARK} 2 Brookton Court, Helensvale QLD. Bought with settlement on 5 Jun 2026 at A$1,058,618 (not a new valuation). Financed by the GSB owner-occupier loan xxxx4888 (A$852,000 drawn, 6.39% variable, due 5 Jun 2056). Equity at the purchase price is about A$230,355 (A$1,058,618 less A$828,263 owing at 11 Nov 2026). Running costs from the plan: Gold Coast City Council rates about A$1,410.23 per half-year notice (about A$2,820 a year), water about A$421.41 per quarterly notice, electricity Red Energy about A$184 a month, Telstra about A$271 a month; no gas (all-electric).`,
  },
  {
    match: /^Collectr trading-card/,
    text: `${MARK} Value is Mike's reported Collectr total at 8:34 pm Brisbane time on 11 Nov 2026. The emailed Collectr export at 6:52 pm that day totalled A$27,616.54 (788 line items, 983 cards: Pokemon A$24,868.92, One Piece A$2,743.98, Star Wars: Destiny A$3.64). The Collectr subscription costs A$12.99 a month. Cost basis not recorded.`,
  },
  {
    match: /^MLC MasterKey/,
    text: `${MARK} Employer: NDRA Electrical Pty Ltd, salary A$180,000 plus 12% super. Balance A$67,032.48 as reported by Mike. Which investment option the money is in is not recorded. Concessional cap 2026-27 is A$32,500, so about A$10,900 of room remains above SG of A$21,600.`,
  },
];
// Metadata keys to add only when missing (strings, as the app stores them).
const META = [
  { match: /^Home, 2 Brookton/, add: { purchase_price: "1058618", purchase_date: "2026-06-05" } },
  { match: /^Tesla novated lease/, add: { original_amount: "74412.08", origination_date: "2026-09-09" } },
];

const assets = await api("GET", "/assets");
for (const a of assets.filter((x) => !x.instrumentSymbol)) {
  let notes = a.notes || "";
  let metadata = a.metadata && typeof a.metadata === "object" ? { ...a.metadata } : {};
  let changed = false;
  const n = NOTES.find((x) => x.match.test(a.name));
  if (n && !notes.includes(MARK)) {
    notes = notes ? `${notes}\n\n${n.text}` : n.text;
    changed = true;
  }
  const m = META.find((x) => x.match.test(a.name));
  if (m) {
    for (const [k, v] of Object.entries(m.add))
      if (metadata[k] === undefined) {
        metadata[k] = v;
        changed = true;
      }
  }
  if (!changed) continue;
  console.log(`${DRY ? "[dry-run] " : ""}update ${a.name}`);
  // name must be resent: omitting it clears it. metadata is sent whole.
  if (!DRY)
    await api("PUT", `/assets/profile/${a.id}`, { name: a.name, notes, metadata });
}

const accounts = await api("GET", "/accounts");
const nab = accounts.find((x) => x.name === "NAB credit card 9671");
if (nab && !nab.accountNumber) {
  console.log(`${DRY ? "[dry-run] " : ""}NAB card account number (last four) 9671`);
  if (!DRY) {
    await api("PUT", `/accounts/${nab.id}`, {
      id: nab.id, name: nab.name, accountType: nab.accountType, group: nab.group,
      isDefault: nab.isDefault, isActive: nab.isActive, platformId: nab.platformId,
      accountNumber: "9671", meta: nab.meta, provider: nab.provider,
      providerAccountId: nab.providerAccountId, isArchived: nab.isArchived,
      trackingMode: nab.trackingMode,
    });
  }
}

const GOALS = [
  {
    title: "Emergency buffer (3 months of must-pays)",
    description:
      "Money plan (11 Nov 2026): about A$20,000 covers three months of must-pays; A$26,000 to A$40,000 is more comfortable given the coming January pay cut and an uncertain IVF cycle. Funded here from GSB Everyday (the offset account).",
    targetAmount: 20000,
    fundFrom: "GSB Everyday (offset)",
  },
  {
    title: "Holiday fund: China and Russia trip",
    description:
      "Money plan (11 Nov 2026): about A$10,000 for a trip between February and April 2027 (exact departure date not set, so no target date). The plan funds it from the proceeds of selling the BMW X5, which has not happened, so no account is linked yet.",
    targetAmount: 10000,
    fundFrom: null,
  },
];
const goals = await api("GET", "/goals");
for (const g of GOALS) {
  if (goals.some((x) => x.title === g.title)) continue;
  console.log(`${DRY ? "[dry-run] " : ""}goal "${g.title}" A$${g.targetAmount}`);
  if (DRY) continue;
  const created = await api("POST", "/goals", {
    goalType: "custom_save_up", title: g.title, description: g.description,
    targetAmount: g.targetAmount, currency: "AUD", statusLifecycle: "active",
  });
  const acc = g.fundFrom && accounts.find((x) => x.name === g.fundFrom);
  if (acc)
    await api("PUT", `/goals/${created.id}/funding`, [
      { accountId: acc.id, sharePercent: 100, taxBucket: null },
    ]);
}
