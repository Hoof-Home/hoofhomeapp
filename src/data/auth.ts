/**
 * Passwords for this demo. Everything is kept on the device, so this only stops casual mix-ups, not a determined
 * person. With a real backend (see the README's next steps) sign-in, passwords and reset emails move to the server.
 */

/** The password for the sample accounts, and for anyone added by hand who hasn't chosen one yet. */
export const DEMO_PASSWORD = 'hoofandhome';

/** At least 8 characters. Returns a problem, or undefined if it's fine. */
export function passwordProblem(pw: string): string | undefined {
  if (pw.length < 8) return 'Use at least 8 characters.';
  return undefined;
}

/** Scrambles a password with the account id, so the plain password isn't kept. */
export function hashPassword(accountId: string, pw: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x12345678;
  const s = `${accountId}:${pw}`;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + round), 0x5bd1e995) >>> 0;
    }
  }
  return `h1:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Whether a password is right for an account (one without a password yet takes the demo password). */
export function passwordMatches(account: { id: string; password?: string }, pw: string): boolean {
  return account.password ? account.password === hashPassword(account.id, pw) : pw === DEMO_PASSWORD;
}
