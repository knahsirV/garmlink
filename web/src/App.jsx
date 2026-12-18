import { useRef, useSyncExternalStore } from 'react';
import { Icon } from './icons.jsx';
import { ChangeSheet } from './Change.jsx';
import { AnalysisSheet } from './Analysis.jsx';
import { EaseSheet } from './Ease.jsx';
import { CheckinSheet } from './Checkin.jsx';
import Now from './Now.jsx';
import Stats from './Stats.jsx';
import Week from './Week.jsx';
import { LevelPill } from './Game.jsx';
import { When } from './Header.jsx';
import { Desk, useWide } from './desk.js';
import { useIndicator } from './ui.jsx';
import { useTabSwipe } from './swipe.js';
import { getPlan, mondayOf, prefetch, set, show, snapshot, state, subscribe, today } from './store.js';

const VIEWS = { Now: [Now, 'now'], Week: [Week, 'week'], Stats: [Stats, 'stats'] };

export default function App() {
  useSyncExternalStore(subscribe, snapshot);
  const tab = VIEWS[state.tab] ? state.tab : 'Now', View = VIEWS[tab][0];
  const go = k => {
    if (k === 'Week') set({ week: mondayOf(today()), day: today() });
    show(k);
  };
  // Until the plan arrives only Now can draw: its loading and failure states.
  const Shown = getPlan() ? View : Now, wide = useWide();
  const tabs = useIndicator(wide + tab);
  // On the phone, swipe sideways between the tabs. The tab being swiped to is
  // drawn beside the page, read the way a tap on it would read it.
  const head = useRef(null);
  const swipe = useTabSwipe({ tab, order: Object.keys(VIEWS), go, nav: tabs, head, enabled: !wide && !!getPlan(),
    onPeek: k => { if (k === 'Week') set({ week: mondayOf(today()), day: today() }); prefetch(k); } });
  const Peek = swipe.peek && VIEWS[swipe.peek.tab][0];
  const sheets = <><ChangeSheet /><AnalysisSheet /><EaseSheet /><CheckinSheet /></>;
  if (wide) {
    // The laptop: one bar on top, Now and Week side by side, Stats across the width.
    const plan = tab === 'Stats' ? 'Stats' : 'Plan';
    const DESK_TABS = [['Plan', 'Now & Week', 'now'], ['Stats', 'Stats', 'stats']];
    return (
      <Desk.Provider value={true}>
        <div className="app desk">
          <div className="wrap">
            <header className="bar">
              <span className="brand">Training today</span>
              <nav className="tabs" role="tablist" aria-label="Views" ref={tabs}>
                <span className="ind" aria-hidden="true" />
                {DESK_TABS.map(([k, name, icon]) => (
                  <button key={k} type="button" role="tab" aria-selected={k === plan} aria-controls="panel" onClick={() => go(k === 'Plan' ? 'Now' : k)}><Icon name={icon} size={18} />{name}</button>
                ))}
              </nav>
              <div className="right"><When bare /><LevelPill /></div>
            </header>
            <main id="panel" role="tabpanel" aria-label={plan === 'Plan' ? 'Now and Week' : 'Stats'}>
              {plan === 'Plan' && getPlan()
                ? <div className="cols"><section className="col" aria-label="Now"><Now /></section><section className="col" aria-label="Week"><Week /></section></div>
                : <Shown />}
            </main>
          </div>
          {sheets}
        </div>
      </Desk.Provider>
    );
  }
  return (
    // The whole screen listens for a swipe, not just the page: while a page is
    // still sliding, a finger can land beside it, and that must catch it too.
    <div className="app" onPointerDown={swipe.onPointerDown}>
      <header className="shellhdr" ref={head}><When /></header>
      <main id="panel" role="tabpanel" aria-label={tab} className="pager" ref={swipe.main}><Shown /></main>
      {Peek && <div className="peek" ref={swipe.peekRef} aria-hidden="true" inert=""><Peek /></div>}
      <nav className="tabs" role="tablist" aria-label="Views" ref={tabs}>
        <span className="ind" aria-hidden="true" />
        {Object.entries(VIEWS).map(([k, [, icon]]) => (
          <button key={k} type="button" role="tab" aria-selected={k === tab} aria-controls="panel" onClick={() => go(k)}><Icon name={icon} size={18} />{k}</button>
        ))}
      </nav>
      {sheets}
    </div>
  );
}
