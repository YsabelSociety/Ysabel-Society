export async function restoreRememberedSession(
  token: string,
  request: typeof fetch = fetch,
): Promise<string | null> {
  const headers = new Headers();
  if (token) headers.set('authorization', `Bearer ${token}`);
  const response = await request('/contentpreview/api/auth/session', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', headers,
  });
  if (!response.ok) throw new Error('Sign-in could not be verified.');
  const data = await response.json();
  if (data.authenticated === false) return null;
  if (data.authenticated !== true || typeof data.token !== 'string' || !data.token) {
    throw new Error('Invalid sign-in response.');
  }
  return data.token;
}
