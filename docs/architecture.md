# Architecture
Screens (`app/`) call actions in `src/features/*`, which validate, mutate the Zustand store via `commit(patch)`
(atomic in memory, rolled back if saving fails), then write JSON through `src/services/storage` and log via the activity logger.
Calculations in `src/calculations` are pure and tested. No network is used.
