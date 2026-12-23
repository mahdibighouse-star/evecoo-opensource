import { describe, expect, it } from 'vitest';
import { googleAuthUrl, parseGoogleReturn } from '@/lib/google-login';

describe('google login redirect', () => {
  it('asks Google for an ID token back on /login/', () => {
    const q = new URL(googleAuthUrl('cid', 'https://x.test', 'n1')).searchParams;
    expect(q.get('redirect_uri')).toBe('https://x.test/login/');
    expect([q.get('response_type'), q.get('state'), q.get('nonce')]).toEqual(['id_token', 'n1', 'n1']);
  });

  it('accepts only an answer this tab asked for', () => {
    expect(parseGoogleReturn('#state=n1&id_token=a.b.c', 'n1')).toEqual({ credential: 'a.b.c', nonce: 'n1' });
    expect(parseGoogleReturn('#state=n2&id_token=a.b.c', 'n1')).toEqual({ failed: true });
    expect(parseGoogleReturn('#state=n1&id_token=a.b.c', null)).toEqual({ failed: true });
    expect(parseGoogleReturn('#error=access_denied&state=n1', 'n1')).toBeNull();
    expect(parseGoogleReturn('', 'n1')).toBeNull();
  });
});
