#!/usr/bin/env node
// Apply the Subaru purchase and Taurus loan facts found in Mike's yalemm90 Gmail (6 Dec 2026).
// Sources: Taurus "Pre-executed credit contract.pdf" (msg 1747bd0642a97824, "Taurus loan 10550126:
// Documents for review", 11 Sep 2020), Taurus "Congratulations on the purchase of your new vehicle"
// (msg 1747bd46b889fb42), Zupps Mt Gravatt Mitsubishi purchase email (msg 1747bc417d1c91ca).
// Purchase price A$25,000 is Mike's statement (6 Dec 2026): no email states a total price.
// The loan stays MANUAL (no schedule) so the known balances from the Taurus payout letters are not overridden.
// Run after import-subaru-taurus-loan.mjs. Idempotent. Usage: node scripts/apply-subaru-contract.mjs [--api URL] [--dry-run]
const args = process.argv.slice(2);
const ai = args.indexOf("--api");
const BASE = ai === -1 ? "http://127.0.0.1:8088" : args[ai + 1];
const API = `${BASE}/api/v1`;
const DRY = args.includes("--dry-run");
const SUBARU = "1e7a3553-b8c1-45a6-aa08-d90d822c1471";
const LOAN = "49c4dcd4-7a6a-4c70-b1fd-9d664532ad32";

const call = async (method, path, body) => {
  const res = await fetch(`${API}${path}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
};

const SUBARU_MARK = "Purchase (11 Sep 2020):";
const subaruHead = `${SUBARU_MARK} bought from Zupps Mt Gravatt Mitsubishi (Southeast Automotive Group Pty Ltd, 1332 Logan Road, Mt Gravatt QLD 4122) on 11 Sep 2020 for A$25,000 (price as told by Mike on 6 Dec 2026; no email states the total price). Of that, Taurus paid A$13,195.00 to Zupps and A$1,301.00 to Taurus/introducer costs out of its A$14,496.00 loan, so roughly A$11,800 came from other funds (an inference, not a document). 2016 Subaru Liberty 3.6R MY16 4D Sedan CVT, VIN JF1BNFKC2GG011641, registration OGT136 at purchase, QMY90 from Oct 2021. Zupps also sold a mechanical protection plan (plan no. 17437414). Sources: Zupps email 'Thank you for purchasing your Subaru from Zupps Mt Gravatt Mitsubishi' 11 Sep 2020 (msg 1747bc417d1c91ca); Taurus credit contract dated 11 Sep 2020 (msg 1747bd0642a97824); NRMA policy start 11 Sep 2020. Financed by Taurus Motor Finance loan 10550126 (see that liability), paid in full 14 Aug 2025. Value A$20,000 is Mike's February 2026 estimate (as of 2026-02-16); no finance now.`;

const LOAN_NOTES_HEAD = `Taurus Motor Finance loan 10550126, secured on the 2016 Subaru Liberty 3.6R MY16 (VIN JF1BNFKC2GG011641), bought from Zupps Mt Gravatt Mitsubishi on 11 Sep 2020. Contract terms (Taurus pre-executed credit contract, 11 Sep 2020, msg 1747bd0642a97824): amount of credit A$14,496.00 (A$13,195.00 paid to Zupps, A$1,301.00 to Taurus); interest rate 5.61% a year; 60 monthly repayments of A$282.63; total repayments A$16,957.80; total interest A$2,161.80; credit fees A$1,595 (establishment 395, origination 900, PPSR 6, A$5 monthly account fee; early-termination fee up to A$750, declining); introducer A.P. Eagers. Paid in full 14 Aug 2025 (about 5 years after the loan started; the 60-payment term would have ended Sep 2025). Balances recorded below: the opening balance is the amount of credit; the others are from Taurus payout letters. No balances between them are invented.`;

const getDetail = async (id) => (await call("GET", "/alternative-holdings")).find((h) => h.id === id);

// Subaru
const s = await getDetail(SUBARU);
const tail = (s.notes || "").includes("Details (added 6 Dec 2026") ? (s.notes || "").slice(s.notes.indexOf("Details (added 6 Dec 2026")) : "";
const subaruNotes = `${subaruHead}${tail ? "\n\n" + tail : ""}`;
const subMeta = { ...(s.metadata || {}), purchase_price: "25000", purchase_date: "2020-09-11" };
const subDone = (s.notes || "").includes(SUBARU_MARK) && s.metadata?.purchase_price === "25000";
console.log(subDone ? "Subaru: already up to date" : `${DRY ? "[dry-run] " : ""}Subaru: set purchase price A$25,000 on 2020-09-11 and notes`);
if (!subDone && !DRY) await call("PUT", `/alternative-assets/${SUBARU}/metadata`, { name: s.name, metadata: subMeta, notes: subaruNotes });

// Loan
const l = await getDetail(LOAN);
const loanDone = (l.notes || "").startsWith("Taurus Motor Finance loan 10550126, secured on the 2016 Subaru Liberty 3.6R MY16 (VIN JF1BNFKC2GG011641), bought from Zupps") && Number(l.loan?.originalAmount) === 14496;
if (loanDone) console.log("Loan: already up to date");
else {
  const rest = (l.notes || "").includes("\n\n2022-11-14") ? (l.notes || "").slice(l.notes.indexOf("2022-11-14")) : "";
  const opening = `2020-09-11: A$14496.00. Opening balance = amount of credit under the Taurus contract dated 11 Sep 2020 (msg 1747bd0642a97824).`;
  const notes = `${LOAN_NOTES_HEAD}\n\n${opening}\n\n${rest}`.trim();
  console.log(`${DRY ? "[dry-run] " : ""}Loan: set original amount 14496, start 2020-09-11, rate 5.61, notes, opening balance`);
  if (!DRY) {
    // Loan terms go through the SetTerms action (the details update refuses loan keys such as tracking_mode, so only sub_type is sent there).
    await call("PUT", `/alternative-assets/${LOAN}/metadata`, { name: l.name, metadata: { sub_type: l.metadata.sub_type }, notes });
    await call("POST", `/loans/${LOAN}/actions`, { type: "set_terms", originalAmount: 14496, originationDate: "2020-09-11", interestRate: 5.61 });
    await call("POST", `/loans/${LOAN}/actions`, { type: "confirm_balance", date: "2020-09-11", balance: 14496 });
  }
}


