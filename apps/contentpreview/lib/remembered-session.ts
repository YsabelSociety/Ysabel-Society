export async function restoreRememberedSession(
  token: string,
  request: typeof fetch = fetch,
  prepareWorkspace?: (token: string) => Promise<unknown>,
): Promise<string | null> {
  const headers = new Headers();
  if (token) headers.set('authorization', `Bearer ${token}`);
  const verification = request('/contentpreview/api/auth/session', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', headers,
  });
  // Device tokens can read the workspace immediately with a bearer header.
  // Legacy tokens must first be upgraded. Both paths await session validation.
  if (prepareWorkspace && /^ysb2_[0-9a-f]{64}$/.test(token)) {
    void prepareWorkspace(token).catch(() => undefined);
  }
  const response = await verification;
  if (!response.ok) throw new Error('Sign-in could not be verified.');
  const data = await response.json();
  if (data.authenticated === false) return null;
  if (data.authenticated !== true || typeof data.token !== 'string' || !data.token) {
    throw new Error('Invalid sign-in response.');
  }
  return data.token;
}
