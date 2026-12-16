import { useEffect, useMemo, useRef } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { buildApp } from '../plan-lib/render/app.js';
import { getPlan, set, state, today, withoutSnapshot } from './store.js';

const DOCS = { Plan: 'plan', Reference: 'reference', Changes: 'log' };

export default function Plan() {
  const plan = getPlan(), date = today(), host = useRef(null);
  // The plan app's renderer draws all three documents; this shows one of them.
  const docs = useMemo(() => {
    const y = window.scrollY, box = document.createElement('div');
    buildApp(plan.parts.map(p => ({ label: p.label, tokens: withoutSnapshot(p.tokens) })), box);
    window.scrollTo(0, y);
    return Object.fromEntries(Object.entries(DOCS).map(([k, id]) => {
      const p = box.querySelector('#panel-' + id);
      if (p) { p.removeAttribute('role'); p.classList.add('is-active'); p.querySelector('.panel-title')?.remove(); }
      return [k, p];
    }).filter(([, p]) => p));
  }, [plan, date]);
  useEffect(() => { host.current.replaceChildren(docs[state.doc] || ''); });
  return (
    <div>
      <ToggleGroup type="single" value={state.doc} aria-label="Document" className="seg is-doc" onValueChange={v => v && set({ doc: v })}>
        {Object.keys(docs).map(k => <ToggleGroupItem key={k} value={k} className="seg-item">{k}</ToggleGroupItem>)}
      </ToggleGroup>
      <div ref={host} className="doc" />
    </div>
  );
}
