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

---

# Net worth — money plan balance sheet (snapshot 2026-11-11)

`net-worth-plan-2026-11-11.csv` is the balance-sheet section of Mike's money
plan (Page "Mike's money plan", canvas 13ae465b, snapshot 11 Nov 2026). Columns:
`kind,name,type,amount,currency,as_of,rate_pct,source,comment`. Amounts are
copied unchanged; each row's `source` says where the figure came from. In the
app, every item's notes hold the row's comment, as-of date and source.

| Row                                    | Amount (A$)  | As of      | In Wealthfolio                                                   |
| -------------------------------------- | ------------ | ---------- | ---------------------------------------------------------------- |
| GSB home loan xxxx4888                 | 828,263.42   | 2026-11-11 | Liability, type Mortgage, 6.39%, linked to the home              |
| Tesla novated lease (Liberty / Driva)  | 100,503.23   | 2026-11-11 | Liability, type Other (no lease type), linked to the Tesla asset |
| NAB credit card 9671                   | 0.00         | 2026-11-11 | Credit Card account (group "Credit cards"), no activity          |
| Home, 2 Brookton Court Helensvale      | 1,058,618.00 | 2026-06-05 | Property (residence)                                             |
| Tesla Model Y (novated lease) - offset | 100,503.23   | 2026-11-11 | Vehicle (car) — derived, see below                               |
| BMW X5 xDrive30d 693IV9                | 40,000.00    | 2026-11-11 | Vehicle (car)                                                    |
| Subaru Liberty 3.6R QMY90              | 20,000.00    | 2026-02-16 | Vehicle (car)                                                    |
| Collectr trading-card collection       | 39,561.00    | 2026-11-11 | Collectible                                                      |
| MLC MasterKey Business Super           | 67,032.48    | 2026-11-11 | Other asset (no super/retirement type)                           |
| GSB Everyday (offset)                  | 15,433.16    | 2026-11-11 | Cash account, group "Bank cash", one opening-balance deposit     |
| Other bank cash (… six accounts)       | 3,961.00     | 2026-11-11 | Cash account, group "Bank cash", one opening-balance deposit     |
| Physical cash                          | 10,000.00    | 2026-11-11 | Cash account, group "Bank cash", one opening-balance deposit     |

CSV totals: assets **1,355,108.87**, liabilities **928,766.65**, net
**426,342.22**.

## Read before relying on the numbers

- **Tesla: the vehicle value is derived, not a market value.** The plan treats
  the novated-lease car as near-zero equity, so the Tesla asset is set equal to
  the lease balance (A$100,503.23) and the two cancel. The lease figure itself
  is contractual: 58 remaining rents × A$1,344.02 + A$22,550.07 residual.
  Delete both Tesla items if you would rather ignore the lease.
- **BMW X5** is entered at the AAMI market value A$40,000. Mike's own Feb 2026
  valuation was A$35,000, and the plan's sale scenario uses A$27,000 (a
  hypothetical sale, not entered).
- **Home** is the 5 Jun 2026 settlement (purchase) price, not a valuation. It is
  entered as a valuation on that date only: the app requires a purchase date
  before the valuation date, so no separate purchase price is stored.
- **Home loan** is a manual liability: original A$852,000, drawn 2026-06-05,
  6.39%, balance A$828,263.42 on 2026-11-11. Automatic schedule calculation is
  off, so the balance stays at the plan's figure until a new balance is
  recorded (repayments since 11 Nov are not reflected). Wealthfolio has **no
  offset-account field**; the GSB Everyday offset is stated in the loan's
  notes. ("Paid from" is a payment account, not an offset, and was not set.)
- **NAB credit card** has a A$6,000 limit. Accounts have no notes field, so
  the limit is recorded here only.
- **Bank cash is one combined line** for CBA 3288, CBA 4574, CBA DI, NAB
  Savings, NAB Visa and NAB ABN (A$3,961): the plan has no per-account
  balances. The opening-balance deposits are dated 2026-11-11 and say "not
  bank data". The cash accounts are **not** enrolled in Spending, so the
  December plan spending (Household cashflow account) is not counted twice.
- **Stale dates:** the Subaru (Feb 2026 estimate) and the home (Jun 2026)
  show under "Needs attention" as not updated in 90 days.
- **Missing:** per-account bank balances; any GSB/CBA/NAB transactions; the
  older Australian Retirement Trust super account (may still exist); a current
  home valuation; the X5 sale proceeds (only if sold); loan repayments after
  11 Nov 2026.

## Re-import via script

With the web server running on 127.0.0.1:8088:

```sh
node scripts/import-net-worth-plan.mjs --dry-run   # show what would change, write nothing
node scripts/import-net-worth-plan.mjs             # create what is missing
```

Items and accounts are matched by name and created only if missing; the
opening deposits go through the import duplicate check. Existing items are
never revalued: if a value in the app differs from the CSV, the script prints
a note and leaves it (a later valuation entered in the app wins). Only notes
and liability links are brought back in line. A second run changes nothing.
To load a new snapshot, record new valuations/balances in the app (Update
value / Confirm balance) rather than re-running with a new CSV.

---

# Subaru Liberty and its Taurus Motor Finance loan

`subaru-taurus-loan.csv` holds the figures found in Mike's yalemm90 Gmail for
the 2016 Subaru Liberty 3.6R MY16 (VIN JF1BNFKC2GG011641) and the Taurus Motor
Finance loan 10550126 secured on it. Columns:
`kind,name,type,as_of,amount,source,comment`. Amounts are copied unchanged; each
row's `source` names the email (message id) and attachment.

| Row                                 | Amount (A$) | As of      | Source                                                      | In Wealthfolio                                                      |
| ----------------------------------- | ----------- | ---------- | ----------------------------------------------------------- | ------------------------------------------------------------------- |
| Taurus loan 10550126 — payout quote | 9,110.95    | 2022-11-14 | Taurus payout letter emailed 2022-11-07                     | Liability (Auto loan, manual), first value                          |
| Taurus loan 10550126 — payout quote | 2,138.09    | 2025-01-16 | Taurus payout letter dated 9 Jan 2025                       | Recorded balance (Confirm balance)                                  |
| Taurus loan 10550126 — paid in full | 0.00        | 2025-08-14 | Taurus "Acknowledgement of Final Payment" dated 18 Aug 2025 | Close loan (confirmed zero)                                         |
| Subaru Liberty — asset note         | —           | 2020-09-11 | NRMA comprehensive insurance documents dated 2020-09-11     | Notes and **inferred** purchase date on "Subaru Liberty 3.6R QMY90" |

## Read before relying on the numbers

- **A$9,110.95 is the earliest known balance, not the original loan amount.**
  The loan is a manual liability with no original amount, start date, interest
  rate or schedule, because none of them is known. The loan page's "Paid down
  A$9,110.95 (100%)" counts from that first known balance only.
- The 2022 and 2025 figures are **payout quotes**, not statement balances.
- **Payoff:** the loan is closed with a confirmed zero on 2025-08-14. A manual
  loan has no payoff-date field, so the date is also stated in the notes.
- **History:** each balance is a dated value, so point-in-time net worth
  (`/net-worth?date=…`) includes the loan from 2022-11-14 to 2025-08-13 and
  shows A$0 from 2025-08-14. The **net-worth history chart starts at the first
  account valuation (31 Oct 2026)**, so the loan's 2022–2025 balances do not
  appear on that chart; the loan's own page charts them. Before 2026-02-16 the
  Subaru itself has no value in the app (its only value is Mike's Feb 2026
  estimate of A$20,000), so earlier point-in-time net worth shows the debt
  without the car.
- **Subaru:** the existing vehicle keeps its name and its A$20,000 value
  (2026-02-16). It is not renamed because `import-net-worth-plan.mjs` matches it
  by name. Its notes add the VIN, model year and registration history. Purchase
  date **2020-09-11 is inferred** from the first insurance policy and has no
  price, so it adds no value to history. **No purchase price is entered.** The
  loan is linked to the car.
- **Missing:** the loan contract, original amount, start date, interest rate,
  term and repayments; the car's purchase price and actual purchase date. Where
  to look: the Taurus self-service portal
  (https://self-service.taurusmotor.com.au), the m.yale@live.com mailbox, and
  bank statements around September 2020.

## Re-import via script

With the web server running on 127.0.0.1:8088, and after
`import-net-worth-plan.mjs` (it creates the Subaru):

```sh
node scripts/import-subaru-taurus-loan.mjs --dry-run   # show what would change, write nothing
node scripts/import-subaru-taurus-loan.mjs             # create what is missing
```

The liability is matched by name and created only if missing; each balance is
matched by date, and one that differs in the app is reported, not overwritten.
The Subaru's notes are appended below the money-plan note (that importer keeps
the appended text). A second run changes nothing.

# Classification and details (6 Dec 2026)

`scripts/classify-holdings.mjs` tags every holding through the REST API
(asset class, GICS sector, region, instrument type) and writes asset notes.
`scripts/fill-details.mjs` adds descriptive notes and metadata for the home,
cars, super and collection, the NAB card's last four digits, and two goals
taken from the 11 Nov 2026 money plan. Both are idempotent and support
`--dry-run`. Neither changes quantities, prices or cost bases.

- Gold: Commodities > Precious Metals > Gold, sector Gold (Materials), Physical
  Gold / Silver. Silver and ETPMAG: Precious Metals > Silver, sector Silver
  (Materials). ETPMAG is an ETC (Commodity ETP), region Australia (ASX listing).
- BTC: Digital Assets > Cryptocurrencies > Payments / Store of Value.
- Two custom categories, so no value is "Unknown": Regions > "Global (not
  country-specific)" (gold, silver, BTC) and Sectors > "Crypto (no GICS
  sector)" (BTC). Delete them in Settings > Taxonomies to undo.
- SpaceX: Aerospace & Defense (US). Tesla: Automobile Manufacturers (US).
  NVIDIA: Semiconductors (US). NEXTDC: Internet Services & Infrastructure (AU).
- Risk category is NOT set (a judgement call for Mike).
- Gotcha: `PUT /assets/profile/{id}` clears the asset name if `name` is omitted,
  so the scripts always resend it.
- The Income tab (Insights > Income) only sums DIVIDEND and INTEREST
  activities. Salary and reimbursements are in the Spending tab (income
  categories), entered as a typical-month snapshot dated 1 Dec 2026.


## Real IG, Subaru and payslip facts (6 Dec 2026, round 2)

Read from Mike's yalemm90 Gmail (read-only). Scripts are idempotent; back up the app database first.

- `data/ig-share-trading-2026-12-06.csv` + `scripts/replace-ig-placeholders.mjs`: the real IG Share Trading ledger from the IG statement PDFs: deposits A$5,000 (11 Aug), A$5,000 (14 Aug), A$10,000 (28 Aug), A$7,000 (24 Sep), A$7,500 (24 Nov); SpaceX 25 + 25 + 50 (11/14/28 Aug), Tesla 13 (24 Sep), NEXTDC 15 (28 Oct), NVIDIA 21 (27 Nov). Foreign trades use the A$ amount on the statement, so cash ends at A$27.07. ETPMAG 43 @ A$63.44 is Mike's figure with an approximate date (no contract note in Gmail). The old placeholder balancing deposit (A$36,250.50) and guessed buy dates are deleted by the script.
- `scripts/apply-subaru-contract.mjs`: Subaru bought 11 Sep 2020 from Zupps Mt Gravatt Mitsubishi for A$25,000 (price from Mike; no email states it); Taurus loan 10550126 amount A$14,496.00, 5.61%, 60 monthly repayments of A$282.63 (Taurus credit contract, msg 1747bd0642a97824). The loan stays manual so the Taurus payout-letter balances are kept (opening balance 14,496.00 on 11 Sep 2020, then 9,110.95, 2,138.09, 0.00).
- `scripts/add-evidence-notes.mjs`: records the Gmail evidence in asset notes (IG lots, MLC payslip details, BTC/Bitget findings, no metals receipts).
- Payslips (Xero, NDRA Electrical, weekly): net A$2,474.54 a week to 9 Sep 2026, A$2,244.35 from 16 Sep (novated lease starts), A$2,244.31 on 2 Dec. NOT entered as income: expenses only exist as a December 2026 plan month, so earlier months would show fake surpluses, and the Income tab only counts dividends and interest.
