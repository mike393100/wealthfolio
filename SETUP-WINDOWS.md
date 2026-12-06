# Running Wealthfolio (web mode) on Windows — Mike's setup

## One-time prerequisites

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements --override "--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Rustlang.Rustup -e --accept-source-agreements --accept-package-agreements
winget install --id StrawberryPerl.StrawberryPerl -e --accept-source-agreements --accept-package-agreements
npm install -g pnpm@10.34.9
```

Strawberry Perl is required: the server bundles SQLCipher with vendored
OpenSSL, whose build runs `perl ./Configure` (`Command 'perl' not found`
otherwise). Git for Windows' MSYS perl is not a reliable substitute.

Open a new terminal afterwards (so `cargo` from `%USERPROFILE%\.cargo\bin` is on
PATH). The first `cargo` run in the repo installs Rust 1.99.1 from
`rust-toolchain.toml`. The repo pins Node 24.22.2 (`.node-version`); Node 26
also worked.

```powershell
cd C:\Users\yalem\code\wealthfolio
pnpm install --frozen-lockfile
pnpm build:types
```

## `.env.web` (gitignored — never commit it)

Copy `.env.web.example` to `.env.web` and set:

- `WF_LISTEN_ADDR=127.0.0.1:8088` — loopback only, so no login is required.
  Binding to a non-loopback address requires `WF_AUTH_PASSWORD_HASH`.
- `WF_DATA_DIR=C:/Users/yalem/AppData/Local/wealthfolio-web` and comment out
  `WF_DB_PATH` (the database and encrypted secrets live there, outside git).
- `WF_SECRET_KEY` — a fresh random 32-byte base64 key:

  ```powershell
  $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
  ```

  Keep this key: it encrypts stored secrets. Losing it makes them unreadable.

## Start

```powershell
cd C:\Users\yalem\code\wealthfolio
pnpm run dev:web
```

Open http://localhost:1420. The API is http://127.0.0.1:8088/api/v1. The first
start compiles the Rust server and takes a while.

To run it detached with a log file:

```powershell
Start-Process cmd.exe -ArgumentList '/c','pnpm run dev:web > C:\Users\yalem\code\wealthfolio-logs\dev-web.log 2>&1' -WorkingDirectory C:\Users\yalem\code\wealthfolio -WindowStyle Hidden
```

Stop it by ending the `node`, `cargo` and `wealthfolio-server` processes (Task
Manager, or `Get-Process wealthfolio-server,node | Stop-Process`, which also
stops any other Node processes).

## Windows fix on this branch

`scripts/dev-web.mjs` and `apps/frontend/scripts/dev-addon-sandbox.mjs` spawn
`pnpm` without a shell, which fails on Windows (`spawn pnpm ENOENT`) because
pnpm is a `.cmd` shim. This branch runs those spawns through a shell on Windows
only.

## Data

See `data/README.md` for the IG holdings CSV and
`scripts/import-ig-holdings.mjs`.
