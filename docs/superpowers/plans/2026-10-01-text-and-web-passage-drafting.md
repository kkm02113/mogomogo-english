# Text references and web guided passage drafting

## Goal

Let a teacher paste text as either the current passage or a private reference. Add an authenticated flow that searches official EBSi high 2 English exam material, shows the sources, and drafts a new English passage for the existing question generator.

## Design

1. Keep the current file and photo upload flow. Make the passage editor visible when empty so pasted text can be used immediately. In the teacher library, wrap pasted text as UTF-8 TXT and use the existing upload, extraction, review, approval, and RLS protected retrieval path.
2. Add `/api/passages/draft`. After authentication and quota reservation, ask OpenRouter's web search server tool for official EBSi high 2 exam examples. Restrict results to `ebsi.co.kr`, cap searches and snippets, and accept only validated citation URLs returned as annotations. Then draft a new 180–220 word passage with the configured model, the teacher's optional seed text, and up to five approved private reference excerpts.
3. Treat web snippets and teacher files as untrusted source data. Use them for topic, structure, and difficulty; do not quote or reproduce exam passages. Reject a draft with long exact overlap against the web excerpts. Display the cited links and generated passage for teacher review before using the existing question generation flow.
4. Do not call this model training. References are retrieved as temporary prompt context; model weights are unchanged. Do not store the web excerpts.

## Verification

- Tests for citation filtering, search limits, draft validation, authentication/quota, and text TXT conversion.
- Full test, typecheck, lint, build, and a narrow mobile UI check.
- Live OpenRouter search can be checked only where the configured server key is available.
