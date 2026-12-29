# Migration context: `migration` to `void`

Everything needed to rebuild the `migration` branch (Next.js 16, Supabase Postgres, R2, Upstash, Resend) on this branch (Void, Cloudflare Workers, D1, Better Auth).

- **Source:** `migration` at commit `f6636379`. Later changes there are not included. To open an original file: `git show f6636379:<path>`.
- **Target:** `void` at commit `e2ff6be7`, Void 1.14.0. The installed Void docs are in `node_modules/void/docs/` after `pnpm install`.
- **Colours:** the palette in `50` is the current one.

## How to use these files

1. Read `01`, then answer the owner decisions in `04` section 2. D1 to D8 are needed before phase 1.
2. Work through the phases in `04`. Each one names the files it needs.
3. For any feature, the files `10` to `82` say what the app does today, and `02` and `03` say how to build it here.

Markers used in the files:

- `PORT:` this depends on Postgres, Supabase, Next.js or Node.
- `UNVERIFIED` the Void docs did not answer this; test it first.
- "Quirks and suspected bugs": odd behaviour recorded as found, not corrected. Decide whether to keep each one.

## Files

| File | Contents |
|---|---|
| **Porting guide** | |
| [01-void-target-and-current-state.md](01-void-target-and-current-state.md) | What Void offers, what this branch already has, gap table |
| [02-postgres-to-d1.md](02-postgres-to-d1.md) | A D1 replacement for every Postgres object, proposed Drizzle schema, write operations, data types |
| [03-next-to-void.md](03-next-to-void.md) | A Void replacement for every route, page, service and library |
| [04-porting-order.md](04-porting-order.md) | Owner decisions, phases, checks, risks |
| **Database** | |
| [10-database-tables.md](10-database-tables.md) | Tables, columns, constraints, indexes, enums |
| [11-database-logic.md](11-database-logic.md) | Views, triggers and functions, step by step |
| [12-postgres-source.md](12-postgres-source.md) | The full Postgres SQL, word for word |
| **API** | |
| [20-api-routes.md](20-api-routes.md) | Every route: access, input, output, errors |
| [21-api-internals.md](21-api-internals.md) | Handlers, queries, search, uploads, error mapping |
| [22-factory-api-v1.md](22-factory-api-v1.md) | The `/api/v1` contract used by factories |
| [23-email.md](23-email.md) | Notification emails |
| **Security and validation** | |
| [30-auth-sessions.md](30-auth-sessions.md) | Login, sessions, API keys, admin password |
| [31-rbac.md](31-rbac.md) | Who may do what |
| [32-rate-limits-and-proxy.md](32-rate-limits-and-proxy.md) | Limits, redirects, security headers |
| [33-validation-schemas.md](33-validation-schemas.md) | Every Zod schema and environment variable |
| **Admin** | |
| [40-admin-panel-and-login.md](40-admin-panel-and-login.md) | Login page and onboarding panel |
| [41-quotes-letters-salary.md](41-quotes-letters-salary.md) | Quotes, letters, salary and tax maths |
| **Layout and shared UI** | |
| [50-design-tokens-and-app-shell.md](50-design-tokens-and-app-shell.md) | Colours, fonts, page frame, positions |
| [51-navigation-and-dialogs.md](51-navigation-and-dialogs.md) | Sidebar, command menu, dialogs, guidebook |
| [52-forms-and-shared-components.md](52-forms-and-shared-components.md) | Form fields, badges, error pages |
| [53-ui-component-inventory.md](53-ui-component-inventory.md) | shadcn components: exports, and which are here already |
| **Pages** | |
| [60-dashboard-home.md](60-dashboard-home.md) | Home and charts |
| [61-records-pages.md](61-records-pages.md) | Entries, Weighments, Changes, Centers, Users |
| [62-record-details-photos-changes.md](62-record-details-photos-changes.md) | Details, photos, plate correction, void |
| [63-weighment-receipt-pdf.md](63-weighment-receipt-pdf.md) | Slip layout and PDF generation |
| **Tables and state** | |
| [70-data-table-system.md](70-data-table-system.md) | The shared data table |
| [71-client-state-and-hooks.md](71-client-state-and-hooks.md) | Stores and hooks |
| **Project** | |
| [80-libraries-and-config.md](80-libraries-and-config.md) | Every library, config file, CI job |
| [81-scripts-and-seeds.md](81-scripts-and-seeds.md) | Scripts and test data |
| [82-behaviour-spec-from-tests.md](82-behaviour-spec-from-tests.md) | Every test as a behaviour rule |

## What was checked

- Every tracked app, test, script and config file on `migration` is named in these files. Left out: agent skill folders and the copied library docs (`docs/shadcn`, `docs/zod`, `docs/zustand`).
- shadcn components are listed by script only (`53`); their source was not described.
- The descriptions were checked against the source by reading. The app was not run, so positions come from the code, not from screenshots.
- The proposed D1 schema and write operations ran on a local D1. **Nothing ran on hosted Cloudflare.** Run tests T1 to T7 in `02` section 9 there before building anything that writes, above all T1.
