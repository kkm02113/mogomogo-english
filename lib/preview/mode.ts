export function mockPreviewEnabled() {
  return process.env.VERCEL_ENV === 'preview' && process.env.MOGOMOGO_MOCK_PREVIEW === '1';
}
