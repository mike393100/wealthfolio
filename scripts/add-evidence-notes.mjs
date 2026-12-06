#!/usr/bin/env node
// Record what the 6 Dec 2026 Gmail search found (IG statements, payslips, Bitget) in the asset notes.
// Idempotent: each paragraph carries a marker and is only added once. Usage: node scripts/add-evidence-notes.mjs [--api URL] [--dry-run]
const args = process.argv.slice(2);
const ai = args.indexOf("--api");
const BASE = ai === -1 ? "http://127.0.0.1:8088" : args[ai + 1];
const API = `${BASE}/api/v1`;
const DRY = args.includes("--dry-run");
const call = async (method, path, body) => {
  const res = await fetch(`${API}${path}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
};
const MARK = "Gmail evidence (6 Dec 2026):";

const MARKET = {
  NXT: { replace: ["Buy date and price are placeholders (A$6.10 on 1 Nov 2026); fees unknown.", `${MARK} bought 28 Oct 2026 10:22 (market order) 15 @ A$6.10 = A$91.50, no dealing charges (IG statement 28 Oct 2026).`] },
  ETPMAG: { replace: ["Buy date approx. 3 Dec 2026, unconfirmed; fees unknown.", `${MARK} 43 @ A$63.44 = A$2,727.92 as told by Mike. No IG contract note for it was in Gmail on 6 Dec, so the buy date (between 1 and 5 Dec 2026; shown as 3 Dec) is approximate and fees are assumed 0. IG cash of A$2,754.99 on 1 Dec less A$2,727.92 = A$27.07, which matches Mike's IG balance.`] },
  SPCX: { append: `\n\n${MARK} 100 shares bought through IG in three lots (IG statements): 11 Aug 2026 25 @ US$136.08 (A$4,855.49), 14 Aug 2026 25 @ US$142.29 (A$5,064.35, rate 1.4237), 28 Aug 2026 50 @ US$140.43 (A$9,824.30, rate 1.3992); no dealing charges. IG's own cost line is US$13,980.69; the three lots add to US$13,980.75 (US$0.06 rounding).` },
  TSLA: { append: `\n\n${MARK} 13 shares bought 24 Sep 2026 10:30 (limit) @ US$379.69 = A$7,066.82, rate 1.4317, no dealing charges (IG statement 24 Sep 2026).` },
  NVDA: { append: `\n\n${MARK} 21 shares bought 27 Nov 2026 23:00 (limit) @ US$152.73 = A$4,842.55, rate 1.5099, no dealing charges (IG statement 27 Nov 2026; IG cost US$3,207.29).` },
  BTC: { append: `\n\n${MARK} no spot-purchase receipt and nothing that settles 0.22 versus 0.32 BTC. Bitget emails show: a deposit of 0.02952784 BTC on 31 Aug 2026, a withdrawal of 0.0557439 BTC on 24 Jan 2026, and on 3 Dec 2026 a BTCUSDT futures long of 0.5000 BTC (10x leverage) liquidated at US$52,949.1. That futures position was a leveraged contract, not BTC owned outright. Bitget also liquidated a SUIUSDT futures position on 21 Nov 2026. The quantity was NOT changed.` },
  XAU: { append: `\n\n${MARK} no receipt, invoice or dealer order for the gold was found (only Perth Mint marketing newsletters), so the cost basis and date remain placeholders.` },
  XAG: { append: `\n\n${MARK} no receipt, invoice or dealer order for the silver was found (only Perth Mint marketing newsletters), so the cost basis and date remain placeholders.` },
};

const assets = await call("GET", "/assets");
const find = (sym) => assets.find((x) => (x.instrumentSymbol || x.displayCode) === sym && x.kind !== "FX") || assets.find((x) => (x.displayCode || "").startsWith(sym));
const ID = { BTC: "6b78348e-81b5-4fa3-b8e0-50a23c0c997a", XAU: "cf98498d-c53e-4cdf-9815-44035499e1ef", XAG: "2f7bc09d-333f-4e13-9e9d-b41227ec1cd3" };
for (const [sym, p] of Object.entries(MARKET)) {
  const a = ID[sym] ? assets.find((x) => x.id === ID[sym]) : find(sym);
  if (!a) { console.log(`skip ${sym}: not found`); continue; }
  let notes = a.notes || "";
  if (notes.includes(MARK)) { console.log(`${sym}: already done`); continue; }
  if (p.replace) { if (!notes.includes(p.replace[0])) { console.log(`${sym}: placeholder sentence not found, appending`); notes += `\n\n${p.replace[1]}`; } else notes = notes.replace(p.replace[0], p.replace[1]); }
  else notes += p.append;
  console.log(`${DRY ? "[dry-run] " : ""}${sym}: notes updated`);
  if (!DRY) await call("PUT", `/assets/profile/${a.id}`, { name: a.name, notes });
}

// MLC super
const MLC = "659b7de2-ea7e-4579-a798-d60997b92f73";
const m = (await call("GET", "/alternative-holdings")).find((h) => h.id === MLC);
if ((m.notes || "").includes(MARK)) console.log("MLC: already done");
else {
  const add = `\n\n${MARK} Xero payslips from NDRA Electrical (e.g. week ending 30 Nov 2026, paid 2 Dec 2026) pay super guarantee A$415.38 a week (12% of A$3,461.54) into 'MLC MasterKey Business Super (including MLC MasterKey Personal Super)', member/account no. 54573078; employer contributions this financial year to 30 Nov 2026 are A$9,553.74. No email names the investment option, so it is still unknown. Balance A$67,032.48 is Mike's reported figure; no member statement was found in Gmail.`;
  console.log(`${DRY ? "[dry-run] " : ""}MLC: notes updated`);
  if (!DRY) await call("PUT", `/alternative-assets/${MLC}/metadata`, { name: m.name, metadata: m.metadata || {}, notes: (m.notes || "") + add });
}

