# Libraries, configuration, CI, environment and project rules

Everything outside application code that shapes how the `migration` branch is built, checked, configured and run. The app is called `mesto` in `package.json`; the repository is `janus`; the README title still says "GluVok / Mesto Weighbridge Platform". All three names mean the same product.

Read with: `81-scripts-and-seeds.md` (the CLI scripts) and `82-behaviour-spec-from-tests.md` (the test suite).

## 1. Stack at a glance

| Concern | Choice |
|---|---|
| Framework | Next.js 16.5.1 App Router, Cache Components on, React Compiler on |
| UI | React 19.3.1, Tailwind CSS 4, shadcn components on Base UI (style `base-mira`), Hugeicons |
| Language | TypeScript 7, ESM (`"type": "module"`), strict |
| Data | Supabase Postgres through PostgREST (`@supabase/supabase-js`) with the secret key, plus Postgres functions called by `rpc()` |
| Files | Cloudflare R2 through the S3 API |
| Rate limits | Upstash Redis over HTTP, with an in-memory fallback |
| Email | Resend |
| Client state | TanStack Query 5, TanStack Table 9, Zustand 5, nuqs, react-hook-form with Zod 4 |
| PDF | html2canvas-pro + jsPDF, in the browser |
| Tooling | pnpm 12.28.0, oxlint, oxfmt, Vitest 5 |

PORT: Next.js. `next.config.ts`, `instrumentation.ts`, `app/robots.ts`, the icon file conventions, `next typegen`, `next/font/google` and the `next` TypeScript plugin all exist only in Next.

PORT: Supabase/Postgres. `@supabase/supabase-js` is a PostgREST client; the schema, views, triggers, functions, RLS and `pg_cron` job are Postgres-only.

PORT: Node-only. `argon2` is a native add-on. `node:crypto` is imported by `app/api/admin/factories/route.ts`, `lib/api/entry-images.ts`, `lib/auth/admin.ts`, `lib/auth/hash.ts`, `lib/auth/session.ts`. `Buffer` is used in `lib/auth/admin.ts`, `lib/auth/session.ts`, `lib/api/entry-images.ts`. `crypto.timingSafeEqual` is used in `lib/auth/admin.ts` and `lib/auth/session.ts`.

PORT: in-process memory. `rate-limiter-flexible` keeps its fallback counters in one process's memory.

## 2. Packages (`package.json`, `pnpm-lock.yaml`)

`package.json` identity: name `mesto`, version `0.1.0`, `private: true`, `type: module`, `packageManager: pnpm@12.28.0`. `pnpm-lock.yaml` is lockfile version 9.0; its resolved versions are the "Locked" column.

Packages to know about first:

- **Nothing imports `immer` by name**, but `zustand/middleware/immer` requires it, so it is not removable on its own.
- **No source import at all**: `@tanstack/intent` (agent tooling, safe to leave behind), `babel-plugin-react-compiler` (used through config), `@tailwindcss/postcss` (used through config), `jsdom`, `oxfmt`, `oxlint`, `typescript` and the `@types/*` packages (tooling).
- **CSS only**: `shadcn`, `tw-animate-css`, `tailwindcss`.
- **Only reached through `components/ui`**: `@base-ui/react`, `class-variance-authority`, `cmdk`, `embla-carousel-react`.
- No runtime dependency was found to be completely unused.

### 2.1 dependencies

| Package | Range in package.json | Locked | What for | Import counts: app / components/ui / tests |
|---|---|---|---|---|
| `@aws-sdk/client-s3` | `^3.1187.0` | 3.1187.0 | S3 client pointed at Cloudflare R2: `PutObjectCommand`, `DeleteObjectsCommand` in the app; also `ListObjectsV2Command` in the scripts. | 3 / 0 / 2 |
| `@base-ui/react` | `^1.9.0` | 1.9.0 | Headless primitives behind the shadcn components (style `base-mira`). Only imported inside `components/ui`. | 0 / 21 / 0 |
| `@dnd-kit/core` | `^6.3.1` | 6.3.1 | Drag context for reordering the sort chips in the table criteria bar. | 1 / 0 / 0 |
| `@dnd-kit/sortable` | `^10.0.0` | 10.0.0 | Sortable list and `useSortable` for those chips. | 2 / 0 / 0 |
| `@dnd-kit/utilities` | `^3.2.2` | 3.2.2 | CSS transform helper for a dragged chip. | 1 / 0 / 0 |
| `@hookform/resolvers` | `^7.0.12` | 7.0.12 | `zodResolver` (subpath `@hookform/resolvers/zod`) joins zod schemas to react-hook-form. | 17 / 0 / 0 |
| `@hugeicons/core-free-icons` | `^4.4.0` | 4.4.0 | Icon data. Listed in `optimizePackageImports` because one entry file re-exports thousands of icons. | 109 / 15 / 1 |
| `@hugeicons/react` | `^1.1.10` | 1.1.10 | `HugeiconsIcon`, the component that draws the icon data. | 66 / 15 / 0 |
| `@supabase/supabase-js` | `2.120.0` | 2.120.0 | PostgREST client with the service secret key: `from()` queries and `rpc()` calls. No Supabase Auth, Storage or Realtime. Pinned exactly. | 2 / 0 / 0 |
| `@t3-oss/env-nextjs` | `^0.13.11` | 0.13.11 | `createEnv`: validated environment variables. | 1 / 0 / 0 |
| `@tanstack/react-query` | `^5.108.7` | 5.108.7 | Client server-state: tables, filter options, dashboard, profile, admin panel. | 13 / 0 / 3 |
| `@tanstack/react-table` | `^9.3.1` | 9.3.1 | Table v9 (`useTable`, `features`; not the v8 `useReactTable` API). | 28 / 0 / 2 |
| `@upstash/ratelimit` | `^2.2.4` | 2.2.4 | Sliding-window limits shared by all instances. | 1 / 0 / 0 |
| `@upstash/redis` | `^1.41.1` | 1.41.1 | HTTP Redis client for the limiter (`retry: false`, 2000 ms timeout). | 1 / 0 / 0 |
| `argon2` | `^0.45.2` | 0.45.2 | Password hashing and verification. Native Node add-on (its build script is allowed in `pnpm-workspace.yaml`). | 7 / 0 / 2 |
| `axios` | `^1.22.0` | 1.22.0 | The browser's client for the app's own API, with a 401 interceptor (`lib/http.ts`). | 1 / 0 / 1 |
| `class-variance-authority` | `^0.7.1` | 0.7.1 | Variant classes, only inside `components/ui`. | 0 / 9 / 0 |
| `cmdk` | `^1.1.1` | 1.1.1 | Command palette primitive, only inside `components/ui/command.tsx`. | 0 / 1 / 0 |
| `cn` | `^0.5.2` | 0.5.2 | Class name merge. Re-exported by `lib/utils.ts`; five `components/ui` files import it directly. | 1 / 5 / 0 |
| `cookie` | `^2.0.2` | 2.0.2 | Parses the Cookie header (session token). | 2 / 0 / 0 |
| `date-fns` | `^4.4.0` | 4.4.0 | Date presets, formatting, service periods, document numbers, file names. | 8 / 0 / 1 |
| `embla-carousel-react` | `^8.6.0` | 8.6.0 | Carousel engine, only inside `components/ui/carousel.tsx`. | 0 / 1 / 0 |
| `html2canvas-pro` | `^2.6.6` | 2.6.6 | Rasterizes receipt, quote and letter pages for the PDF. | 1 / 0 / 1 |
| `http-status-codes` | `^2.3.0` | 2.3.0 | `StatusCodes` constants in API code. | 27 / 0 / 0 |
| `immer` | `^11.2.14` | 11.2.14 | Not imported by name. It is the peer that `zustand/middleware/immer` needs, so it is used indirectly by the data-table store. Do not drop it while that middleware stays. | 0 / 0 / 0 |
| `jspdf` | `^4.2.1` | 4.2.1 | Builds the PDF from the page images. | 1 / 0 / 1 |
| `next` | `16.5.1` | 16.5.1 | Framework: App Router, `proxy.ts`, `next/font`, `next/image`, `next/dynamic`, `next/headers`, `next/navigation`, `next/server` (`after`, `connection`). Pinned exactly. | 68 / 0 / 13 |
| `nuqs` | `^2.10.3` | 2.10.3 | URL query state: `?next=` on login and `?task=` in the admin panel; adapter in the root layout. | 3 / 0 / 3 |
| `rate-limiter-flexible` | `^11.7.1` | 11.7.1 | In-memory limiter used when Upstash is unreachable, and by the tests. | 2 / 0 / 1 |
| `react` | `19.3.1` | 19.3.1 | UI runtime. Pinned exactly. | 118 / 25 / 10 |
| `react-day-picker` | `^10.0.2` | 10.0.2 | Calendar in `components/ui/calendar.tsx`; elsewhere the `DateRange` type and range picker. | 7 / 1 / 0 |
| `react-dom` | `19.3.1` | 19.3.1 | `createRoot` and `flushSync` render pages off screen for the PDF; `flushSync` also in the quote item fields. Pinned exactly. | 2 / 0 / 0 |
| `react-dropzone` | `^20.2.1` | 20.2.1 | Photo drop zone. | 3 / 0 / 0 |
| `react-error-boundary` | `^6.1.7` | 6.1.7 | Error boundaries for the dashboard summary, dialogs, table content, date picker and filter row. | 5 / 0 / 0 |
| `react-hook-form` | `^7.93.0` | 7.93.0 | Every form. | 38 / 0 / 1 |
| `recharts` | `3.11.3` | 3.11.3 | Dashboard charts. Pinned exactly. | 2 / 1 / 0 |
| `resend` | `^6.51.2` | 6.51.2 | Transactional email. | 1 / 0 / 1 |
| `server-only` | `^0.0.1` | 0.0.1 | Build-time guard: importing a marked module from client code fails. | 39 / 0 / 0 |
| `shadcn` | `^4.24.1` | 4.24.1 | CSS only: `@import "shadcn/tailwind.css"` in `app/globals.css`. The CLI itself is run with `pnpx`/`pnpm`. | 1 / 0 / 0 |
| `tw-animate-css` | `^1.4.0` | 1.4.0 | CSS only: animation utilities imported by `app/globals.css`. | 1 / 0 / 0 |
| `usehooks-ts` | `^3.1.1` | 3.1.1 | `useResizeObserver` (chart panel), `useIntersectionObserver` (table grid scroll hint), `useEventListener` (command menu shortcut). | 3 / 0 / 0 |
| `yet-another-react-lightbox` | `^3.33.1` | 3.33.1 | Full-screen photo viewer with its Zoom plugin and stylesheet. | 1 / 0 / 0 |
| `zod` | `^4.6.7` | 4.6.7 | Zod 4: every schema, the env check and script arguments. | 36 / 0 / 1 |
| `zustand` | `^5.1.0` | 5.1.0 | Client stores, with `persist` (localStorage) and `immer` middleware. | 8 / 0 / 0 |

### 2.2 devDependencies

| Package | Range in package.json | Locked | What for | Import counts: app / components/ui / tests |
|---|---|---|---|---|
| `@tailwindcss/postcss` | `^4.3.5` | 4.3.5 | Tailwind 4 PostCSS plugin, named in `postcss.config.mjs`. | 0 / 0 / 0 |
| `@tanstack/intent` | `^0.5.7` | 0.5.7 | Agent-skill tooling. No source import and no package script runs it; it is configured by the `intent.skills: ["*"]` key in `package.json` and the `permissions`/`skills` keys in `pnpm-workspace.yaml`. Not needed at runtime. | 0 / 0 / 0 |
| `@testing-library/react` | `^16.3.3` | 16.3.3 | Component tests. | 0 / 0 / 32 |
| `@types/node` | `^26.6.11` | 26.6.11 | Types only. | 0 / 0 / 0 |
| `@types/react` | `^19.3.3` | 19.3.3 | Types only. | 0 / 0 / 0 |
| `@types/react-dom` | `^19.3.0` | 19.3.0 | Types only. | 0 / 0 / 0 |
| `babel-plugin-react-compiler` | `1.0.0` | 1.0.0 | React Compiler, switched on by `reactCompiler` in `next.config.ts`. No import. Pinned exactly. | 0 / 0 / 0 |
| `jsdom` | `^31.0.1` | 31.0.1 | Test DOM, chosen per file with `// @vitest-environment jsdom`. | 0 / 0 / 0 |
| `oxfmt` | `^0.82.0` | 0.82.0 | Formatter: `pnpm fmt` and CI. No config file on this list, so defaults. | 0 / 0 / 0 |
| `oxlint` | `^1.97.0` | 1.97.0 | Linter: `pnpm lint` and CI. | 0 / 0 / 0 |
| `tailwindcss` | `^4.3.5` | 4.3.5 | Tailwind 4, imported by `app/globals.css`. No JS config file. | 1 / 0 / 0 |
| `typescript` | `^7.0.2` | 7.0.2 | `pnpm type-check` (`tsc --noEmit`). | 0 / 0 / 0 |
| `vitest` | `^5.1.2` | 5.1.2 | Test runner. | 1 / 0 / 88 |

### 2.3 Where each package is imported

Found by scanning import, dynamic import, CSS `@import` and `vi.mock` statements in the snapshot. `components/ui` and `tests` are given as counts above; every other importing file is listed here.

- **`@aws-sdk/client-s3`**: `lib/api/entry-images.ts`, `lib/api/r2.ts`, `scripts/r2.ts`
- **`@base-ui/react`** (specifiers: `@base-ui/react`, `@base-ui/react/avatar`, `@base-ui/react/button`, `@base-ui/react/checkbox`, `@base-ui/react/dialog`, `@base-ui/react/input`, `@base-ui/react/menu`, `@base-ui/react/merge-props`, `@base-ui/react/popover`, `@base-ui/react/radio`, `@base-ui/react/radio-group`, `@base-ui/react/select`, `@base-ui/react/separator`, `@base-ui/react/switch`, `@base-ui/react/toast`, `@base-ui/react/toggle`, `@base-ui/react/toggle-group`, `@base-ui/react/tooltip`, `@base-ui/react/use-render`): only `components/ui`: `avatar.tsx`, `badge.tsx`, `breadcrumb.tsx`, `button-group.tsx`, `button.tsx`, `checkbox.tsx`, `combobox.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `input.tsx`, `popover.tsx`, `radio-group.tsx`, `select.tsx`, `separator.tsx`, `sheet.tsx`, `sidebar.tsx`, `switch.tsx`, `toast.tsx`, `toggle-group.tsx`, `toggle.tsx`, `tooltip.tsx`
- **`@dnd-kit/core`**: `components/data-table/toolbar/criteria-bar.tsx`
- **`@dnd-kit/sortable`**: `components/data-table/toolbar/criteria-bar.tsx`, `components/data-table/toolbar/sortable-sort-chip.tsx`
- **`@dnd-kit/utilities`**: `components/data-table/toolbar/sortable-sort-chip.tsx`
- **`@hookform/resolvers`** (specifiers: `@hookform/resolvers/zod`): `app/(dashboard)/centers/_components/edit-dialog.tsx`, `app/(dashboard)/entries/_components/add-manual-entry-dialog.tsx`, `app/(dashboard)/users/_components/create-user-dialog.tsx`, `app/(dashboard)/users/_components/edit-user-dialog.tsx`, `app/(dashboard)/weighments/_components/add-manual-weighment-dialog.tsx`, `app/(standalone)/admin/_components/admin-panel/add-centers-step.tsx`, `app/(standalone)/admin/_components/admin-panel/create-factory-step.tsx`, `app/(standalone)/admin/_components/admin-panel/password-step.tsx`, `app/(standalone)/admin/_components/letters/letter-form.tsx`, `app/(standalone)/admin/_components/letters/letterhead-form.tsx`, `app/(standalone)/admin/_components/quote/quote-step.tsx`, `app/(standalone)/login/_components/login-form.tsx`, `components/layout/dialogs/account/account-form.tsx`, `components/layout/dialogs/settings/settings-form.tsx`, `components/layout/dialogs/support-dialog.tsx`, `components/records/plate/correct-plate-dialog.tsx`, `components/records/void/void-record-dialog.tsx`
- **`@hugeicons/core-free-icons`**: `app/(dashboard)/centers/_components/edit-dialog.tsx`, `app/(dashboard)/changes/_components/change-details.tsx`, `app/(dashboard)/changes/_components/filter-configs.ts`, `app/(dashboard)/changes/_components/record-columns.tsx`, `app/(dashboard)/entries/_components/correct-entry-plate-dialog.tsx`, `app/(dashboard)/entries/_components/data-table.tsx`, `app/(dashboard)/entries/_components/filter-configs.ts`, `app/(dashboard)/users/_components/bulk-delete-bar.tsx`, `app/(dashboard)/users/_components/create-user-dialog.tsx`, `app/(dashboard)/users/_components/data-table.tsx`, `app/(dashboard)/users/_components/delete-users-dialog.tsx`, `app/(dashboard)/users/_components/edit-user-dialog.tsx`, `app/(dashboard)/users/_components/role-select.tsx`, `app/(dashboard)/weighments/_components/bulk-download-bar.tsx`, `app/(dashboard)/weighments/_components/data-table.tsx`, `app/(dashboard)/weighments/_components/filter-configs.ts`, `app/(standalone)/admin/_components/admin-panel/add-centers-step.tsx`, `app/(standalone)/admin/_components/admin-panel/admin-nav.tsx`, `app/(standalone)/admin/_components/admin-panel/admin-tasks.ts`, `app/(standalone)/admin/_components/admin-panel/create-factory-step.tsx`, `app/(standalone)/admin/_components/admin-panel/created-step.tsx`, `app/(standalone)/admin/_components/admin-panel/password-step.tsx`, `app/(standalone)/admin/_components/admin-panel/use-admin-discard.ts`, `app/(standalone)/admin/_components/letters/letter-form.tsx`, `app/(standalone)/admin/_components/letters/letterhead-form.tsx`, `app/(standalone)/admin/_components/letters/salary-fields.tsx`, `app/(standalone)/admin/_components/quote/quote-items-fields.tsx`, `app/(standalone)/admin/_components/quote/quote-step.tsx`, `app/(standalone)/admin/_components/quote/quote-view.tsx`, `app/(standalone)/login/_components/login-form.tsx`, `app/error.tsx`, `app/not-found.tsx`, `components/changes/change-actor.tsx`, `components/changes/change-list.tsx`, `components/changes/change-plate.tsx`, `components/changes/change-weighments.tsx`, `components/changes/changes-dialog.tsx`, `components/data-table/busy-icon.tsx`, `components/data-table/clear-button.tsx`, `components/data-table/column-header.tsx`, `components/data-table/column-sort-menu.tsx`, `components/data-table/columns/column-metadata.ts`, `components/data-table/date-range-picker/date-range-picker.tsx`, `components/data-table/pagination.tsx`, `components/data-table/retry-error.tsx`, `components/data-table/row-actions/actions-menu.tsx`, `components/data-table/row-actions/download-pdf-button.tsx`, `components/data-table/row-actions/full-row-actions.tsx`, `components/data-table/row-actions/record-row-actions.tsx`, `components/data-table/row-actions/row-details.tsx`, `components/data-table/scroll-hint.tsx`, `components/data-table/table-grid.tsx`, `components/data-table/toolbar/criteria-bar.tsx`, `components/data-table/toolbar/refresh-button.tsx`, `components/data-table/toolbar/search-input.tsx`, `components/data-table/toolbar/sortable-sort-chip.tsx`, `components/data-table/toolbar/view-options.tsx`, `components/dialogs/confirm-action-dialog.tsx`, `components/dialogs/dialog-submit-footer.tsx`, `components/dialogs/form-dialog-root.tsx`, `components/dialogs/unavailable-action-dialog.tsx`, `components/forms/dialog-action-footer.tsx`, `components/forms/form-errors.tsx`, `components/forms/image-upload/image-dropzone.tsx`, `components/forms/image-upload/image-preview-carousel.tsx`, `components/forms/password-change-section.tsx`, `components/forms/single-select-combobox.tsx`, `components/forms/user-fields.tsx`, `components/guidebook/sections/manual.tsx`, `components/guidebook/sections/plate.tsx`, `components/guidebook/sections/roles.tsx`, `components/guidebook/sections/slips.tsx`, `components/guidebook/sections/void.tsx`, `components/layout/app-mode-switcher.tsx`, `components/layout/command-menu-trigger.tsx`, `components/layout/dialogs/account/account-dialog.tsx`, `components/layout/dialogs/profile-dialog-body.tsx`, `components/layout/dialogs/settings/api-key-section.tsx`, `components/layout/dialogs/settings/factory-form.tsx`, `components/layout/dialogs/settings/new-api-key-dialog.tsx`, `components/layout/dialogs/settings/settings-dialog.tsx`, `components/layout/dialogs/support-dialog.tsx`, `components/layout/nav-user.tsx`, `components/photos/photos-dialog/photos-dialog-header.tsx`, `components/record-details/footer.tsx`, `components/record-details/lines.tsx`, `components/record-details/reference-details.tsx`, `components/record-details/stats.tsx`, `components/records/columns/cells.tsx`, `components/records/details/entry-details.tsx`, `components/records/details/entry-pairing.tsx`, `components/records/details/reading-card.tsx`, `components/records/details/weighment-details.tsx`, `components/records/plate/correct-plate-dialog.tsx`, `components/records/plate/plate-text.tsx`, `components/records/table/record-table-dialogs.tsx`, `components/records/void/void-record-dialog.tsx`, `components/weighment-receipt/sections/badges.tsx`, `components/weighment-receipt/sections/creator-attribution.tsx`, `components/weighment-receipt/sections/entry-details.tsx`, `components/weighment-receipt/sections/entry-pairing.tsx`, `components/weighment-receipt/sections/header.tsx`, `components/weighment-receipt/sections/page-footer.tsx`, `components/weighment-receipt/sections/photos.tsx`, `components/weighment-receipt/sections/transit-details.tsx`, `components/weighment-receipt/sections/weights.tsx`, `lib/icons.ts`, `lib/record-types.ts`, `lib/roles.ts`
- **`@hugeicons/react`**: `app/(dashboard)/_components/dashboard/activity-chart/chart-empty-state.tsx`, `app/(dashboard)/_components/dashboard/activity-chart/chart-panel-header.tsx`, `app/(dashboard)/changes/_components/record-columns.tsx`, `app/(dashboard)/users/_components/role-select.tsx`, `app/(dashboard)/weighments/_components/reading-panel.tsx`, `app/(standalone)/admin/_components/admin-panel/admin-nav.tsx`, `app/(standalone)/admin/_components/admin-panel/created-step.tsx`, `app/(standalone)/admin/_components/quote/quote-items-fields.tsx`, `app/error.tsx`, `app/not-found.tsx`, `components/badges/tone-badge.tsx`, `components/changes/change-actor.tsx`, `components/changes/change-list.tsx`, `components/changes/change-plate.tsx`, `components/changes/change-weighments.tsx`, `components/data-table/busy-icon.tsx`, `components/data-table/clear-button.tsx`, `components/data-table/column-header.tsx`, `components/data-table/column-sort-menu.tsx`, `components/data-table/date-range-picker/date-range-picker.tsx`, `components/data-table/pagination.tsx`, `components/data-table/retry-error.tsx`, `components/data-table/row-actions/actions-menu.tsx`, `components/data-table/row-actions/row-details-dialog.tsx`, `components/data-table/row-actions/row-details.tsx`, `components/data-table/scroll-hint.tsx`, `components/data-table/table-grid.tsx`, `components/data-table/toolbar/criteria-bar.tsx`, `components/data-table/toolbar/faceted-filter.tsx`, `components/data-table/toolbar/filter-option-label.tsx`, `components/data-table/toolbar/refresh-button.tsx`, `components/data-table/toolbar/search-input.tsx`, `components/data-table/toolbar/sortable-sort-chip.tsx`, `components/data-table/toolbar/toolbar-action-button.tsx`, `components/data-table/toolbar/view-options.tsx`, `components/dialogs/callout.tsx`, `components/dialogs/dialog-icon-badge.tsx`, `components/dialogs/dialog-submit-footer.tsx`, `components/dialogs/unavailable-action-dialog.tsx`, `components/forms/form-errors.tsx`, `components/forms/image-upload/image-dropzone.tsx`, `components/forms/image-upload/image-preview-carousel.tsx`, `components/forms/password-change-section.tsx`, `components/forms/required-field-label.tsx`, `components/forms/single-select-combobox.tsx`, `components/forms/submit-button.tsx`, `components/guidebook/guidebook-nav.tsx`, `components/layout/command-menu-dialog.tsx`, `components/layout/command-menu-trigger.tsx`, `components/layout/dialogs/profile-dialog-body.tsx`, `components/layout/dialogs/settings/api-key-section.tsx`, `components/layout/dialogs/settings/factory-form.tsx`, `components/layout/dialogs/settings/new-api-key-dialog.tsx`, `components/layout/nav-group.tsx`, `components/layout/nav-user.tsx`, `components/layout/segmented-toggle.tsx`, `components/record-details/footer.tsx`, `components/record-details/headline.tsx`, `components/record-details/lines.tsx`, `components/record-details/stats.tsx`, `components/records/columns/cells.tsx`, `components/records/details/entry-pairing.tsx`, `components/records/details/reading-card.tsx`, `components/records/plate/plate-text.tsx`, `components/weighment-receipt/sections/section.tsx`, `lib/icons.ts`
- **`@supabase/supabase-js`**: `lib/supabase.ts`, `scripts/supabase.ts`
- **`@t3-oss/env-nextjs`**: `env.ts`
- **`@tanstack/react-query`**: `app/(dashboard)/_components/dashboard/use-dashboard-stats.ts`, `app/(standalone)/admin/_components/admin-panel/add-centers-step.tsx`, `app/(standalone)/admin/_components/admin-panel/create-factory-step.tsx`, `app/(standalone)/admin/_components/admin-panel/use-admin-create.ts`, `app/(standalone)/admin/_components/admin-panel/use-admin-discard.ts`, `app/(standalone)/admin/_components/admin-panel/use-admin-factories.ts`, `components/app-shell/query-provider.tsx`, `components/layout/dialogs/settings/api-key-section.tsx`, `components/layout/dialogs/use-my-profile.ts`, `hooks/data-table/use-table-fetch-state.ts`, `hooks/data-table/use-table-query.ts`, `hooks/use-filter-options.ts`, `hooks/use-keep-previous-data.ts`
- **`@tanstack/react-table`**: `app/(dashboard)/centers/_components/columns.tsx`, `app/(dashboard)/changes/_components/record-columns.tsx`, `app/(dashboard)/entries/_components/columns.tsx`, `app/(dashboard)/users/_components/columns.tsx`, `app/(dashboard)/weighments/_components/weighment-columns.tsx`, `components/data-table/column-header.tsx`, `components/data-table/column-sort-menu.tsx`, `components/data-table/columns/actions-columns.tsx`, `components/data-table/columns/base-columns.tsx`, `components/data-table/content.tsx`, `components/data-table/features.ts`, `components/data-table/layout.tsx`, `components/data-table/pagination.tsx`, `components/data-table/table-grid.tsx`, `components/data-table/toolbar/criteria-bar.tsx`, `components/data-table/toolbar/filter-row.tsx`, `components/data-table/toolbar/sortable-sort-chip.tsx`, `components/data-table/toolbar/toolbar.tsx`, `components/data-table/toolbar/view-options.tsx`, `components/records/columns/record-columns.tsx`, `components/records/columns/reference-columns.tsx`, `hooks/data-table/build-query-params.ts`, `hooks/data-table/table-actions.ts`, `hooks/data-table/use-clamp-page.ts`, `hooks/data-table/use-data-table.ts`, `hooks/data-table/use-selection-reset.ts`, `lib/table/defaults.ts`, `stores/data-table/store.ts`
- **`@upstash/ratelimit`**: `lib/rate-limit/limiter.ts`
- **`@upstash/redis`**: `lib/rate-limit/limiter.ts`
- **`argon2`**: `app/api/admin/factories/route.ts`, `app/api/auth/login/route.ts`, `app/api/users/_lib/create-user.ts`, `app/api/users/_lib/update-user.ts`, `app/api/users/me/route.ts`, `scripts/seed.ts`, `scripts/test-seed/users.ts`
- **`axios`**: `lib/http.ts`
- **`class-variance-authority`**: only `components/ui`: `badge.tsx`, `button-group.tsx`, `button.tsx`, `code-block.tsx`, `field.tsx`, `input-group.tsx`, `sidebar.tsx`, `toggle-group.tsx`, `toggle.tsx`
- **`cmdk`**: only `components/ui`: `command.tsx`
- **`cn`**: `lib/utils.ts`
- **`cookie`**: `lib/api/route-handlers.ts`, `lib/auth/session.ts`
- **`date-fns`**: `app/(dashboard)/_components/dashboard/day-range.ts`, `app/(dashboard)/_components/dashboard/use-dashboard-stats.ts`, `app/(standalone)/admin/_components/quote/quote-view.tsx`, `components/data-table/date-range-picker/presets.ts`, `components/weighment-receipt/pdf/file-names.ts`, `lib/document-number.ts`, `lib/schemas/letters.ts`, `lib/service-period.ts`
- **`embla-carousel-react`**: only `components/ui`: `carousel.tsx`
- **`html2canvas-pro`**: `components/weighment-receipt/pdf/generate-pdf.ts`
- **`http-status-codes`**: `app/api/admin/factories/centers/route.ts`, `app/api/admin/factories/route.ts`, `app/api/auth/login/route.ts`, `app/api/centers/route.ts`, `app/api/entries/automatic/route.ts`, `app/api/entries/manual/route.ts`, `app/api/health/route.ts`, `app/api/support/route.ts`, `app/api/users/_lib/delete-users.ts`, `app/api/users/_lib/update-user.ts`, `app/api/users/_lib/username-taken.ts`, `app/api/users/me/route.ts`, `app/api/users/route.ts`, `app/api/weighments/manual/route.ts`, `lib/api/admin-route-handler.ts`, `lib/api/entry-images.ts`, `lib/api/errors.ts`, `lib/api/factory-api/params.ts`, `lib/api/key-route-handlers.ts`, `lib/api/plate-correction.ts`, `lib/api/request.ts`, `lib/api/route-handlers.ts`, `lib/api/void-service.ts`, `lib/auth/api-key-auth.ts`, `lib/auth/session.ts`, `lib/rate-limit/enforce.ts`, `proxy.ts`
- **`jspdf`**: `components/weighment-receipt/pdf/generate-pdf.ts`
- **`next`** (specifiers: `next`, `next/dynamic`, `next/experimental/testing/server`, `next/font/google`, `next/headers`, `next/image`, `next/link`, `next/navigation`, `next/server`): `app/(dashboard)/_components/dashboard/activity-summary.tsx`, `app/(dashboard)/centers/_components/data-table.tsx`, `app/(dashboard)/centers/page.tsx`, `app/(dashboard)/changes/page.tsx`, `app/(dashboard)/entries/_components/data-table.tsx`, `app/(dashboard)/entries/page.tsx`, `app/(dashboard)/error.tsx`, `app/(dashboard)/layout.tsx`, `app/(dashboard)/page.tsx`, `app/(dashboard)/users/_components/data-table.tsx`, `app/(dashboard)/users/page.tsx`, `app/(dashboard)/weighments/_components/data-table.tsx`, `app/(dashboard)/weighments/page.tsx`, `app/(standalone)/admin/_components/admin-panel/admin-panel.tsx`, `app/(standalone)/admin/page.tsx`, `app/(standalone)/login/_components/login-form.tsx`, `app/(standalone)/login/page.tsx`, `app/api/admin/factories/centers/route.ts`, `app/api/admin/factories/route.ts`, `app/api/admin/verify/route.ts`, `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `app/api/centers/route.ts`, `app/api/dashboard/route.ts`, `app/api/entries/automatic/route.ts`, `app/api/entries/manual/route.ts`, `app/api/factories/api-key/route.ts`, `app/api/factories/route.ts`, `app/api/health/route.ts`, `app/api/support/route.ts`, `app/api/users/me/route.ts`, `app/api/users/route.ts`, `app/api/weighments/manual/route.ts`, `app/layout.tsx`, `app/not-found.tsx`, `app/robots.ts`, `components/app-shell/booting-screen.tsx`, `components/app-shell/brand-logo.tsx`, `components/data-table/date-range-picker/date-range-picker.tsx`, `components/data-table/row-actions/actions-menu.tsx`, `components/data-table/toolbar/filter-row.tsx`, `components/layout/app-breadcrumb.tsx`, `components/layout/app-mode-switcher.tsx`, `components/layout/app-sidebar.tsx`, `components/layout/command-menu-dialog.tsx`, `components/layout/command-menu.tsx`, `components/layout/dialogs/settings/api-key-section.tsx`, `components/layout/header-search.tsx`, `components/layout/nav-group.tsx`, `components/photos/photo-zoom.tsx`, `components/records/table/record-table-dialogs.tsx`, `lib/api/admin-route-handler.ts`, `lib/api/errors.ts`, `lib/api/factory-api/read.ts`, `lib/api/key-route-handlers.ts`, `lib/api/plate-correction.ts`, `lib/api/query/changes.ts`, `lib/api/query/entity-query.ts`, `lib/api/query/entries.ts`, `lib/api/query/weighments.ts`, `lib/api/route-handlers.ts`, `lib/api/void-service.ts`, `lib/auth/session.ts`, `lib/email/notifications.ts`, `lib/proxy/routes.ts`, `lib/proxy/security-headers.ts`, `next.config.ts`, `proxy.ts`
- **`nuqs`** (specifiers: `nuqs`, `nuqs/adapters/next/app`, `nuqs/adapters/testing`): `app/(standalone)/admin/_components/admin-panel/admin-shell.tsx`, `app/(standalone)/login/_components/login-form.tsx`, `app/layout.tsx`
- **`rate-limiter-flexible`**: `lib/rate-limit/enforce.ts`, `lib/rate-limit/limiter.ts`
- **`react`**: `app/(dashboard)/_components/dashboard/activity-chart/activity-chart-panel.tsx`, `app/(dashboard)/_components/dashboard/activity-chart/slice-tooltip.tsx`, `app/(dashboard)/_components/dashboard/activity-summary.tsx`, `app/(dashboard)/_components/dashboard/enso.tsx`, `app/(dashboard)/entries/_components/add-manual-entry-dialog.tsx`, `app/(dashboard)/error.tsx`, `app/(dashboard)/users/_components/user-form.tsx`, `app/(dashboard)/weighments/_components/add-manual-weighment-dialog.tsx`, `app/(standalone)/_components/centered-page.tsx`, `app/(standalone)/_components/standalone-card.tsx`, `app/(standalone)/admin/_components/admin-panel/admin-nav.tsx`, `app/(standalone)/admin/_components/admin-panel/admin-panel.tsx`, `app/(standalone)/admin/_components/admin-panel/admin-shell.tsx`, `app/(standalone)/admin/_components/admin-panel/use-one-time-result.ts`, `app/(standalone)/admin/_components/admin-panel/use-unsaved-forms-guard.ts`, `app/(standalone)/admin/_components/letters/experience-form.tsx`, `app/(standalone)/admin/_components/letters/hike-form.tsx`, `app/(standalone)/admin/_components/letters/letter-form.tsx`, `app/(standalone)/admin/_components/letters/letters-step.tsx`, `app/(standalone)/admin/_components/letters/offer-form.tsx`, `app/(standalone)/admin/_components/letters/pdf/letter-page.tsx`, `app/(standalone)/admin/_components/letters/relieving-form.tsx`, `app/(standalone)/admin/_components/quote/devices-field.tsx`, `app/(standalone)/admin/_components/quote/quote-items-fields.tsx`, `app/(standalone)/admin/_components/quote/quote-step.tsx`, `app/(standalone)/admin/_components/shared/download-document.ts`, `app/(standalone)/admin/_components/shared/form-actions.tsx`, `app/(standalone)/admin/_components/shared/form-fields.tsx`, `app/(standalone)/admin/_components/shared/form-section.tsx`, `app/(standalone)/admin/_components/shared/unsaved-forms.ts`, `app/(standalone)/login/_components/login-form.tsx`, `app/(standalone)/login/page.tsx`, `app/error-digest.ts`, `app/layout.tsx`, `components/app-shell/booting-screen.tsx`, `components/app-shell/dashboard-shell.tsx`, `components/app-shell/dialog-boundary.tsx`, `components/app-shell/query-provider.tsx`, `components/app-shell/sidebar-default.tsx`, `components/data-table/bulk-actions-bar.tsx`, `components/data-table/busy-icon.tsx`, `components/data-table/columns/actions-columns.tsx`, `components/data-table/date-range-picker/date-range-picker.tsx`, `components/data-table/layout.tsx`, `components/data-table/pagination.tsx`, `components/data-table/row-actions/actions-menu.tsx`, `components/data-table/row-actions/row-details-dialog.tsx`, `components/data-table/row-actions/row-details.tsx`, `components/data-table/table-grid.tsx`, `components/data-table/toolbar/criteria-bar.tsx`, `components/data-table/toolbar/faceted-filter.tsx`, `components/data-table/toolbar/filter-row.tsx`, `components/data-table/toolbar/search-input.tsx`, `components/data-table/toolbar/sortable-sort-chip.tsx`, `components/data-table/toolbar/toolbar.tsx`, `components/dialogs/callout.tsx`, `components/dialogs/confirm-action-dialog.tsx`, `components/dialogs/form-dialog-root.tsx`, `components/dialogs/form-dialog-shell.tsx`, `components/dialogs/icon-dialog-title.tsx`, `components/dialogs/unavailable-action-dialog.tsx`, `components/forms/character-count.tsx`, `components/forms/form-errors.tsx`, `components/forms/form-field.tsx`, `components/forms/image-upload/image-upload-field.tsx`, `components/forms/image-upload/use-object-urls.ts`, `components/forms/number-input.tsx`, `components/forms/password-change-section.tsx`, `components/forms/required-field-label.tsx`, `components/forms/single-select-combobox.tsx`, `components/guidebook/guidebook-dialog.tsx`, `components/guidebook/guidebook-topic.tsx`, `components/guidebook/primitives.tsx`, `components/guidebook/sections/types.ts`, `components/layout/app-sidebar.tsx`, `components/layout/command-menu.tsx`, `components/layout/dialogs/account/account-password-fields.tsx`, `components/layout/dialogs/profile-dialog-body.tsx`, `components/layout/dialogs/settings/api-key-section.tsx`, `components/layout/dialogs/settings/factory-form.tsx`, `components/layout/dialogs/settings/new-api-key-dialog.tsx`, `components/layout/header-search.tsx`, `components/layout/nav-user.tsx`, `components/layout/segmented-toggle.tsx`, `components/layout/use-logout.ts`, `components/photos/photo-zoom.tsx`, `components/photos/photos-dialog/photos-dialog-header.tsx`, `components/photos/photos-dialog/photos-dialog.tsx`, `components/photos/photos-dialog/use-carousel-position.ts`, `components/record-details/footer.tsx`, `components/record-details/headline.tsx`, `components/record-details/lines.tsx`, `components/record-details/reference-details.tsx`, `components/record-details/stats.tsx`, `components/records/columns/record-columns.tsx`, `components/records/details/entry-details.tsx`, `components/records/details/entry-pairing.tsx`, `components/records/details/weighment-details.tsx`, `components/records/plate/correct-plate-dialog.tsx`, `components/records/use-auto-select-single-center.ts`, `components/weighment-receipt/pdf/generate-pdf.ts`, `components/weighment-receipt/sections/details-frame.tsx`, `components/weighment-receipt/sections/header.tsx`, `components/weighment-receipt/sections/page-footer.tsx`, `components/weighment-receipt/sections/section.tsx`, `components/weighment-receipt/views/receipt-layout.tsx`, `components/weighment-receipt/views/receipt-page.tsx`, `hooks/data-table/use-clamp-page.ts`, `hooks/data-table/use-data-table.ts`, `hooks/data-table/use-selection-reset.ts`, `hooks/data-table/use-table-fetch-state.ts`, `hooks/use-debounce.ts`, `hooks/use-lazy-dialog.ts`, `hooks/use-mobile.ts`, `hooks/use-retained-dialog.ts`, `hooks/use-weighment-pdf-download.ts`, `lib/auth/session.ts`, `lib/icons.ts`
- **`react-day-picker`**: `components/data-table/date-range-picker/date-range-picker.tsx`, `components/data-table/date-range-picker/preset-list.tsx`, `components/data-table/date-range-picker/presets.ts`, `components/data-table/date-range-picker/range-label.tsx`, `components/data-table/date-range-picker/range-picker-panel.tsx`, `hooks/data-table/table-actions.ts`, `lib/table/date-range.ts`
- **`react-dom`** (specifiers: `react-dom`, `react-dom/client`): `app/(standalone)/admin/_components/quote/quote-items-fields.tsx`, `components/weighment-receipt/pdf/generate-pdf.ts`
- **`react-dropzone`**: `components/forms/image-upload/image-dropzone.tsx`, `components/forms/image-upload/image-upload-field.tsx`, `components/forms/image-upload/upload-utils.ts`
- **`react-error-boundary`**: `app/(dashboard)/_components/dashboard/activity-summary.tsx`, `components/app-shell/dialog-boundary.tsx`, `components/data-table/content.tsx`, `components/data-table/date-range-picker/date-range-picker.tsx`, `components/data-table/toolbar/filter-row.tsx`
- **`react-hook-form`**: `app/(dashboard)/centers/_components/edit-dialog.tsx`, `app/(dashboard)/entries/_components/add-manual-entry-dialog.tsx`, `app/(dashboard)/users/_components/create-user-dialog.tsx`, `app/(dashboard)/users/_components/edit-user-dialog.tsx`, `app/(dashboard)/users/_components/role-select.tsx`, `app/(dashboard)/users/_components/user-form.tsx`, `app/(dashboard)/weighments/_components/add-manual-weighment-dialog.tsx`, `app/(dashboard)/weighments/_components/reading-panel.tsx`, `app/(standalone)/admin/_components/admin-panel/add-centers-step.tsx`, `app/(standalone)/admin/_components/admin-panel/create-factory-step.tsx`, `app/(standalone)/admin/_components/admin-panel/password-step.tsx`, `app/(standalone)/admin/_components/letters/letter-form.tsx`, `app/(standalone)/admin/_components/letters/letterhead-form.tsx`, `app/(standalone)/admin/_components/letters/salary-fields.tsx`, `app/(standalone)/admin/_components/quote/devices-field.tsx`, `app/(standalone)/admin/_components/quote/quote-items-fields.tsx`, `app/(standalone)/admin/_components/quote/quote-step.tsx`, `app/(standalone)/admin/_components/shared/form-fields.tsx`, `app/(standalone)/login/_components/login-form.tsx`, `components/forms/character-count.tsx`, `components/forms/dialog-action-footer.tsx`, `components/forms/form-errors.tsx`, `components/forms/form-field.tsx`, `components/forms/image-upload/upload-utils.ts`, `components/forms/password-change-section.tsx`, `components/forms/reason-field.tsx`, `components/forms/user-fields.tsx`, `components/forms/vehicle-number-field.tsx`, `components/layout/dialogs/account/account-form.tsx`, `components/layout/dialogs/account/account-password-fields.tsx`, `components/layout/dialogs/settings/factory-form.tsx`, `components/layout/dialogs/settings/settings-form.tsx`, `components/layout/dialogs/support-dialog.tsx`, `components/records/plate/correct-plate-dialog.tsx`, `components/records/reading-fields.tsx`, `components/records/reason-submit-section.tsx`, `components/records/use-auto-select-single-center.ts`, `components/records/void/void-record-dialog.tsx`
- **`recharts`**: `app/(dashboard)/_components/dashboard/activity-chart/series-chart.tsx`, `app/(dashboard)/_components/dashboard/activity-chart/slice-label.tsx`
- **`resend`**: `lib/email/index.ts`
- **`server-only`**: `lib/api/admin-route-handler.ts`, `lib/api/entry-images.ts`, `lib/api/errors.ts`, `lib/api/factory-api/params.ts`, `lib/api/factory-api/read.ts`, `lib/api/factory-api/serialize.ts`, `lib/api/index.ts`, `lib/api/key-route-handlers.ts`, `lib/api/plate-correction.ts`, `lib/api/query/changes.ts`, `lib/api/query/date-range.ts`, `lib/api/query/entity-query.ts`, `lib/api/query/entries.ts`, `lib/api/query/filters.ts`, `lib/api/query/pagination.ts`, `lib/api/query/relation-search.ts`, `lib/api/query/search.ts`, `lib/api/query/sorting.ts`, `lib/api/query/weighments.ts`, `lib/api/r2.ts`, `lib/api/request.ts`, `lib/api/route-handlers.ts`, `lib/api/void-service.ts`, `lib/auth/admin.ts`, `lib/auth/api-key-auth.ts`, `lib/auth/cookies.ts`, `lib/auth/errors.ts`, `lib/auth/index.ts`, `lib/auth/session.ts`, `lib/email/index.ts`, `lib/email/notifications.ts`, `lib/proxy/routes.ts`, `lib/proxy/security-headers.ts`, `lib/rate-limit/client-ip.ts`, `lib/rate-limit/enforce.ts`, `lib/rate-limit/index.ts`, `lib/rate-limit/limiter.ts`, `lib/rate-limit/limiters.ts`, `lib/supabase.ts`
- **`shadcn`** (specifiers: `shadcn/tailwind.css`): `app/globals.css`
- **`tw-animate-css`**: `app/globals.css`
- **`usehooks-ts`**: `app/(dashboard)/_components/dashboard/activity-chart/activity-chart-panel.tsx`, `components/data-table/table-grid.tsx`, `components/layout/command-menu.tsx`
- **`yet-another-react-lightbox`** (specifiers: `yet-another-react-lightbox`, `yet-another-react-lightbox/plugins/zoom`, `yet-another-react-lightbox/styles.css`): `components/photos/photo-lightbox.tsx`
- **`zod`**: `app/(standalone)/admin/_components/letters/letter-form.tsx`, `app/api/dashboard/route.ts`, `env.ts`, `lib/api/factory-api/params.ts`, `lib/api/plate-correction.ts`, `lib/api/query/date-range.ts`, `lib/api/query/filters.ts`, `lib/api/query/pagination.ts`, `lib/api/request.ts`, `lib/schemas/centers.ts`, `lib/schemas/changes/changes.ts`, `lib/schemas/changes/record-change.ts`, `lib/schemas/entries/inputs.ts`, `lib/schemas/entries/schemas.ts`, `lib/schemas/factory.ts`, `lib/schemas/letters.ts`, `lib/schemas/multiline.ts`, `lib/schemas/onboarding.ts`, `lib/schemas/quote.ts`, `lib/schemas/select-columns.ts`, `lib/schemas/support.ts`, `lib/schemas/users.ts`, `lib/schemas/weighments/inputs.ts`, `lib/schemas/weighments/schemas.ts`, `lib/validation/helpers.ts`, `lib/validation/images.ts`, `lib/validation/void.ts`, `lib/validation/weights.ts`, `scripts/parse-or-exit.ts`, `scripts/r2.ts`, `scripts/seed-cli.ts`, `scripts/supabase.ts`, `stores/data-table/merge-persisted.ts`, `stores/use-dashboard-range-store.ts`, `stores/use-letterhead-store.ts`, `stores/use-mode-store.ts`
- **`zustand`** (specifiers: `zustand`, `zustand/middleware`, `zustand/middleware/immer`): `stores/browser-storage.ts`, `stores/data-table/store.ts`, `stores/use-dashboard-range-store.ts`, `stores/use-factory-store.ts`, `stores/use-letterhead-store.ts`, `stores/use-mode-store.ts`, `stores/use-shell-dialog-store.ts`, `stores/use-user-store.ts`
- **`tailwindcss`**: `app/globals.css`
- **`vitest`** (specifiers: `vitest`, `vitest/config`): `vitest.config.ts`

## 3. Package scripts

| Script | Command | Purpose |
|---|---|---|
| `dev` | `next dev` | Development server (port 3000) |
| `build` | `next build` | Production build. Needs the environment variables or `SKIP_ENV_VALIDATION=1` |
| `start` | `next start` | Serve the build |
| `lint` | `oxlint --fix` | Lint and fix |
| `fmt` | `oxfmt` | Format |
| `type-check` | `tsc --noEmit` | Types. In a fresh clone run `next typegen` first (CI does) |
| `test` | `vitest run` | Whole suite, once |
| `schema:build` | `node --experimental-strip-types scripts/build-schema.ts` | Join `schema/*.sql` into `schema.sql` |
| `seed` | `node scripts/seed.ts` | Onboard one client |
| `test-seed` | `node scripts/test-seed/index.ts` | High-volume test data |
| `reset` | `node scripts/reset.ts` | Delete all rows and photos |

The scripts run TypeScript directly with Node's type stripping, so files they import use relative paths with a `.ts` extension, never the `@/` alias.

## 4. Environment variables (`.env.example`, `env.ts`)

`env.ts` is outside this document's file list but is the consumer of `.env.example`. It uses `createEnv` from `@t3-oss/env-nextjs`. Every variable is required, checked once when the module loads. `emptyStringAsUndefined: true` makes a blank value count as missing. The check is skipped when `SKIP_ENV_VALIDATION` is set to anything non-empty or `NODE_ENV` is `test`. There are no client variables.

| Variable | Rule | Used by | Purpose |
|---|---|---|---|
| `SUPABASE_URL` | URL, http or https | `lib/supabase.ts`, scripts | Project REST address |
| `SUPABASE_SECRET_KEY` | non-empty | `lib/supabase.ts`, `lib/auth/session.ts`, scripts | Service key. **Also the HMAC-SHA256 key that signs session tokens**, so rotating it signs everyone out |
| `UPSTASH_REDIS_REST_URL` | URL, http or https | `lib/rate-limit/limiter.ts` | Shared rate-limit counters |
| `UPSTASH_REDIS_REST_TOKEN` | non-empty | `lib/rate-limit/limiter.ts` | Token for them |
| `ADMIN_PANEL_PASSWORD` | non-empty | `lib/auth/admin.ts` | Password of the `/admin` onboarding panel |
| `R2_ACCOUNT_ID` | non-empty | `lib/api/r2.ts`, `scripts/r2.ts` | Endpoint `https://<id>.r2.cloudflarestorage.com` |
| `R2_ACCESS_KEY_ID` | non-empty | same | S3 credentials |
| `R2_SECRET_ACCESS_KEY` | non-empty | same | S3 credentials |
| `R2_BUCKET` | non-empty | same | Photo bucket |
| `R2_PUBLIC_URL` | URL, http or https | same | Public base of the bucket; one trailing `/` is stripped |
| `RESEND_API_KEY` | non-empty | `lib/email/index.ts` | Resend |
| `RESEND_FROM_EMAIL` | a bare email address (`z.email()`) | `lib/email/index.ts` | Sender. `Name <address>` form is refused. The example value is Resend's shared test sender; the comment says to use a verified domain in production |
| `NODE_ENV` | `development`, `test` or `production`; default `development` | cookies (`secure`), CSP, HSTS | Set by the tooling |
| `SKIP_ENV_VALIDATION` | any non-empty value | `env.ts` | Bypass, e.g. a build without secrets. Mentioned only in a comment in `.env.example` |

GitHub Actions also needs the repository secret `HEALTHCHECK_URL` (section 7).

`.env.example` contains placeholders only. Real values live in `.env.local` or `.env`, which are git-ignored.

`instrumentation.ts` exports `register()`, which does `await import("./env")`, so a missing variable stops the server at startup and names it, rather than failing the first request.

PORT: `instrumentation.ts` is a Next hook that runs once per server instance.

## 5. Config files

### 5.1 `next.config.ts`

| Setting | Value | Effect |
|---|---|---|
| `reactCompiler.panicThreshold` | `"critical_errors"` | The build fails on code the compiler cannot safely compile |
| `poweredByHeader` | `false` | No `X-Powered-By` |
| `cacheComponents` | `true` | Next Cache Components: routes stay mounted but hidden (`Activity`) when left; dynamic data needs a Suspense boundary. All page files opt out of instant validation with `export const instant = false` |
| `partialPrefetching` | `true` | Partial prefetching |
| `experimental.optimizePackageImports` | `["@hugeicons/core-free-icons"]` | Avoid loading every icon |
| `headers()` | the table below on `source: "/:path*"` | Static security headers on every path, including static files that the proxy matcher skips |

| Header | Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `X-DNS-Prefetch-Control` | `off` |
| `Strict-Transport-Security` (only when `NODE_ENV === "production"`) | `max-age=31536000; includeSubDomains` |

The Content-Security-Policy is not here: it is built in the proxy from the runtime storage origin (`lib/proxy/security-headers.ts`).

PORT: React behaviour of hidden, still-mounted routes comes from `cacheComponents`. Several client behaviours exist only because of it (login form reset, clearing the last user's rows on hidden pages, a full page load for a different user).

### 5.2 `tsconfig.json`

`target` ES2017; `lib` dom, dom.iterable, esnext; `allowJs`, `skipLibCheck`, `strict`, `noEmit`, `esModuleInterop`, `resolveJsonModule`, `isolatedModules`, `incremental`, `allowImportingTsExtensions` all true; `module` esnext; `moduleResolution` bundler; `jsx` react-jsx; plugin `next`; path alias `@/*` to `./*` (the repo root, there is no `src/`). Includes `next-env.d.ts`, all `.ts`, `.tsx`, `.mts`, and the generated types in `.next/types` and `.next/dev/types`. Excludes `node_modules`.

### 5.3 `postcss.config.mjs`

One plugin, `@tailwindcss/postcss`, with no options. Tailwind 4 is configured in CSS (`app/globals.css`); there is no `tailwind.config`.

### 5.4 `components.json` (shadcn)

| Key | Value |
|---|---|
| `style` | `base-mira` (Base UI primitives, not Radix) |
| `rsc`, `tsx` | `true`, `true` |
| `tailwind.config` | empty (Tailwind 4) |
| `tailwind.css` | `app/globals.css` |
| `tailwind.baseColor` | `neutral` |
| `tailwind.cssVariables` | `true` |
| `tailwind.prefix` | empty |
| `iconLibrary` | `hugeicons` |
| `rtl` | `false` |
| `aliases` | components `@/components`, utils `@/lib/utils`, ui `@/components/ui`, lib `@/lib`, hooks `@/hooks` |
| `menuColor` / `menuAccent` | `default` / `subtle` |
| `registries` | none |

The `components/ui` set present: avatar, badge, breadcrumb, button-group, button, calendar, card, carousel, chart, checkbox, code-block, combobox, command, dialog, dropdown-menu, field, input-group, input, kbd, label, password-input, popover, radio-group, select, separator, sheet, sidebar, skeleton, spinner, switch, table, textarea, toast, toggle-group, toggle, tooltip.

### 5.5 `.oxlintrc.json`

Default oxlint rules. Ignores `.agents/**`, `.claude/**`, `.agent/**`, `.cursor/**`, `.gemini/**`. CI adds `--deny-warnings`. There is no oxfmt config in the snapshot.

### 5.6 `pnpm-workspace.yaml`

- `allowBuilds`: `argon2: true`; `core-js`, `sharp`, `unrs-resolver`: `false`. Only argon2 may run an install script. `sharp` not being built matters to Next's image optimizer.
- `permissions` for `@tanstack/react-table`: skills `getting-started`, `migrate-v8-to-v9`, `table-state`.
- `skills.dirs`: `.agent/skills`, `.agents/skills`, `.claude/skills`, `.cursor/skills`, `.gemini/skills`, `.github/skills`.

The last two keys configure agent-skill tooling, not a workspace. This is a single-package repository.

### 5.7 `vitest.config.ts`

| Setting | Value |
|---|---|
| alias `@/env` | `tests/stubs/env.ts` (declared before `@`, which would match first) |
| alias `@` | repo root |
| alias `server-only` | `tests/stubs/server-only.ts` |
| `include` | `tests/**/*.test.{ts,tsx}` |
| `setupFiles` | `tests/setup.ts` |
| `restoreMocks`, `unstubEnvs`, `unstubGlobals` | `true` |

The default environment is Node; DOM tests opt in per file. No globals, no coverage thresholds.

### 5.8 `.gitignore`

Ignores `/node_modules`, `.pnp*`, Yarn folders, `/coverage`, `/.next/`, `/out/`, `/build`, `.DS_Store`, `*.pem`, debug logs, `.env*` except `.env.example`, `.vercel`, `*.tsbuildinfo`, `next-env.d.ts`, `/gluvok-migration*` (output of an earlier data migration that holds password hashes and API keys) and `.spartan/ai.env`.

### 5.9 `skills-lock.json`

Version 2, 36 agent skills pinned by source repository, path, commit and content hash. Development tooling only; the app never reads it.

| Source | Skills |
|---|---|
| `emilkowalski/skills` | apple-design |
| `cursor/plugins` | deslop |
| `vercel-labs/skills` | find-skills |
| `Nutlope/hallmark` | hallmark |
| `pbakaus/impeccable` | impeccable |
| `shadcn/ui`, `shadcn-ui/ui` | migrate-radix-to-base (no commit recorded), shadcn |
| `vercel-labs/openreview` | next-best-practices, next-cache-components |
| `vercel/next.js` | next-cache-components-adoption, next-dev-loop |
| `planetscale/skills` | 15 `planetscale-*` skills |
| `supabase/agent-skills` | supabase, supabase-postgres-best-practices |
| `tanstack-skills/tanstack-skills` | tanstack-query |
| `nextlevelbuilder/ui-ux-pro-max-skill` | ui-ux-pro-max |
| `upstash/skills` | upstash-ratelimit-js, upstash-redis-js |
| `vercel-labs/agent-skills` | vercel-composition-patterns, vercel-react-best-practices, web-design-guidelines |
| `antfu/skills` | vitest |

## 6. Metadata files and assets

| File | Format | Use |
|---|---|---|
| `app/favicon.ico` | ICO, one 32x32 icon, 32-bit | Browser tab icon, by Next file convention |
| `app/icon.png` | PNG 512x512 RGBA (91,577 bytes) | `<link rel="icon">`, by file convention |
| `app/apple-icon.png` | PNG 180x180 RGBA (13,932 bytes) | Apple touch icon, by file convention |
| `public/logo.png` | PNG 2048x2048 RGBA (1,366,905 bytes) | Served at `/logo.png`. Drawn by `components/app-shell/brand-logo.tsx` and by the receipt branding, `components/weighment-receipt/sections/branding.tsx`. The only file in `public/` |
| `app/robots.ts` | code | `robots.txt` with `User-Agent: *`, `Disallow: /`. Mesto is internal, so no page may be indexed |

The proxy matcher in `proxy.ts` skips `favicon.ico`, `logo.png`, `icon.png`, `apple-icon.png` and `robots.txt`; keep all five reachable without a session. There is no web manifest, sitemap or Open Graph image.

PORT: Next turns `app/icon.png`, `app/apple-icon.png`, `app/favicon.ico` and `app/robots.ts` into routes and head tags. Elsewhere the files, the `<link>` tags and a `robots.txt` must be provided explicitly.

Head metadata from the root layout (described fully with the app shell): title default `Mesto`, template `%s | Mesto`, description `Mesto Automations Platform`, theme colour `#eceeea`.

## 7. CI and scheduled workflows

### 7.1 `.github/workflows/ci.yml` ("CI")

Runs on every `push` and every `pull_request`. Permissions `contents: read`. Concurrency group `ci-${{ github.ref }}`, cancelling a run in progress. One job, `check`, on `ubuntu-latest`, 15-minute timeout:

1. `actions/checkout@v4`
2. `pnpm/action-setup@v4` (version from `packageManager`)
3. `actions/setup-node@v4` with `lts/*` and the pnpm cache
4. `pnpm install --frozen-lockfile`
5. Lint: `pnpm exec oxlint --deny-warnings`
6. Format: `pnpm exec oxfmt --check app hooks lib stores tests proxy.ts next.config.ts` plus every folder in `components/` except `components/ui`
7. Type check: `pnpm exec next typegen && pnpm type-check` (typegen writes `PageProps` and `LayoutProps`)
8. Test: `pnpm test`

`next build` is deliberately not run, because it imports the Supabase, R2 and Upstash clients, which need production secrets. There is no deploy step in the repository.

### 7.2 `.github/workflows/keep-warm.yml` ("Keep warm")

Cron `*/30 * * * *` (every 30 minutes) and manual dispatch. No permissions. 2-minute timeout. Calls the health check with `curl --fail --silent --show-error --retry 3 --retry-delay 10 --max-time 30 "$HEALTHCHECK_URL"`. If the secret is empty it fails with `Set the HEALTHCHECK_URL repository secret.` The secret should be `https://<production domain>/api/health`.

PORT: this workflow exists only so that Supabase does not pause an idle database. The health route is limited to 6 calls a minute per address, which this stays under.

### 7.3 Database job

PORT: `schema/09_jobs.sql` schedules `delete-expired-sessions` with `pg_cron` at `0 * * * *`, running `public.delete_expired_sessions()`. It is the only scheduled application job.

## 8. `README.md`: facts not obvious elsewhere

- Entities: factories (tenants), centers (scale locations, each with an API key), users, sessions, `automatic_entries` and `manual_entries`, `automatic_weighments` and `manual_weighments`, support requests.
- `gross` and `tare` are stored when two entries are paired and `gross` is never below `tare`; `net` is the only generated column. `split` marks an automatic weighment broken up by a plate correction; manual weighments are never split.
- Home, Weighments, Entries and Changes share one URL per page for both modes. A header toggle picks the mode, remembered per page in the browser under `mesto_entity_mode`. Table filters, sorting and layout are kept under `mesto_tables_state`.
- Automatic weighment tables omit the Operator column; manual ones include it.
- Sessions: cookie `mesto_session`, HTTP-only, fixed 7 days, not extended by use; only a SHA-256 digest is stored.
- Search, as the README describes it (the route documents have the code): Centers by name (ILIKE) or exact id; Weighments by vehicle number (ILIKE), id, net, gross, tare and in/out center names, plus creators' names in manual mode; Users by name or username (ILIKE) or id. Default order is `created_at DESC`.
- README claims not confirmed in this check: automatic weighment tables "show In/Out ANPR camera badges" (no source file under `app`, `components` or `lib` mentions ANPR).
- No sign-up and no password reset by email.
- Database change procedure: edit `schema/*.sql`, run `pnpm schema:build`, apply `schema.sql` in the Supabase SQL editor. `schema.sql` drops every table first.
- It lists the API routes; the route documents are the detailed reference. The external API is documented in `docs/api-v1.md`.

## 9. Project rules

`AGENTS.md` and `CLAUDE.md` have the same content, except that `CLAUDE.md` also has the generated "Report Next.js feedback" block. `next dev` rewrites the Next blocks in both files; they do not apply off Next. The rules that carry over:

1. **Think before coding.** State assumptions, present alternatives, ask when unclear, push back on overcomplication.
2. **Simplicity first.** Minimum code; no speculative features, single-use abstractions, unrequested options or handling of impossible errors.
3. **Surgical changes.** Touch only what the request needs, match the existing style, remove only the orphans your change made, mention unrelated dead code rather than deleting it.
4. **Goal-driven execution.** Turn a task into something checkable (a failing test first) and loop until it passes.
5. **Local documentation first.** Read `docs/shadcn` before touching a component, `docs/zustand` before a store, `docs/zod` before a schema. Do not rely on memory.
6. **Run the `find-skills` skill** before a non-trivial task (`pnpx skills find`).
7. **Only `pnpm` and `pnpx`**, never `npm` or `npx`.

`.claude/CLAUDE.md` and `.claude/rules/**` are a generic toolkit. Its Kotlin, Micronaut, Terraform and "no foreign keys, soft delete" database rules do not describe this codebase, which has foreign keys with `ON DELETE RESTRICT`, integer ids and no `deleted_at`. Do not take them as facts about the app.

The Next-specific rule "this is not the Next.js you know, read `node_modules/next/dist/docs/`" applies only while on Next.

## 10. Quirks and suspected bugs

1. **README is out of date about the proxy.** It says `proxy.ts` looks the session up in the database for pages. `tests/proxy.test.ts` pins the opposite: the proxy only checks the token's signature, and the page render does the single lookup.
2. **Session signing reuses the Supabase key.** Any port that drops Supabase must supply a separate signing secret.
3. **CI format check omits some source**: `scripts/`, `env.ts`, `instrumentation.ts`, `vitest.config.ts` and `app`-external config files other than `next.config.ts`.
4. **CI runs twice** for a branch with an open pull request (`push` and `pull_request` have different refs, so the concurrency group does not merge them).
5. **CI never builds**, so a React Compiler panic or a prerender error is found only at deploy time.
6. `.claude/rules/frontend-react/FRONTEND.md` tells contributors to run `yarn build` or `npm run build`, and to convert case in API clients. Both contradict this project: pnpm only, and the API and TypeScript both use snake_case.
7. `RESEND_FROM_EMAIL` cannot carry a display name because it is validated as a bare address.
8. `public/logo.png` is 1.37 MB at 2048x2048 but is only ever drawn as a small mark.

## Source files

| Path | What it does |
|---|---|
| `.env.example` | Environment variable template, placeholders only |
| `.github/workflows/ci.yml` | Lint, format, type and test checks |
| `.github/workflows/keep-warm.yml` | Half-hourly health check |
| `.gitignore` | Ignored files |
| `.oxlintrc.json` | Linter ignore list |
| `AGENTS.md` | Project rules for agents |
| `CLAUDE.md` | Same rules plus the Next feedback block |
| `README.md` | Overview, API route table, commands |
| `app/apple-icon.png` | Apple touch icon |
| `app/favicon.ico` | Favicon |
| `app/icon.png` | Browser icon |
| `app/robots.ts` | Blocks all crawlers |
| `components.json` | shadcn configuration |
| `instrumentation.ts` | Validates the environment at server start |
| `next.config.ts` | Next options and static security headers |
| `package.json` | Dependencies and scripts |
| `pnpm-lock.yaml` | Resolved versions |
| `pnpm-workspace.yaml` | Install-script allow list, skill folders |
| `postcss.config.mjs` | Tailwind plugin |
| `public/logo.png` | Brand logo |
| `skills-lock.json` | Pinned agent skills |
| `tsconfig.json` | TypeScript options |
| `vitest.config.ts` | Test runner options |
