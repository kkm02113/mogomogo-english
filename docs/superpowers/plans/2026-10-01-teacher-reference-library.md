# Teacher Reference Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each signed-in teacher upload, inspect, approve, search, and delete private passage/exam reference files from a phone or desktop.

**Architecture:** A private Supabase Storage bucket holds original files. Postgres stores owned metadata and teacher-approved text chunks; only approved chunks are searchable. Uploads go directly to Storage with a signed token, and a Node route downloads and extracts text for explicit teacher review.

**Tech Stack:** Next.js route handlers, Supabase Auth/Storage/Postgres, `mammoth` (DOCX), `pdfjs-dist` (text-layer PDF), `fflate` plus `fast-xml-parser` (HWPX), PostgreSQL full-text search.

**Spec:** `docs/superpowers/specs/2026-09-30-vercel-reference-library-design.md`

**Prerequisite:** Finish `docs/superpowers/plans/2026-10-01-vercel-accounts-exams-mobile.md` Tasks 1–3.

## Global Constraints

- Accept PDF, DOCX, TXT, and HWPX only; 20 MB per file and 30 files per account.
- Reject image-only PDF and old HWP; no OCR in this release.
- A file is invisible to retrieval until the owner edits/approves extracted text; never share it with another account.
- Keep original files in a private bucket named `teacher-references`; paths are `<user-id>/<document-id>.<extension>`.
- Supabase signed upload tokens last two hours; treat the returned token as sensitive and bind it to one reserved path.
- No passage or exam file is sent to an AI provider before the owner initiates generation.

## Review Focus

- A renamed ZIP or PDF pretending to be another format: reject after byte/entry inspection; Task 2.
- A ZIP bomb or huge extracted text from a 20 MB HWPX: cap unpacked XML and stored text; Task 2.
- A two-column PDF with scrambled reading order: flag for review and never auto-approve; Task 2.
- Two simultaneous uploads at the 30-file quota: reserve one slot atomically; Task 1.
- An interrupted delete or upload: no orphaned searchable chunks, with retryable cleanup; Tasks 3–4.

---

### Task 1: Private schema, bucket, and atomic reservation

**Files:** Create `supabase/migrations/20261001_02_references.sql`, `lib/references/types.ts`, `lib/references/store.ts`, `tests/references-store.test.ts`.

**Interfaces:** `ReferenceDocument` has `id`, `userId`, `filename`, `mime`, `size`, `storagePath`, `grade`, `questionTypes`, `status` (`pending|extracted|approved|deleting|failed`), and timestamps. `reserveReferenceUpload(client,{filename,mime,size})` calls `reserve_reference_upload` and returns `{id,storagePath}`. SQL creates `reference_documents`, `reference_chunks` (`document_id`, `user_id`, `ordinal`, `page_number`, `text`, generated English `tsvector`), RLS/grants, private-bucket path policies, and owner-checked `approve_reference_document`, `mark_reference_deleting`, and `search_reference_chunks` functions. Approval sets grade 2 and the teacher-selected question-type tags.

- [ ] Write failing store tests for unauthenticated reservation, 20 MB/30-file limits, concurrent final-slot attempts, and cross-account metadata/chunk access.
- [ ] Implement `reserve_reference_upload` as an authenticated SQL function that locks per `auth.uid()`, counts current rows, inserts one pending row, and returns a generated ID/path. Limit bucket size/type, enable RLS on both tables, and grant only account-owned operations. Use the caller's JWT client; no service-role client in request paths.
- [ ] Run `npm test`, SQL migration checks, and an A/B account test against a test Supabase project; expect one reservation at the final slot and no cross-account reads.
- [ ] Commit schema and store.

### Task 2: Bounded extraction with page/paragraph evidence

**Files:** Modify `package.json`, `package-lock.json`; create `lib/references/format.ts`, `lib/references/extract.ts`, `tests/references-extract.test.ts`, `tests/fixtures/` with a two-column PDF, scanned PDF, DOCX, TXT, HWPX, and malformed ZIP.

**Interfaces:** `detectReferenceFormat(bytes: Uint8Array, filename: string): 'pdf'|'docx'|'txt'|'hwpx'` checks magic bytes and required ZIP members (`word/document.xml` for DOCX; `mimetype`, `Contents/content.hpf`, and section XML for HWPX). `extractReference(bytes,format): Promise<{paragraphs:{ordinal:number;page:number|null;text:string}[];warnings:string[]}>` preserves source order and returns no more than 200,000 characters. All parsers enforce a 60 MB total decompressed-data ceiling.

- [ ] Write failing fixture tests for the four formats, mismatched extension, empty/scanned PDF, malformed HWPX, ZIP expansion cap, 200,000-character cap, and two-column warning.
- [ ] Install `mammoth`, `pdfjs-dist`, `fflate`, and `fast-xml-parser`; implement format detection and extraction. Use PDF text-layer page items with a reading-order check; parse HWPX section XML paragraphs in document order. Return warnings when ordering is uncertain and refuse extraction with no meaningful text.
- [ ] Run `npm test`, `npm run lint`, and `npx tsc --noEmit`; inspect extracted preview text against every fixture by eye.
- [ ] Commit extraction.

### Task 3: Upload, extract, and explicit approval

**Files:** Create `app/api/references/upload-url/route.ts`, `app/api/references/[id]/extract/route.ts`, `app/api/references/[id]/approve/route.ts`, `components/reference-library.tsx`, `tests/references-routes.test.ts`; modify `app/page.tsx`, `app/globals.css`.

**Interfaces:** `POST /api/references/upload-url` returns `{id,path,token}`; browser uses `uploadToSignedUrl`. `POST /api/references/[id]/extract` downloads the owner file, verifies actual size/format, and returns paragraphs/warnings. `POST /api/references/[id]/approve` accepts edited paragraphs plus grade/type tags, rejects empty/overlong content, replaces chunks, and sets `approved` only after a successful write.

- [ ] Write failing route/UI tests for login requirement, file type/size, token failure with retryable pending-row cleanup, extraction failure, rights/AI-transfer acknowledgment, removal of personal data or answer keys in preview, and approval only after teacher action.
- [ ] Implement upload progress/failure/retry, text preview/edit/drop controls, permission acknowledgment, and clear `pending`, `failed`, `extracted`, `approved` states. Keep the signed token and private path out of saved exam data and logs.
- [ ] Run `npm test`, `npm run build`, and mobile browser checks at 360/390/430px; confirm the edited text, not raw extraction, becomes searchable.
- [ ] Commit upload and approval.

### Task 4: Owned search, deletion, and production smoke

**Files:** Create `lib/references/search.ts`, `app/api/references/route.ts`, `tests/references-search.test.ts`; modify `components/reference-library.tsx`, `docs/deployment-vercel.md`.

**Interfaces:** `searchReferenceChunks(client,query:string,types:string[],limit=5): Promise<{documentId:string;filename:string;page:number|null;text:string}[]>` calls the SQL search function and returns only approved owned chunks, ordered by Postgres text rank and tags. `DELETE /api/references?id=<uuid>` marks `deleting`, removes chunks and Storage object, then metadata; a failed Storage delete leaves a retryable `deleting` row, never searchable text.

- [ ] Write failing tests for approved-only search, account A/B isolation, no-match result, filename/page trace, deletion, and retry after Storage failure.
- [ ] Implement ranked search, list/delete endpoints, and file removal UI. Verify mobile upload → preview → approval → search/list → deletion without horizontal overflow.
- [ ] Run `npm test`, `npm run lint`, `npm run build`, and live A/B checks on Vercel/Supabase; confirm bucket is private and deleted chunks never reappear.
- [ ] Commit search and deletion.
