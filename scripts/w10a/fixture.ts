import type { Page } from '@playwright/test';
import { createRenderHandler } from '../../lib/render/handler';
import { renderExamPdf } from '../../lib/render/server';
import { mockTeacher } from '../../tests/helpers/mock-generation';

export const pilotOrigin = 'http://localhost:3001';

export async function preparePilot(page: Page) {
  await page.context().route(/https?:\/\//, (route) => {
    const url = new URL(route.request().url());
    return url.origin === pilotOrigin &&
      !url.pathname.startsWith('/api/') &&
      route.request().method() === 'GET'
      ? route.continue()
      : route.abort();
  });
  const teacher = await mockTeacher(page);
  const render = createRenderHandler({ authenticate: async () => {}, render: renderExamPdf });
  await page.route(pilotOrigin + '/api/render', async (route) => {
    const request = route.request();
    const response = await render(
      new Request(request.url(), {
        method: 'POST',
        headers: request.headers(),
        body: request.postData() ?? '',
      }),
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  return teacher;
}
