# Vercel, Accounts, Exams, and Mobile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the existing example-exam editor on Vercel, with teacher login, private saved exams, and usable phone layouts.

**Architecture:** Replace the Cloudflare runtime path with ordinary Next.js route handlers. Use Supabase cookie-backed Auth and a user-scoped Postgres client for saved exams. Keep guest example editing and PDF download in the browser.

**Tech Stack:** Next.js 16, React 19, TypeScript, `@supabase/supabase-js`, `@supabase/ssr`, Postgres RLS, existing `pdf-lib`, Node test runner, Playwright.

**Spec:** `docs/superpowers/specs/2026-09-30-vercel-reference-library-design.md`

## Global Constraints

- Guest: example exam, editing, and PDF export; login: saved exams and later uploads.
- Existing Sites URL remains available until the Vercel URL is verified. Browser-cookie exams are not silently migrated.
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` reach the browser; OpenRouter and service secrets stay server-side.
- All saved-exam queries use the caller's Supabase session and RLS, never a browser-provided owner ID.
- Verify the 360px, 390px, and 430px flows on iPhone Safari and Android Chrome.

## Review Focus

- Expired email-link callback: show a retry path, never a signed-in UI; cover in Task 2.
- Guest presses Save: explain login and preserve the edited exam in memory; cover in Task 3.
- Two accounts request the same exam ID: account B cannot read, overwrite, or delete A's row; cover in Task 3.
- Refresh after sign-in: session and exam list survive; cover in Task 3.
- A long option or narrow modal at 360px: no clipped control or horizontal page overflow; cover in Task 4.

---

### Task 1: Native Next.js runtime

**Files:** Modify `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, and the three `app/api/*/route.ts` files; create `lib/http.ts`, `tests/runtime.test.ts`. Leave the Sites-only files in Git until the new build passes.

**Interfaces:** `npm run dev`, `npm run build`, and `npm run start` execute `next dev`, `next build`, and `next start`. Runtime configuration reads `process.env`, not `cloudflare:workers`.

- [ ] Write `tests/runtime.test.ts` to assert the three package scripts and verify `app/api/session/route.ts` has no Cloudflare import in its dependency graph.
- [ ] Run `npm test`; expect the runtime test to fail against the Vinext scripts.
- [ ] Change scripts, install Supabase packages, and introduce `lib/http.ts` with `ApiError`, `jsonResponse`, `failure`, `checkOrigin`, and `readBody` signatures matching existing callers. Make `/api/session` return `{aiReady:false,signedIn:false}` without an anonymous owner cookie. Temporarily return an explicit 503 from `/api/exams` and `/api/generate` until Tasks 3 and the generation plan replace their D1 paths; example editing/PDF remains usable.
- [ ] Run `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build`; all pass without Cloudflare bindings.
- [ ] Commit the native runtime and test.

### Task 2: Email-link authentication and RLS

**Files:** Create `lib/supabase/browser.ts`, `lib/supabase/server.ts`, `lib/auth.ts`, `app/auth/callback/route.ts`, `app/login/page.tsx`, `supabase/migrations/20261001_01_exams.sql`, `tests/auth.test.ts`; modify `app/api/session/route.ts`.

**Interfaces:** `getBrowserSupabase()` and `getServerSupabase()` return session-aware clients. `requireUser(): Promise<{client: SupabaseClient; userId: string}>` calls `auth.getUser()` and throws `ApiError(401)` when absent. `/api/session` returns `{aiReady,signedIn,email?}`.

- [ ] Test missing/expired auth, callback code failure, and successful session refresh with injected Supabase doubles; expect failures first.
- [ ] Implement cookie-backed clients and PKCE email-link callback; accept only same-origin relative `next` paths. Add the exams table (`id uuid`, `user_id uuid`, `data jsonb`, timestamps), authenticated-only grants, and separate select/insert/update/delete RLS policies using `auth.uid() = user_id`.
- [ ] Run `npm test`, `npm run lint`, and `npx tsc --noEmit`; all pass. With a test Supabase project, run the migration and verify account A/B isolation directly through authenticated clients.
- [ ] Commit authentication and schema.

### Task 3: Account-bound saved exams

**Files:** Create `lib/exam-store.ts`, `tests/exam-store.test.ts`; modify `app/api/exams/route.ts`, `app/page.tsx`, `tests/api.integration.ts`.

**Interfaces:** `listExams(client): Promise<Exam[]>`, `saveExam(client, exam): Promise<void>`, and `deleteExam(client,id): Promise<boolean>` use `public.exams`; route handlers call `requireUser()` and retain the existing exam validation and 30-exam limit. Guest edits remain in client memory through login navigation.

- [ ] Write failing store/route tests for save, reload after session refresh, 30-item limit, invalid exam, missing session, cross-account ID collision, and deletion isolation.
- [ ] Replace D1 queries and anonymous-cookie messaging; show Login on guest Save and keep the current exam while auth completes. Update the help text to explain account storage and direct teachers with old browser-only exams to `https://mogomogo-english.kkm02113.chatgpt.site/` for PDF download before switching links.
- [ ] Run `npm test`, the API integration test against local Next.js, and `npm run build`; all pass. Repeat A/B isolation with the test Supabase project.
- [ ] Commit saved exams.

### Task 4: Phone flow and deployment gate

**Files:** Modify `app/globals.css`, `app/page.tsx`, `package.json`, `package-lock.json`; create `tests/mobile.spec.ts`, `.env.example`, `docs/deployment-vercel.md`.

**Interfaces:** The current create → review → PDF route stays usable at 360/390/430px. `.env.example` names only public Supabase configuration and optional server-only `OPENROUTER_API_KEY`/`OPENROUTER_MODEL`; `docs/deployment-vercel.md` records project setup, callback URL, migration, smoke checks, and rollback URL.

- [ ] Write Playwright checks for 360/390/430px overflow, Save login prompt, touchable review controls, modal visibility, and student/teacher PDF download; confirm the narrow-screen checks fail where the current layout clips.
- [ ] Install `@playwright/test`; adjust the existing mobile rules and account entry point. Keep the print document legible at phone width without shrinking its underlying A4 PDF.
- [ ] Run `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, and Playwright checks; inspect iPhone Safari and Android Chrome manually.
- [ ] Deploy to a new Vercel project after Supabase URL/key and callback configuration exist; verify example editing, login, account-specific save, and both PDFs on the deployed URL before changing the shared link.
- [ ] Commit the mobile and deployment changes.
