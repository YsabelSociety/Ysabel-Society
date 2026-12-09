export default async function () {
  const response = await fetch('https://ysabel-society-media-preview.arberhalili1.chatgpt.site/api/ereza-review/cleanup', {
    method: 'POST',
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error('Expired Ereza review videos could not be removed.');
}

export const config = { schedule: '*/5 * * * *' };
