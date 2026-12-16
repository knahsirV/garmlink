import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Adjust } from './parts.jsx';
import { add, apply, canMove, day, fmt, mondayOf, preview, setChange, short, today } from './store.js';

export default function Change({ c }) {
  const working = c.step === 'reading' || c.step === 'writing', moving = c.action === 'move', monday = mondayOf(c.date);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => add(monday, i)).filter(d => d >= today() && d !== c.date);
  const error = c.error && <div role="alert"><Adjust>{c.error}</Adjust></div>;

  if (c.step === 'ask' || c.step === 'reading') return (
    <div className="change">
      {canMove(c.date) && (
        <ToggleGroup type="single" value={c.action} disabled={working} aria-label="What to do with this session" className="seg" onValueChange={v => v && setChange({ action: v, to: null, error: null })}>
          <ToggleGroupItem value="move" className="seg-item">Move</ToggleGroupItem>
          <ToggleGroupItem value="skip" className="seg-item">Skip</ToggleGroupItem>
        </ToggleGroup>
      )}
      {error}
      {moving && days.length > 0 && (
        <ToggleGroup type="single" value={c.to || ''} disabled={working} aria-label="Day to move to" className="pick" onValueChange={v => v && setChange({ to: v, error: null })}>
          {days.map(d => <ToggleGroupItem key={d} value={d} className="pick-day">{fmt(d, { weekday: 'short' })} {day(d).getDate()}</ToggleGroupItem>)}
        </ToggleGroup>
      )}
      {moving && <Label className="field-label">Or another date<Input id="change-to" type="date" className="field" min={today()} value={c.to || ''} disabled={working} onChange={e => setChange({ to: e.target.value, error: null })} /></Label>}
      <Label className="field-label">Reason (optional, saved in the public log)<Input id="change-why" className="field" maxLength={200} value={c.reason} disabled={working} onChange={e => setChange({ reason: e.target.value })} /></Label>
      <div className="change-row"><Button className="act is-main" disabled={working || (moving && !c.to)} onClick={preview}>{working ? 'Checking…' : 'See what changes'}</Button></div>
    </div>
  );

  const v = c.view, rows = [...v.plan.map(d => [fmt(d.date, { weekday: 'short' }) + ' ' + short(d.date), d.was + ' → ' + d.now]), ['Garmin', v.garmin], v.log && ['Log', v.log.change + '. Reason: ' + v.log.reason]].filter(Boolean);
  return (
    <div className="change">
      <div className="change-title">Check before saving</div>
      {error}
      {rows.map(([k, x]) => <div key={k} className="change-line"><strong>{k}</strong><span>{x}</span></div>)}
      {v.warnings.length > 0 && <div className="now-adjust"><span className="now-adjust-tag">Before you confirm</span>{v.warnings.map(w => <span key={w} className="now-adjust-text">{w}</span>)}</div>}
      <div className="change-row">
        <Button className="act is-main" disabled={working} onClick={apply}>{working ? 'Saving…' : moving ? 'Move it' : 'Skip it'}</Button>
        <Button variant="secondary" className="act" disabled={working} onClick={() => setChange({ step: 'ask', error: null })}>Back</Button>
      </div>
    </div>
  );
}
