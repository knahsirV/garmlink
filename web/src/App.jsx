import { useSyncExternalStore } from 'react';
import { Icon } from './icons.jsx';
import { ChangeSheet } from './Change.jsx';
import { AnalysisSheet } from './Analysis.jsx';
import { EaseSheet } from './Ease.jsx';
import { CheckinSheet } from './Checkin.jsx';
import Now from './Now.jsx';
import Stats from './Stats.jsx';
import Week from './Week.jsx';
import { getPlan, mondayOf, set, show, snapshot, state, subscribe, today } from './store.js';

const VIEWS = { Now: [Now, 'now'], Week: [Week, 'week'], Stats: [Stats, 'stats'] };

export default function App() {
  useSyncExternalStore(subscribe, snapshot);
  const tab = VIEWS[state.tab] ? state.tab : 'Now', View = VIEWS[tab][0];
  const go = k => {
    if (k === 'Week') set({ week: mondayOf(today()), day: today() });
    show(k);
  };
  // Until the plan arrives only Now can draw: its loading and failure states.
  const Shown = getPlan() ? View : Now;
  return (
    <div className="app">
      <main id="panel" role="tabpanel" aria-label={tab}><Shown /></main>
      <nav className="tabs" role="tablist" aria-label="Views">
        {Object.entries(VIEWS).map(([k, [, icon]]) => (
          <button key={k} type="button" role="tab" aria-selected={k === tab} aria-controls="panel" onClick={() => go(k)}><Icon name={icon} size={18} />{k}</button>
        ))}
      </nav>
      <ChangeSheet />
      <AnalysisSheet />
      <EaseSheet />
      <CheckinSheet />
    </div>
  );
}
