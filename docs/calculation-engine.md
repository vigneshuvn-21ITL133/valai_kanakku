# Calculation engine
Total deduction = kg per Thaar x Thaars (+ manual adjustment). Net = gross - deduction. Value = net x rate.
Final = value - broker commission - incharge commission - farmer-allocated expenses + credits.
Commission methods: fixed, per KG, per Thaar, percent. Each expense has exactly one allocation and is counted once.
Payment status: PENDING, PARTIAL, PAID from received amounts vs the approved final amount.

## Settlement staleness
`settlementFingerprint()` builds a canonical JSON of every settlement input (each Thaar weight by slot and number, kg per Thaar,
manual adjustment, rate, both commission configurations, every expense line with category, amount, allocation, slot, paid to/by,
farmer credits) and the computed results. Decimals are normalised, expenses are ordered by id, slots and Thaars by number.
A settlement is stale when the live fingerprint differs from the stored one, so swapped weights or changed expense details are caught
even when totals stay equal. Warnings and free-text notes are not included, so they never invalidate a settlement.
