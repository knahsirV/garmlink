import { useSyncExternalStore } from 'react';
import { CalendarDays, ChartNoAxesColumn, CircleDot, TrendingUp } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Plan from './Plan.jsx';
import Progress from './Progress.jsx';
import Today from './Today.jsx';
import Week from './Week.jsx';
import { plainText } from '../plan-lib/markdown.js';
import { day, gap, getPlan, load, mondayOf, set, show, snapshot, state, subscribe, today, updatedAt } from './store.js';

const VIEWS = { Today: [Today, CircleDot], Week: [Week, ChartNoAxesColumn], Progress: [Progress, TrendingUp], Plan: [Plan, CalendarDays] };

function Header({ plan }) {
  const h1 = plan.tokens.find(t => t.type === 'heading' && t.depth === 1), left = plan.race ? gap(today(), plan.race.date) : -1;
  const race = left >= 0 && (plan.race.row.cells[plan.headers.indexOf('note')] || '').replace(/^race:?\s*/i, '');
  const at = updatedAt(), d = at && new Date(at), same = d && d.toDateString() === day(today()).toDateString();
  return (
    <header className="app-header">
      <h1>{h1 ? plainText(h1.tokens) : 'Training plan'}</h1>
      <div id="live"><span role="status">{state.busy ? 'Updating…' : at ? 'Updated ' + d.toLocaleString('en-US', { ...(same ? {} : { month: 'short', day: 'numeric' }), hour: 'numeric', minute: '2-digit' }) : ''}</span><button type="button" onClick={load}>Refresh</button></div>
      {left >= 0 && <div className="app-sub">{left === 0 ? 'Race day: ' + race : `${left} ${left === 1 ? 'day' : 'days'} to ${race || 'the race'}`}</div>}
    </header>
  );
}

export default function App() {
  useSyncExternalStore(subscribe, snapshot);
  const plan = getPlan(), tab = VIEWS[state.tab] ? state.tab : 'Today', View = VIEWS[tab][0];
  const go = k => {
    if (k === 'Today') set({ day: today() });
    if (k === 'Week') set({ week: mondayOf(today()) });
    show(k);
  };
  const alert = state.msg && <div id="msg" className="callout" role="alert"><span>{state.msg}</span><button type="button" onClick={load}>Try again</button></div>;
  if (!plan) return <main>{alert || <div id="loading">Loading plan…<small>The first load can take up to a minute while Garmlink starts.</small></div>}</main>;
  return (
    <Tabs value={tab} activationMode="manual">
      <TabsList className="tabbar">
        {Object.entries(VIEWS).map(([k, [, Icon]]) => <TabsTrigger key={k} value={k} className="tab" aria-controls="panel-root" onClick={() => go(k)}><Icon aria-hidden="true" /><span className="tab-label">{k}</span></TabsTrigger>)}
      </TabsList>
      <main>{alert}<Header plan={plan} /><section id="panel-root" role="tabpanel" aria-label={tab}><View /></section></main>
    </Tabs>
  );
}
