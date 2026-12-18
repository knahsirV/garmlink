// The "This run" sheet: Planned, Did and Felt from Garmlink, then Claude's read.
import { Icon } from './icons.jsx';
import { Bullets, Link, Note, Pill, Sheet, useLinger } from './ui.jsx';
import { ask, closeAnalysis, did, felt, openAnalysis, respond, runLabel } from './analysis.js';
import { state } from './store.js';

// The link on a finished run. Shown only when the page can reach Claude.
export function AnalyzeLink({ run, planned, planned_mi, date }) {
  if (!state.canAsk || !run || run.sport !== 'running' || !run.activity_id) return null;
  return <Link icon="inspect" onClick={() => openAnalysis({ run, planned, planned_mi, date })}>Analyze this run</Link>;
}

export function AnalysisSheet() {
  const [a, open, gone] = useLinger(state.analysis);
  if (!a) return null;
  const r = a.result, rows = [['Planned', a.planned ? a.planned + (a.planned_mi && !/\dmi|\d mi/.test(a.planned) ? ' · ' + a.planned_mi + ' mi' : '') : 'Not in the plan'], ['Did', did(a.run)], ['Felt', felt(a.run) || (a.step === 'reading' ? '…' : 'No answer on the watch')]];
  if (r && r.against) rows.push(['Against', r.against]);
  return (
    <Sheet label="This run" open={open} onGone={gone} onClose={closeAnalysis}>
      <div className="topbar">
        <span className="sh-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="inspect" size={20} />This run</span>
        <button type="button" className="close" aria-label="Close" onClick={closeAnalysis}><Icon name="x" size={16} /></button>
      </div>
      <span className="ctx"><Icon name="run" size={14} />{runLabel(a.run, a.date)} · from Garmin</span>
      <div className="swap">{rows.map(([k, v]) => <div key={k} className="r"><span className="k">{k}</span><span className="v">{v}</span></div>)}</div>
      {(a.step === 'reading' || a.step === 'asking') && (
        <div role="status">
          <div className="ld" aria-hidden="true" style={{ marginTop: 0, height: 32 }}><i /><i /><i /></div>
          <div className="foot" style={{ textAlign: 'left' }}>{a.step === 'reading' ? 'Reading the run and the ones before it from Garmin' : 'Claude is looking at this run'}</div>
        </div>
      )}
      {a.step === 'failed' && (
        <>
          <Note icon="warn" err>{a.error}</Note>
          {state.canAsk && a.data && <Pill ghost icon="retry" onClick={ask}>Try again</Pill>}
          <Link onClick={closeAnalysis}>Close</Link>
        </>
      )}
      {a.step === 'shown' && r && (
        <>
          <Bullets items={r.findings} />
          <div className="answer" style={{ fontSize: 14, color: 'var(--ink2)' }}>{r.interpretation}</div>
          {r.suggestion && !a.responded && a.saveError && <div className="heads"><span className="label">Suggestion</span>{r.suggestion}</div>}
          {r.suggestion && !a.responded && !a.saveError && (
            <>
              <Pill disabled={!a.id} onClick={() => respond('accepted')}>{r.suggestion}</Pill>
              <Link disabled={!a.id} onClick={() => respond('dismissed')}>Not this time</Link>
            </>
          )}
          {a.responded === 'accepted' && <Note icon="check">Noted. Make the change with Move or skip, or ask Claude in chat.</Note>}
          {a.responded === 'dismissed' && <Note icon="check">Noted. The next analysis will know you passed on this.</Note>}
          {a.saveError && <p className="foot" style={{ textAlign: 'left' }}>{a.saveError}</p>}
          {(!r.suggestion || a.responded || a.saveError) && <Link onClick={closeAnalysis}>Close</Link>}
        </>
      )}
    </Sheet>
  );
}
