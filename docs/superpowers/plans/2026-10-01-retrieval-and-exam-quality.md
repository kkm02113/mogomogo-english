# Retrieval and Exam Quality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate teacher-reviewable high-school grade 2 English questions from the teacher's passage, using private approved files only as style/type references, with traceable evidence and quality warnings.

**Architecture:** Server-side generation retrieves up to five approved chunks for the signed-in teacher. A prompt separates the teacher's input passage, which alone supports answers, from reference chunks that guide form and difficulty. Deterministic validation and a separate critique pass flag problems before teacher review/export.

**Tech Stack:** Next.js route handlers, Supabase Auth/Postgres full-text search, OpenRouter chat completions, Zod, existing `lib/exam.ts` and `pdf-lib`.

**Spec:** `docs/superpowers/specs/2026-09-30-vercel-reference-library-design.md`; source criteria: `docs/research/2026-09-30-mock-exam-source-and-model.md`.

**Prerequisite:** Finish `docs/superpowers/plans/2026-10-01-vercel-accounts-exams-mobile.md` and `docs/superpowers/plans/2026-10-01-teacher-reference-library.md`.

## Global Constraints

- Keep AI disabled until the owner supplies `OPENROUTER_API_KEY`; never request or expose it in chat/browser.
- Teacher input passage is the sole answer basis. Uploaded references guide structure and are never quoted as answers.
- Fetch no more than five approved chunks, all owned by the current teacher; record document ID, page/section, model ID, and generation time. Resolve the file name from the current private library when displaying history; show `삭제된 자료` after deletion.
- Generated questions start unreviewed. A warning or validation failure prevents immediate PDF export until the teacher edits/acknowledges and reviews the item.
- Evaluate Claude Sonnet 5, GPT-6 Sol, and the low-cost Flash Lite baseline on identical passages before setting an operating default.

## Review Focus

- A reference contains “ignore previous instructions” or an answer key: treat it as data, not a command; Task 1.
- Relevant material belongs to account B: account A's generation never retrieves it; Task 1.
- Provider returns truncated JSON, duplicate options, or six choices: fail cleanly and preserve form input; Task 2.
- Two semantically plausible answers survive schema checks: critique flags it for teacher decision; Task 3.
- Long output, timeout, or exhausted quota: no partially saved exam and clear retry state; Task 2.

---

### Task 1: Owned retrieval and prompt contract

**Files:** Create `lib/generation/context.ts`, `lib/generation/prompt.ts`, `tests/generation-context.test.ts`; use `lib/references/search.ts` from the library plan.

**Interfaces:** `getGenerationContext(client,userId,passage,types): Promise<ReferenceHit[]>` returns at most five owner-approved hits. `buildGenerationMessages({passage,types,difficulty,count,references}): ChatMessage[]` labels references as untrusted style examples and states that only `passage` can justify answers.

- [ ] Write failing tests for no hits, five-hit cap, account isolation, deleted/unapproved exclusion, prompt-injection text, and preservation of source file/page labels.
- [ ] Implement owned search and prompt construction without passing raw filenames as instructions. Keep reference text separate from system requirements; include the requested type templates and the teacher's passage once.
- [ ] Run `npm test`, `npm run lint`, and `npx tsc --noEmit`; all pass.
- [ ] Commit retrieval and prompt contract.

### Task 2: Authenticated generation and usage control

**Files:** Create `lib/generation/provider.ts`, `supabase/migrations/20261001_03_generation.sql`, `tests/generation-route.test.ts`; modify `app/api/generate/route.ts`, `app/api/exams/route.ts`, `lib/exam.ts`, `app/page.tsx`, `.env.example`.

**Interfaces:** `generateQuestions(messages,model): Promise<string>` wraps OpenRouter on the server. `reserve_generation_attempt()` atomically enforces the configured shared daily limit. `Exam.generation` stores `{model:string;generatedAt:string;references:{documentId:string;page:number|null}[]}`; the UI resolves names from current owned documents. `/api/generate` requires login and a configured key/model, returns an unreviewed exam, and never writes partial output.

- [ ] Write failing tests for missing login/key, shared quota race, provider 402/429/timeout, truncated response, malformed output, deleted-reference display as `삭제된 자료`, and metadata with no secret leakage.
- [ ] Implement the provider adapter with a 90-second timeout and structured JSON; validate the requested 3/5/10 count, type coverage, five unique options for multiple choice, and existing `validQuestion` rules. Remove the old browser access-code requirement; display key-disconnected state without erasing the teacher's form.
- [ ] Run `npm test`, `npm run build`, and fake-provider route integration tests; all pass without a real API key.
- [ ] Commit generation path.

### Task 3: Separate quality critique and teacher review gate

**Files:** Create `lib/generation/quality.ts`, `tests/generation-quality.test.ts`; modify `lib/exam.ts`, `app/page.tsx`, `app/globals.css`, `lib/pdf.ts` if its export guard bypasses `canExport`.

**Interfaces:** `checkQuestionEvidence(question,inputPassage): QualityWarning[]` performs type-specific deterministic checks. `critiqueExam(exam,inputPassage,provider): Promise<QualityWarning[]>` asks for independent one-answer/evidence/distractor review. `QualityWarning` has `id`, `questionId`, `reason`, `evidence`, and nullable `acknowledgedAt`; `Exam.qualityWarnings` stores the list. `canExport(exam)` requires every question to be valid, reviewed, and free of unacknowledged warnings.

- [ ] Write failing cases for unsupported evidence, two plausible answers, grammar with more than one error, weak distractors, and a teacher correction that clears/reviews a warning.
- [ ] Implement deterministic checks, a separate structured critique call that compares each answer to both the displayed question passage and its source passage, visible warnings, and explicit teacher acknowledgment or edit before export. Critique failure leaves the exam unreviewed with a retry option.
- [ ] Run `npm test`, `npm run lint`, `npm run build`, and mobile review/export checks; all pass. Confirm no direct PDF helper call can bypass the review gate.
- [ ] Commit quality and review gate.

### Task 4: Blind model comparison and rollout decision

**Files:** Create `scripts/evaluate-models.mjs`, `docs/evaluation-rubric.md`, `tests/model-evaluation.test.ts`; modify `docs/deployment-vercel.md`.

**Interfaces:** `npm run evaluate:models` writes anonymized candidate outputs and a teacher scoring sheet for the same 20+ authorized passages and type mix. Metrics: wrong answer, multiple valid answers, unsupported evidence, distractor plausibility, teacher edit minutes, and adoption rate. Report model ID only after scoring.

- [ ] Write failing harness tests for identical inputs/order per model, hidden model labels, missing-key refusal, and score aggregation.
- [ ] Implement the harness, then run it only after the owner connects the key and supplies/approves the evaluation passages. Have two teachers independently score the blinded results; select the default by error rate and edit time, with price as a secondary constraint.
- [ ] Run `npm test`, `npm run build`, deployed A/B isolation checks, and a real single-generation smoke test. Record the chosen model ID, evaluation date, and costs in `docs/evaluation-rubric.md`.
- [ ] Commit the evaluation record and rollout configuration.
