# VazhaiKanakku 🍌

A free, offline-first banana harvest and accounting app (React Native + Expo + TypeScript, run with Bun).
Frontend only: no backend, no cloud, no database engine. All data lives in JSON files on the device.

## Run

```bash
bun install
bun run start        # Expo dev server (scan with Expo Go or use an emulator)
bun run check        # typecheck + tests
```

## What it does

Profiles and roles, farms, banana varieties, brokers and incharges, per-broker deductions, daily rates (append-only history),
harvest sessions, slots (1 slot = exactly 5 Thaars), Thaar weighing, commissions, expenses with one-time allocation,
revisioned settlements, digital confirmations, English/Tamil/bilingual PDF invoices, payments, 10 reports, activity logs,
JSON backup/restore and CSV export.

## Principles

- No dummy data: every record is entered by the user.
- Money and weights are decimal-safe (`decimal.js`), stored as strings.
- Each harvest keeps its own rate and deduction snapshot; approved settlements lock the harvest.
- Writes are crash-safe (temp file, backup copy, validated read, corrupt files set aside, never deleted).
- Local profiles identify who is using the app. They are **not** secure authentication.

## Limits

Data exists only on the device. Uninstalling or losing the phone loses it, so export backups regularly.
There is no cloud sync and two phones cannot share live records.

## Layout

`app/` routes (Expo Router) · `src/features` business actions · `src/calculations` pure math ·
`src/services` storage, backup, logger, invoice, export · `src/stores` Zustand · `src/localization` en/ta · `tests/`

See `docs/` for architecture, storage, calculation rules and workflow. Choose a licence before publishing (see `LICENSE`).
