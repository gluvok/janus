# Porting order and owner decisions

How to move the `migration` branch to `void` in phases that can each be checked. File numbers refer to the documents in this folder. "T1" to "T7" are the hosted database tests in `02-postgres-to-d1.md` section 9.

## 1. Rules for the work

1. **The `migration` branch is the specification.** When a document and the code disagree, the code on `migration` wins; correct the document.
2. Keep API paths, answers, error texts and codes unless a decision below changes them. Devices and factories' systems depend on them.
3. Keep the quirks listed in each document, unless the owner asks for a fix. A port that also changes behaviour is hard to check.
4. Never delete business records; mark them. No layout shift in dialogs. Table state stays in localStorage, not in the URL.
5. Use pnpm. Read the installed Void docs, not web pages.
6. Each phase ends with formatting, lint, type check and tests passing, and its checks done.

## 2. Decisions only the owner can make

Answer D1 to D8 before phase 1; the rest can wait until the phase named.

| # | Question | Options | Recommendation | Needed by |
|---|---|---|---|---|
| D1 | Move the existing Supabase data, or start empty? | Move; start empty | If real factories use the app now, move it. Decide first: it sets the size of phases 1, 2 and 9 | 1 |
| D2 | How are weights stored? | Hundredths of a kg; whole kg (the branch now) | **Hundredths.** The app accepts two decimals, and rounding could make two readings equal, which voids both | 1 |
| D3 | Where does it run? | Own Cloudflare account; a Void platform | **Own account, Workers Paid.** Email to any address needs Paid there, and it avoids the platform's 200 emails a month | 1 |
| D4 | One clean first database migration, or a second on top? | Regenerate; add | **Regenerate**, if no hosted database holds data yet. Afterwards commit a migration for each schema change: a deploy stops without it. This differs from the rule "no migration files while testing", which can still hold for local work with `void db push` | 1 |
| D5 | Existing passwords | Check old hashes and convert at login; hand out new passwords; not needed if starting empty | Convert at login for many users, new passwords for few | 2 |
| D6 | User ids | Text ids only; also keep a small number | **Text only.** Show usernames where the users table showed `#12` | 1 |
| D7 | Who may open a photo? | Public address; signed address; signed-in only | **Signed address** plus session. Signed-in only breaks emails and the v1 API | 4 |
| D8 | Product name | Mesto; Janus | The branch uses both. Pick one for titles, emails and slips; the source says Mesto | 5 |
| D9 | Email sender | `void/email`; Resend | `void/email` on an own account with Paid (no duplicate protection on retries there, `03` 8.2); Resend if D3 is a Void platform or the domain can't move | 7 |
| D10 | Rate limits | Durable State; Cloudflare binding | **Durable State**: the source's windows are up to an hour | 2 |
| D11 | Session length | Fixed 7 days as now; extended while in use | **Fixed**, same as now | 2 |
| D12 | Login page | `/login` as now; at `/` as on the branch | **`/login`**, with `?next=` | 3 |
| D13 | Colours | The source's palette; a new one | **The source's palette**, as in `50-design-tokens-and-app-shell.md`. A cool blue one (background `#f0f8ff`) was tried on `migration` on 2026-12-27 and undone the same day | 3 |
| D14 | React Compiler | On (experimental Rust version, or Babel); off | On if a trial build works (needs `oxc-transform-react` installed); else off, and measure the tables | 3 |
| D15 | Delete the old `schema/*.sql` on the void branch? | Delete; keep | **Delete.** Out of date and unused | 1 |
| D16 | Which branch deploys? | `main` (in the workflow now); `master`; `void` | `master`, or by hand until launch. Now it never runs | 9 |
| D17 | v1 time format: `...+00:00` with microseconds becomes `...Z` with milliseconds | Accept; imitate the old form | **Accept**, both are ISO 8601, but tell the factories that use it | 8 |
| D18 | Keep the odd rules in `11` section 10 (old unpaired entries stay behind, no time limit on pairing, equal weights void silently)? | Keep; change | **Keep** for the port; discuss after launch | 4 |

## 3. Phases

```text
0 prepare -> 1 data model -> 2 auth and API base -> 3 shell and design -> 4 record API -> 5 record pages
                                                                          |-> 6 admin, users, centers
                                                                          |-> 7 email and jobs
                                                                          |-> 8 factory API
                                                             all of them -> 9 data move and launch
```

Phase 3 can run beside phase 4. Phases 6, 7 and 8 don't depend on each other.

### Phase 0: prepare

**Read:** `01`, `80`.

- Copy these documents to the void branch. `docs/` there already holds vendored references, so use a folder of its own, for example `docs/port/`.
- Make a throwaway hosted project and run T1, T2, T3, T4 and T6.
- On that hosted project also repeat what already works locally: a 3.2 MB upload and `c.executionCtx.waitUntil`. (`routes/api/auth/*` can't be reached: settled, `03` 5.2.)

**Check:** each test has a written result. **If T1 fails, stop**: the write design in `02` depends on it; the fallback is a Durable Object that does the writes.

### Phase 1: data model

**Read:** `02`, `10`, `11`, `81`. **Needs:** D1 to D4, D6, D15.

- Replace `db/schema/*` with `02` section 4 and generate the migration. Look at the SQL for `active_in_entry_id` and `active_out_entry_id`.
- Add the batch helper and the write statements (`02` sections 5 and 6), with tests on `node:sqlite`.
- Update the seeds: new tables, split records, weight unit, factory email.
- Fix or remove the branch's dashboard, which reads the old tables.

**Check:**
- `void db reset` and seeding work from nothing.
- The scenario list in `02` section 6 passes as an automated test: pairing, replay, equal weights, split and re-match, each guard.
- After seeding: no entry in two live weighments, no unpaired `out` entry, an empty `write_guards`.

### Phase 2: auth and API base

**Read:** `03` sections 2, 5, 7, 8; `30`, `31`, `32`, `33`; `21` sections 2 to 5. **Needs:** D5, D10, D11.

- `auth.ts` rules, closed Better Auth endpoints, login, logout, `users/me`.
- Error mapping, origin check, session, key and panel wrappers, rate limits, client address.
- `env.ts`, security headers, health route, session cleanup job.
- Zod schemas and the role matrix.

**Check:**
- The sixth wrong password in 15 minutes gives 429 with `Retry-After`; a right one clears the count.
- Changing a password, username or role ends that user's other sessions; one's own session goes on.
- Every path listed in `03` 5.3 gives 404, `/api/auth/update-user` and `/api/auth/verify-password` first; `/api/auth/get-session` and `/api/auth/sign-out` work.
- A write with a foreign or missing `Origin` gives 403.
- The tests in `82` for auth, limits, roles and the proxy pass.

### Phase 3: shell and design

**Read:** `03` sections 3, 4, 9; `50`, `51`, `52`, `71`. **Needs:** D8, D12 to D14.

- Libraries, styles, fonts, the source's `components/ui`, icons, small logo.
- Root layout, boot screen, session middleware, sidebar, header, breadcrumb, mode switch, command menu, shortcuts.
- Login page, error and not-found pages, shared form fields and dialogs, guidebook.

**Check:**
- The login page loads its scripts, styles and logo when signed out, in a **production build** as well as in dev (`03` 3.1).
- Every page has its own title; none shows `Mesto | Mesto`.
- Side by side with `migration` at 375, 768 and 1440 px: same positions, sizes and colours.
- Signed out, `/users?x=1` goes to login and returns there afterwards. `?next=//evil.example` goes to `/`.
- Reloading shows no flash of default table state or sidebar width.
- No console errors from the content policy.

### Phase 4: record API

**Read:** `02` sections 6 to 8; `20` sections 10 to 15; `21`; `11` section 9. **Needs:** D7, D18; phases 1 and 2.

- Reads: entries, weighments, changes, dashboard.
- Writes: device upload, manual entry and weighment, voids, corrections.
- Photos: upload checks, storage, cleanup, reading.

**Check:**
- A real or simulated device posts the same request to both systems and reads the same status and body, for a new reading, a repeat, a bad key, a bad photo and an oversized photo.
- Every 409 text in `20` can be produced.
- Two simultaneous posts of one key store one entry; of one plate, one weighment.
- A failed write leaves no photo behind; a lost answer doesn't delete photos.
- Search, each filter, each sort and a page past the end agree with the source on the same seed data.
- A page of 100 records with every filter set works (bound-value limit), and in and out centers aren't swapped or missing (`db.batch` trap, `02` section 1).
- A photo opened twice in a signed-in browser answers 304 the second time.
- T5 with a year of data.

### Phase 5: record pages

**Read:** `60`, `61`, `62`, `63`, `70`, `71`, `52`. **Needs:** phases 3 and 4.

Order: table system, Entries, Weighments, details and photos, Changes, void and correction dialogs, add dialogs, slips, Home.

**Check:**
- Table state survives a reload, per table and mode.
- Slips: one, several, manual and automatic, with one and two photos per row; compared page by page with the source.
- Buttons are missing or explained for each role as in `31`.
- Component tests in `82` pass.

### Phase 6: users, centers, settings, admin

**Read:** `20` sections 5 to 8, 16, 17; `40`, `41`, `51`, `61`; `02` 6.8 and 6.9.

- Users, Centers, Account, Settings with key renewal, Support.
- Admin panel: onboarding, adding centers, quotes, letters, salary.

**Check:**
- A user with records can't be deleted; one without can.
- A new factory's admin can sign in with the shown password; the center keys work on the device route; keys are shown once.
- A taken username, email and center name each give their own message, and nothing is half saved.
- Settings and Account keep their size while loading.
- A quote and each letter match the source's PDF.

### Phase 7: email

**Read:** `23`, `03` 8.2 and 8.3. **Needs:** D9; phase 4.

**Check:**
- Each message type arrives with the same subject, HTML and text as in `23`, photos included.
- A failed send doesn't change the API answer.
- A factory without an address gets none.
- No duplicates after a retried device post.

### Phase 8: factory API

**Read:** `22`. **Needs:** D7, D17; phase 4.

**Check:**
- The same request to both systems gives the same JSON, apart from decided differences (times, photo addresses).
- Weights are kilograms, not hundredths.
- Errors, `code` values and headers match `22` section by section.
- One factory's key never returns another's records.

### Phase 9: data move and launch

**Read:** `02` section 10; `80` section 7. **Needs:** D1, D3, D5, D16; everything above.

1. CI: lint, format, `void prepare`, types, tests.
2. Set secrets. Change every seeded password. Check that no `.dev` route is deployed.
3. Rehearse the data move on a copy; run the checks in `02` section 10.
4. Point one center's device at the new address for a day.
5. Freeze writes, move the final data, switch the domain, watch.
6. Tell users they must sign in again (and, if chosen, their new passwords).
7. Keep the old system readable for a while. Then stop the keep-warm job, Supabase and Upstash.

**Check:** totals per factory agree; devices report 200 or 201; a slip, an email and a v1 call work in production.

**Going back:** until step 5, just stop. After it, new records exist only in D1; going back means moving them, so write that script before the switch or accept a short period without return.

## 4. Which document for what

| Document | Phases |
|---|---|
| `01`, `80` | 0, 9 |
| `02` | 1, 4, 6, 9 |
| `03` | 2, 3, 7 |
| `10`, `11` | 1, 4 |
| `20`, `21` | 2, 4, 6 |
| `22` | 8 |
| `23` | 7 |
| `30`, `31`, `32`, `33` | 2 |
| `40`, `41` | 3 (login), 6 |
| `50`, `51`, `52` | 3, 5, 6 |
| `60`, `61`, `62`, `63` | 5, 6 |
| `70`, `71` | 3, 5 |
| `81` | 1 |
| `82` | every phase |

## 5. Main risks

| Risk | Sign | What to do |
|---|---|---|
| Batches aren't atomic on hosted D1 | T1 | Test in phase 0; Durable Object as fallback |
| Reading, deciding in code, then writing | Two weighments for an entry under load | Keep every decision in the batch; the UNIQUE columns are the last guard |
| Joined reads in `db.batch` return wrong values | In center shows the out center's name | Alias every joined column (`02` section 1); test with two different centers |
| Session redirect catches static files | Blank login page | `isPage` in `03` 3.1; phase 3 check |
| Weight unit mixed up | Numbers 100 times too big | One serializer and one parser; test the API, v1, emails, slips, search and dashboard |
| `updated_at` set by accident | Everything looks "edited"; operators can't correct plates | Test that a new, a paired and a split entry aren't edited |
| Better Auth's open endpoints | A user renames themselves without a password | Phase 2 check |
| Emails or v1 clients lose photos | Broken pictures | D7 before phase 4 |
| Two UI kits mixed | Uneven control heights | Replace the kit in one step in phase 3 |
| `migration` keeps changing | Documents go stale | Freeze it, or list the commits after the snapshot and update the documents |

## Quirks and suspected bugs

1. Notes elsewhere may mention a `#f0f8ff` background. It was tried on `migration` and undone; the palette in `50-design-tokens-and-app-shell.md` is the current one.
2. The branch's working copy has many untracked skill folders and build output (`.next/`, `next-env.d.ts`). Don't commit them with the port.
3. The deploy workflow would deploy on a push without running any check. Add the checks before turning it on.

## Source files

| Path | What it does |
|---|---|
| `01-void-target-and-current-state.md` | Gaps behind the phase contents |
| `02-postgres-to-d1.md`, `03-next-to-void.md` | Designs the phases build |
| `10` to `82` in this folder | The specification for each phase |
| void: `.github/workflows/void-deploy.yml` | Deploy trigger (D16) |
| `node_modules/void/docs/guide/deployment.md`, `integrations/cloudflare.md`, `guide/email/sending.md`, `guide/testing.md` | Hosting, email and test limits used in the decisions |
