import type { Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createGenerationHandler } from '../../lib/generation/handler';
import { MockBackend } from '../../lib/generation/mock/backend';
import type { GenerationRequest } from '../../lib/contracts/generation';

export const wizardPassage =
  'A teacher compares original evidence before planning an activity with a small classroom team. '.repeat(
    6,
  );

export async function mockTeacher(page: Page, scenario?: 'partial-failure' | 'all-failure') {
  const received: (GenerationRequest & { schemaVersion: 2 })[] = [];
  const results: { count: number; partial: boolean; model: string }[] = [];
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: true, aiReady: false, email: 'teacher@example.test' } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.route('**/api/references', (route) => route.fulfill({ json: { documents: [] } }));
  const handler = createGenerationHandler({
    authenticate: async () => ({
      client: {} as SupabaseClient,
      userId: '11111111-1111-4111-8111-111111111111',
    }),
    getSettings: () => ({ dailyLimit: 30, keyPresent: false }),
    getContext: async () => [],
    reserveAttempt: async () => {},
    ...(scenario ? { backend: new MockBackend({ scenario }) } : {}),
  });
  await page.route('**/api/generate', async (route) => {
    const url = new URL(route.request().url());
    const input = route.request().postDataJSON();
    received.push(input);
    const response = await handler(
      new Request(url, {
        method: 'POST',
        headers: { origin: url.origin, 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
    const value = await response.json();
    if (value.exam)
      results.push({
        count: value.exam.questions.length,
        partial: value.partial,
        model: value.exam.generation.model,
      });
    await route.fulfill({ status: response.status, json: value });
  });
  return { received, results };
}
