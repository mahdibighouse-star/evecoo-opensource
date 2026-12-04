'use client';

import { useT } from '@/components/I18nProvider';
import { passwordStrength } from '@/lib/password';

const LABEL = {
  weak: 'password.strength.weak',
  fair: 'password.strength.fair',
  good: 'password.strength.good',
  strong: 'password.strength.strong',
} as const;
const COLOR = ['#C0392B', '#C0392B', '#B7791F', '#2F7D32', '#1B6E3C'];

/** Four-segment meter plus a text label (colour is never the only signal). Announced politely as the value changes. */
export default function PasswordStrength({ password, id }: { password: string; id?: string }) {
  const { t } = useT();
  const st = passwordStrength(password);
  const label = st.level === 'empty' ? '' : t(LABEL[st.level]);
  return (
    <div id={id} className="pw-meter">
      <div className="pw-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} style={{ background: i <= st.score ? COLOR[st.score] : undefined }} />
        ))}
      </div>
      <p className="muted pw-text" aria-live="polite">
        {label ? `${t('password.strength.label')} : ${label}` : t('auth.field.passwordHint')}
      </p>
    </div>
  );
}
