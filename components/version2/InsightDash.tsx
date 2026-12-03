'use client';

import { useT } from '@/components/I18nProvider';
import { SectionHead } from '@/components/landing/Features';
import { DashPreviewB } from '@/components/landing/dashb/DashPreviewB';
import { approveInsight, ignoreInsight, resetInsight, useInsightStatus } from './pilotStore';

function Spark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.8l1.9 5.4 5.4 1.9-5.4 1.9L12 17.4l-1.9-5.4-5.4-1.9 5.4-1.9ZM19 15l.9 2.4 2.4.9-2.4.9L19 21.6l-.9-2.4-2.4-.9 2.4-.9Z" />
    </svg>
  );
}

/** The insight card laid over the real dashboard demo. Approving it hands a "Sent" row to the Biome Pilot feed. */
function InsightCard() {
  const { t } = useT();
  const status = useInsightStatus();
  const busy = status === 'approved';
  return (
    <aside className="v2-insight" data-status={status} aria-label={t('v2.insight.label')}>
      <div className="v2-insight-top">
        <span className="v2-insight-tag"><Spark />{t('v2.insight.tag')}</span>
        <span className="v2-demo">{t('v2.insight.demo')}</span>
      </div>
      {status === 'idle' && (
        <>
          <p className="v2-insight-text"><b>{t('v2.insight.text')}</b> {t('v2.insight.q')}</p>
          <p className="v2-insight-why">{t('v2.insight.why')}</p>
          <div className="v2-insight-btns">
            <button type="button" className="btn" onClick={approveInsight}>{t('v2.insight.approve')}</button>
            <button type="button" className="btn btn-secondary" onClick={ignoreInsight}>{t('v2.insight.dismiss')}</button>
          </div>
        </>
      )}
      {(status === 'approved' || status === 'sent') && (
        <div className="v2-insight-done" role="status">
          <p className="v2-insight-text">
            <span className={`v2-tick${busy ? ' busy' : ''}`} aria-hidden="true">
              {busy ? <i /> : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
            </span>
            <b>{busy ? t('v2.insight.sending') : t('v2.insight.sent')}</b>
          </p>
          {!busy && <a className="v2-insight-link" href="#pilot">{t('v2.insight.see')} <span aria-hidden="true">↑</span></a>}
        </div>
      )}
      {status === 'ignored' && (
        <div className="v2-insight-done" role="status">
          <p className="v2-insight-why">{t('v2.insight.ignored')}</p>
          <button type="button" className="v2-insight-link as-btn" onClick={resetInsight}>{t('v2.insight.undo')}</button>
        </div>
      )}
    </aside>
  );
}

export function InsightDash() {
  const { t } = useT();
  return (
    <DashPreviewB
      head={<SectionHead eyebrow={t('v2.dash.eyebrow')} t1={t('v2.dash.title1')} t2={t('v2.dash.title2')} br sub={t('v2.dash.sub')} />}
      overlay={<InsightCard />}
    />
  );
}
