# IG Share Trading holdings (snapshot 2026-12-06)

`ig-holdings-2026-12-06.csv` holds Mike's IG Australia share holdings in
Wealthfolio's activity import format (same columns as
`apps/frontend/public/sample-import.csv`).

| Symbol    | Qty | Price          | Date       | Date status              |
| --------- | --- | -------------- | ---------- | ------------------------ |
| SPCX      | 100 | 139.8069 USD   | 2026-11-01 | **placeholder**          |
| TSLA      | 13  | 379.69 USD     | 2026-11-01 | **placeholder**          |
| NVDA      | 21  | 152.728095 USD | 2026-11-27 | real (cost A$4,842.55)   |
| ETPMAG.AX | 43  | 63.44 AUD      | 2026-12-03 | approximate, unconfirmed |
| NXT.AX    | 15  | 6.10 AUD       | 2026-11-01 | **placeholder**          |

Plus one AUD `DEPOSIT` of 36,250.50 on 2026-10-31.

## Caveats — read before relying on the numbers

- **Fees are unknown** for every trade except NVDA (IG showed no dealing
  charges) and are recorded as 0. Real fees will lower cash / raise cost basis.
- **Placeholder dates**: SPCX, TSLA and NXT.AX use 2026-11-01 because the real
  buy dates are unknown. ETPMAG.AX's 2026-12-03 is approximate. Performance
  history before the real dates is not meaningful.
- **FX**: USD buys carry `fxRate` 1.5098572315 (AUD per USD) so their cash is
  settled in AUD, as IG does. That rate is implied by the real NVDA trade
  (A$4,842.55 / US$3,207.29). For SPCX and TSLA the real conversion rate is
  unknown; the NVDA rate is an assumption.
- **The deposit is not a real record.** It only makes the account's cash end at
  A$27.07 (the IG balance on 2026-12-06): 36,250.50 − 36,223.43 of buys ≈
  A$27.07. Replace it with the real deposit history when available.

When you know a real date, fee or FX rate, edit the activity in the app (or fix
the CSV, delete the account's activities, and re-import).

## Re-import in the UI

1. Start the app (`pnpm run dev:web`, see `SETUP-WINDOWS.md`) and open
   http://localhost:1420.
2. Settings → Accounts → add **IG Share Trading** (type Securities, currency
   AUD, group "IG Australia", tracking mode Transactions) if it doesn't exist.
3. Activities → Import → choose the account and this CSV. The columns map
   automatically (date, type, symbol, quantity, unit_price, currency, fee,
   amount, comment, fxRate). Review and confirm.

## Re-import via script

With the web server running on 127.0.0.1:8088:

```sh
node scripts/import-ig-holdings.mjs --dry-run   # validate only
node scripts/import-ig-holdings.mjs             # create account if missing, import
```

The script uses the same REST endpoints as the import wizard
(`/api/v1/activities/import/check`, then `/api/v1/activities/import`). Rows the
server reports as duplicates of existing activities are skipped, so running it
twice does not double the holdings.

---

# Physical metals and Bitcoin (snapshot 2026-12-06)

`physical-and-crypto-2026-12-06.csv` adds holdings Mike already owns outside
IG. It uses the same activity-import columns plus an `account` column (rows go
to the account named there) and an `isExternal` column.

| Account         | Symbol  | Type   | Qty     | Unit               | Placeholder price | Priced by (Yahoo) |
| --------------- | ------- | ------ | ------- | ------------------ | ----------------- | ----------------- |
| Physical Metals | XAU     | METAL  | 3       | troy oz            | 3783.30 USD       | `GC=F`            |
| Physical Metals | XAG     | METAL  | 38.5809 | troy oz (= 1.2 kg) | 45.683 USD        | `SI=F`            |
| Crypto          | BTC-AUD | CRYPTO | 0.22    | BTC                | 66424.47 AUD      | `BTC-AUD`         |

Both accounts are AUD Securities accounts with tracking mode Transactions
(groups "Physical" and "Crypto").

- **Gold and silver** use Wealthfolio's `METAL` instrument type (symbols `XAU`,
  `XAG`, quoted in USD). The Yahoo provider prices them with the COMEX
  front-month futures `GC=F` / `SI=F`, which are USD per troy ounce — close to,
  but not exactly, spot. The app converts USD to AUD with its own FX rate.
  Silver: 1.2 kg ÷ 31.1034768 g/oz = **38.5809 troy oz**; the quantity must be in
  ounces because the price is per ounce.
- **Bitcoin** uses `BTC-AUD`, so the quote is already in AUD.
- The native "alternative asset" precious-metal type was not used: it is a
  manual lump-sum valuation with no quantity and no live price.

## Caveats — cost basis and dates are placeholders

- Every row is a `TRANSFER_IN` of an asset (external, fee 0): it adds the
  holding without a purchase and without touching cash, so both accounts hold
  A$0 cash.
- **Cost basis unknown**: each unit price is the market price the app had on
  2026-12-06 (gold and silver: Yahoo's Fri 2026-12-04 close; BTC: Yahoo's price
  at import time). This is not Mike's real cost, so gain/loss on these three
  holdings means nothing until the real cost is entered.
- **Date unknown**: 2026-12-06 is the date the holdings were recorded, not
  the date they were bought. Performance history before it is empty.
- **Fees** are unknown/not applicable (already-held metal and BTC) and recorded
  as 0.

To fix: edit each transfer in the app (Activities), or correct the CSV, delete
the account's activities and re-import.

## Import

```sh
node scripts/import-physical-and-crypto.mjs --dry-run   # validate only
node scripts/import-physical-and-crypto.mjs             # create accounts if missing, import
```

Same endpoints as the IG script; rows already imported are skipped. In the UI
import wizard, map the `account` column and match its values to the two
accounts.

---

# Income and spending — money plan snapshot (December 2026)

`spending-income-plan-2026-12.csv` is Mike's **typical month** from his money
plan (11 Nov 2026, "Where your money goes", July–11 Nov 2026 average). It is a
**snapshot, not bank data**: there are no bank transactions here, only one row
per income or spending category with the plan's monthly amount. Columns:
`date,type,category,amount,currency,account,comment`. Amounts are copied from
the plan unchanged; the `comment` on each row says what makes up the figure and
which account pays it, where the plan says.

All rows go to one CASH account, **Household cashflow (plan snapshot)** (AUD,
tracking mode Transactions, group "Cashflow"), which is enrolled in Spending.
Mike's real banks (GSB Everyday / home-loan offset, NAB, CBA) are **not**
created: the plan has category totals only and the paying account is unknown
for most items.

| CSV category                    | Type       | Amount (A$) | Wealthfolio category (taxonomy)                   | Budget target (A$/month) |
| ------------------------------- | ---------- | ----------- | ------------------------------------------------- | ------------------------ |
| Salary (NDRA take-home)         | DEPOSIT    | 9,725.34    | Salary (NDRA take-home) — custom (Income)         | 9,725.34 (income)        |
| Reimbursements (people credits) | DEPOSIT    | 795.00      | Reimbursements (people credits) — custom (Income) | 795.00 (income)          |
| Plan balancing (excluded)       | DEPOSIT    | 431.55      | Plan balancing (excluded) — custom (Income)       | none                     |
| Home loan                       | WITHDRAWAL | 5,185.11    | Home loan — custom (Spending)                     | 5,185.11                 |
| One-offs                        | WITHDRAWAL | 1,161.52    | One-offs — custom (Spending)                      | 1,161.52                 |
| Shopping                        | WITHDRAWAL | 1,103.78    | Shopping — seeded (Spending)                      | 1,103.78                 |
| Utilities                       | WITHDRAWAL | 1,000.87    | Bills & Utilities — seeded (Spending)             | 1,000.87                 |
| Other                           | WITHDRAWAL | 581.13      | Other — custom (Spending)                         | 581.13                   |
| Subscriptions                   | WITHDRAWAL | 565.69      | Subscriptions — custom (Spending)                 | 565.69                   |
| Health                          | WITHDRAWAL | 465.41      | Health & Wellness — seeded (Spending)             | 465.41                   |
| Car and transport               | WITHDRAWAL | 311.95      | Car and transport — custom (Spending)             | 311.95                   |
| Groceries                       | WITHDRAWAL | 271.49      | Groceries — seeded (Spending)                     | 271.49                   |
| Insurance                       | WITHDRAWAL | 163.67      | Insurance — custom (Spending)                     | 163.67                   |
| Eating out                      | WITHDRAWAL | 84.68       | Food & Dining — seeded (Spending)                 | 84.68                    |
| SPER                            | WITHDRAWAL | 56.59       | SPER — custom (Spending)                          | 56.59                    |

Monthly totals: income **10,520.34**, spending **10,951.89**, surplus
**−431.55** (the plan's typical month runs A$431.55 behind).

Why some categories are custom: Spending budgets only take **top-level**
categories. The seeded "Utilities", "Subscriptions" and the insurance
categories are sub-categories (under Housing, Bills, Health/Transport), so
budgeting them would merge several plan lines into one parent. Custom
top-level categories keep every plan line separate and traceable. Custom
categories carry the description "From Mike's 11 Nov 2026 money plan…".

## Read before relying on the numbers

- **Dates are placeholders.** Each typical-month amount is dated 2026-12-01
  (home loan 2026-12-05, its instalment date) so December 2026 shows one plan
  month. They are not real transaction dates.
- **Budget targets = the plan's typical month, not recommended targets.** They
  are set as _default_ monthly targets (Budget → Defaults), so they apply to
  every month without an override. Change them when Mike sets real targets.
- **Plan balancing (excluded)** is not real money. The DEPOSIT of 431.55 on
  2026-11-30 exists only so the account's cash ends at exactly A$0.00 after the
  December entries, so net worth is not distorted. Its category is in
  Spending's excluded categories, **but Wealthfolio applies exclusions to
  spending categories only**: November 2026 therefore shows A$431.55 of income.
  December is unaffected (income 10,520.34, spending 10,951.89).
- **Pay cut from January 2027** (size unknown) is noted in the salary row's
  comment only. It is not modelled: January onwards still uses the default
  targets above.
- Missing: the real bank accounts, real transactions and dates, how much each
  bank pays, the Umart A$2,500 refund (pending) and the January pay cut.

## Re-import via script

With the web server running on 127.0.0.1:8088:

```sh
node scripts/import-spending-plan.mjs --dry-run   # show what would change, write nothing
node scripts/import-spending-plan.mjs             # create/enrol account, categories, import, assign, budget
```

Each step is create-if-missing or update-if-different: the account and custom
categories are found by name/key, the server's duplicate check skips rows
already imported, category assignments and budget targets are only written
when they differ. A second run changes nothing. To load a new snapshot, delete
the account's activities first (amounts/dates differ, so they would be added
alongside the old ones) and point `--csv` at the new file.
