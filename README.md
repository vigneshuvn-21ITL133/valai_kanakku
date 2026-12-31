# VazhaiKanakku 

**A free, offline-first banana weighing and accounting app.**

VazhaiKanakku is built for real-world banana harvest weighing. Its primary workflow is to **upload a weighing-slip photo, enter the figures shown on the slip, review the calculation, confirm it, and keep the record on the phone**.

## Main workflow: Upload → Enter → Review → Confirm → Save

1. Select **Upload & Calculate** from the home screen.
2. Upload a photo of the original weighing slip.
3. Enter land name, land owner, date, time, broker/incharge name, and vehicle number.
4. Add one input row for each row on the paper slip: **Count**, **Thaar count**, **weight in KG**, and quality (First or Second).
5. Select the deduction: **2 KG or 2.5 KG per Count**.
6. Enter the rate per KG.
7. Review the live calculation.
8. Press **Review & Confirm**. The app shows a confirmation summary before saving.
9. Open **Uploaded Sheet History** to view the saved photo and calculation.

The photo is the original slip attachment. Figures are entered and checked manually. This version does not perform handwriting OCR or automatically extract numbers from the image.

## Calculation rules from the uploaded paper sheet

- **Total Count** = sum of the `Count` column.
- **Total Thaar count** = sum of the `Thaar count` column. This is displayed separately and is not the deduction multiplier.
- **Gross weight** = sum of all row weights.
- **First-grade weight** = counted fully.
- **Second-grade weight** = second-grade row weight divided by 2.
- **Adjusted gross weight** = first-grade weight + (second-grade weight / 2).
- **Deduction** = total Count × selected deduction (2 or 2.5 KG).
- **Final weight** = adjusted gross weight − deduction.
- **Final price** = final weight × rate per KG.

### Worked example from the uploaded table

Assumption: the 40 KG row is marked as Second grade. The user can choose the quality for each row in the screen.

| Count | Thaar count | Recorded weight | Quality |
|---:|---:|---:|---|
| 1 | 5 | 80 KG | First |
| 2 | 5 | 40 KG | Second |
| 3 | 5 | 60 KG | First |
| **6** | **15** | **180 KG total** | |

```text Example
First-grade weight  = 80 + 60 = 140 KG
Second-grade weight = 40 KG
Second-grade value  = 40 / 2 = 20 KG
Adjusted gross      = 140 + 20 = 160 KG
Deduction           = 6 Count × 2 KG = 12 KG
Final weight        = 160 - 12 = 148 KG
Final price         = 148 × rate per KG
```

At an example rate of ₹50/KG, the final price is **₹7,400**.

The handwritten note `100 KG - (6 × 2 KG) = 88 KG` is a separate arithmetic example: it assumes 100 KG is already the weight to be deducted from, and does not represent the sum of the three table rows.

## Technology

| Area | Technology |
|---|---|
| Mobile app | React Native + Expo |
| Language | TypeScript |
| Navigation | Expo Router |
| UI | React Native Paper |
| State | Zustand |
| Local persistence | JSON files using Expo FileSystem |
| Decimal calculations | decimal.js |
| Slip attachment | Expo Document Picker + local FileSystem |
| PDF and sharing | Expo Print + Expo Sharing |
| Tests | Bun test |

The project already includes `expo-document-picker` and `expo-file-system` in its dependencies. No additional paid service is required for the photo picker and local calculations.

## Data and privacy

- No backend, API, cloud database, Firebase, or subscription is used.
- The uploaded photo is copied into the app's private document directory.
- Confirmed calculation records are stored in a local JSON collection named `uploaded-sheets.json`.
- Activity logs record the confirmation action.
- Data remains on the device; it is not synchronized to other phones.
- Exporting the JSON records does not automatically package the photo files. Keep the original slips or separately back up the phone's app data.
- Uninstalling the app or losing the phone can result in data loss. Export backups regularly.

## Existing application modules

The repository also contains profile/role selection, farm and variety masters, broker/incharge masters, harvest sessions, five-Thaar slots, weighing, deductions, rates, commissions, expenses, settlements, confirmations, invoices, payments, reports, activity logs, JSON backup/restore, and CSV export. The upload-first calculator is a separate entry point so that the paper-slip calculation can be used without first creating a full harvest session.

## Run locally

```bash
bun install
bun run start
bun run check
```

## Implementation files for the upload-first feature

The companion `vazhaikanakku-upload-feature.zip` contains the new route, calculation engine, local photo storage service, persistence action, history screen, tests, and the integration instructions for the existing domain types and collections.

## Checks

`bun run check` runs the type check and all tests. GitHub Actions runs the same command (with `bun install --frozen-lockfile`
and Bun 1.4.4) on every pull request to `master` and every push to `master`.
