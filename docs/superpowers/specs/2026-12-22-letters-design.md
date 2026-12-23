# Letters and quote form

Approved by the owner on 22 December 2026.

## Goal

Mesto's admins make offer, experience, relieving and hike letters as PDFs in `/admin`, the way
they make quotes. Nothing is stored in the database.

## Decisions

- **Tax regimes:** an offer or hike letter is for one regime. New: basic and special allowance.
  Old: basic, HRA, leave travel and special allowance, with optional rent, 80C, health insurance
  and home loan figures. The CTC is the same in both; tax and take-home follow the regime.
- **PF:** none, so the CTC equals gross pay.
- **Letterhead:** typed once and kept in that browser's localStorage.
- **Experience and relieving** are separate letters, without pay or the reason for leaving.
- **Quote form:** restyled with the ui-taste rules, applied by hand; nothing installed.

Considered and dropped: the same breakup in both regimes, one letter comparing both, letterhead
details in the code, logo and name only.

## Tax

Income-tax Act 2025, tax year 2026-27, for a resident under 60 with no other income, over a full
year. Figures are labelled as an estimate. `lib/salary/income-tax.ts` holds the rates; check them
after each Budget. Professional tax (none in Odisha), ESI, bonus and gratuity are not calculated.
