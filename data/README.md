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
