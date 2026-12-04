export type Strength = { score: 0 | 1 | 2 | 3 | 4; level: 'empty' | 'weak' | 'fair' | 'good' | 'strong' };

const COMMON = ['password', 'motdepasse', '12345678', 'azerty', 'qwerty', 'azertyui', 'letmein', 'welcome', 'biome'];

/** Rough, dependency-free estimate (length, character variety, obvious patterns). A hint only: the server enforces the real rule. */
export function passwordStrength(pw: string): Strength {
  if (!pw) return { score: 0, level: 'empty' };
  let pts = 0;
  if (pw.length >= 8) pts++;
  if (pw.length >= 12) pts++;
  if (pw.length >= 16) pts++;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classes >= 3) pts++;
  if (classes === 4 && pw.length >= 10) pts++;
  const lower = pw.toLowerCase();
  if (COMMON.some((c) => lower.includes(c)) || /^(.)\1+$/.test(pw) || new Set(pw).size <= 3) pts = Math.min(pts, 1);
  if (pw.length < 8) pts = 0;
  const score = Math.max(1, Math.min(4, pts)) as 1 | 2 | 3 | 4;
  return { score, level: (['weak', 'fair', 'good', 'strong'] as const)[score - 1] };
}
