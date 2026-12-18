// Opens the built page with invented Garmlink answers, walks every tab and each
// way a move can end, and fails on an error, sideways scroll or a repeated write.
// Screenshots land in shots/. Needs Playwright with Chromium.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = path.join(root, 'shots');
fs.mkdirSync(shots, { recursive: true });
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample.json')));
const parts = ['plan', 'reference', 'log'].map(n => ({ path: `content/${n}.md`, markdown: fs.readFileSync(path.join(__dirname, 'sample-plan', n + '.md'), 'utf8') }));
sample.get_training_plan = { ...sample.get_training_plan, parts, markdown: parts.map(p => p.markdown).join('\n\n') };
const html = fs.readFileSync(path.join(root, 'dist/training-today.html'), 'utf8');
const tab = n => `[role=tab]:has-text("${n}")`;
const analyze = [tab('Week'), '.cal button:nth-of-type(2)', 'text="Analyze this run"'];
const ease = ['text="Put 5 mi easy on my watch"'], put = [...ease, 'text="Put it on my watch"'];
const morning = ['text="Any pain from Tuesday?"'], hurt = [...morning, '.sheet button:has-text("Yes")', '.sheet button:has-text("Knee")', '.sheet button:has-text("Left")', '.sheet .slider .track'];
const hotMove = { session: 'Hill repeats 5mi', date: '2026-12-18', action: 'move', reason: '', to: '2026-12-19' };
const look = ['button.link:has-text("Move or skip")', '.sheet button:has-text("Thu 17")', 'text="Show me the changes"'], move = [...look, 'text="Move it"'];
// name, width, colours, how Garmlink behaves, taps, text that must show
const CASES = [
  ['now', 390, 'light', 'ok', [], 'Romanian deadlift'], ['week', 390, 'light', 'ok', [tab('Week')], 'Still planned'],
  ['stats', 390, 'light', 'ok', [tab('Stats')], 'Road to the Ironman'],
  ['january', 390, 'light', 'ok', [tab('Week'), ...Array(3).fill('[aria-label="Next week"]'), '.cal button:nth-of-type(2)'], 'Run: Quality'],
  ['wide-now', 1200, 'light', 'ok', [], 'Move or skip Friday'], ['wide-stats', 1200, 'light', 'ok', [tab('Stats')], 'VO2max'],
  ['wide-move', 1200, 'light', 'ok', ['button.pill:has-text("Move or skip Friday")'], 'Why · optional'], ['narrow-laptop', 1000, 'light', 'ok', [], 'Tomorrow: Rest'],
  ['preview', 390, 'light', 'ok', look, 'Check before saving'], ['moved', 390, 'light', 'ok', move, 'moved from'],
  ['refused', 390, 'light', 'refuse', look, 'already has'], ['stale', 390, 'light', 'stale', move, 'nothing was saved'],
  ['partly', 390, 'light', 'part', move, 'Still on Garmin'], ['declined', 390, 'light', 'approval_required', move, 'needs your approval'],
  ['no-answer', 390, 'light', 'server_unavailable', move, 'may or may not'], ['signed-out', 390, 'light', 'needs_reauth', [], 'sign in again'],
  ['offline', 390, 'light', 'down', [], 'No data'],
  ['analysis', 390, 'light', 'ok', analyze, 'above the easy cap', 1], ['analysis-accept', 390, 'light', 'ok', [...analyze, 'text="Keep Friday\'s run to 3 mi and walk if HR passes 155"'], 'Noted', 2],
  ['analysis-closed', 390, 'light', 'ok', [...analyze, '.sheet button[aria-label="Close"]'], 'Still planned', 2],
  ['easy', 390, 'light', 'easy', [], 'Your watch still has Quality Run - 6mi'], ['ease-preview', 390, 'light', 'easy', ease, 'Quality Run - 6mi', 0],
  ['eased', 390, 'light', 'easy', put, 'is on your watch', 1], ['ease-refused', 390, 'light', 'easy_refuse', put, "Didn't reach your watch", 1],
  ['ease-lost', 390, 'light', 'easy_lost', put, 'may or may not be on your watch', 1],
  ['checkin', 390, 'light', 'ok', hurt, 'Changes how I run', 0], ['checkin-logged', 390, 'light', 'ok', [...hurt, '.sheet button.pill:has-text("Log it")'], "Today's call turns easy", 1],
  ['checkin-none', 390, 'light', 'ok', [...morning, '.sheet button:has-text("None")', '.sheet button.pill:has-text("Log it")'], 'Check-in logged', 1],
  ['checkin-refused', 390, 'light', 'checkin_refuse', [...morning, '.sheet button:has-text("None")', '.sheet button.pill:has-text("Log it")'], 'Nothing was saved', 1],
  ['done', 390, 'light', 'done', [], 'Log how it felt', 0],
  ['level', 390, 'light', 'ok', [tab('Stats')], 'Best 7.1 mi · Dec 5', 0], ['level-counting', 390, 'light', 'counting', [tab('Stats')], '6 of 20 weeks', 0], ['level-missing', 390, 'light', 'game_missing', [tab('Stats')], 'reconnect Garmlink', 0], ['estimate', 390, 'light', 'ok', [tab('Stats')], 'In 66 days', 0],
  ['update', 390, 'light', 'ok', [], 'clears Saturday if recovery holds', 0], ['update-next', 390, 'light', 'ok', ['button.update'], '4 weeks over 15 mi', 0],
  ['foul', 390, 'light', 'foul', [], 'bonus void', 0],
  // Swipe sideways twice: Now to Week to Stats.
  ['swipe', 390, 'light', 'ok', ['swipe-left', 'swipe-left'], 'Road to the Ironman', 0],
  ['analysis-no-claude', 390, 'light', 'claude_down', analyze, "Claude couldn't answer", 0], ['no-sample', 390, 'light', 'no_sample', [tab('Week'), '.cal button:nth-of-type(2)'], 'Run — Easy 3mi', 0],
  // Republished with a sheet open: claude.hot hands back what was showing, and a write cut off mid-flight is never sent again.
  ['hot-move', 390, 'light', 'ok', [], 'Hill repeats 5mi', 0, { change: { ...hotMove, step: 'ask' } }],
  ['hot-move-ready', 390, 'light', 'ok', [], 'Hill repeats 5mi', 0, { change: { ...hotMove, step: 'reading' } }, true],
  ['hot-writing', 390, 'light', 'ok', [], 'page reloaded while saving', 0, { change: { ...hotMove, step: 'writing' } }]
];

(async () => {
  const browser = await chromium.launch(); let bad = 0;
  for (const [name, width, colorScheme, mode, taps, expected, wantWrites, hot, viaReady] of CASES) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, colorScheme, timezoneId: 'America/New_York', hasTouch: taps.includes('swipe-left') });
    const page = await context.newPage(), wrong = [];
    page.on('pageerror', e => wrong.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-16T18:30:00Z'));
    // The page must not reach the network: fonts and icons are inlined.
    await page.route('**', r => r.request().url().startsWith('http://page.test/') ? r.continue() : (wrong.push('fetched ' + r.request().url()), r.abort()));
    await page.route('http://page.test/**', r => r.fulfill({ contentType: 'text/html', body: html }));
    await page.addInitScript(([data, mode, hot, viaReady]) => {
      window.writes = 0;
      const answer = (tool, input) => {
        if (mode === 'needs_reauth' || mode === 'down') throw { code: mode === 'down' ? 'server_unavailable' : mode, message: 'x' };
        if (false) throw { code: mode, message: 'x' };
        if (tool === 'preview_session_change' && mode === 'refuse') return { error: 'Thu Dec 17 already has a session.' };
        if (tool === 'save_run_analysis' || tool === 'set_run_analysis_response') { window.writes++; return data[tool]; }
        if (tool === 'get_today' && mode.startsWith('easy')) return { ...data.get_today, recovery: { ...data.get_today.recovery, recommendation: 'easy', reasons: ['Last night was 5.1h of sleep.'] },
          planned: { session: 'Run: Quality 6mi', parts: [{ session: 'Run: Quality 6mi', sport: 'running', kind: 'quality', distance_mi: 6 }] },
          garmin_calendar: ['Quality Run - 6mi'], conflicts: ['Recovery says easy; the plan has Run: Quality 6mi.'] };
        if (tool === 'save_pain_checkin') {
          window.writes++;
          if (mode === 'checkin_refuse') return { error: 'Could not save the check-in: ServiceUnavailable. Nothing was saved.' };
          return { ...data[tool], ...(input.pain && input.level >= 4 ? { next_call: input.level >= 7 ? 'rest' : 'easy' } : {}) };
        }
        if (tool === 'get_today' && mode === 'done') return { ...data.get_today, done_today: [{ planned: data.get_today.planned.session, status: 'done',
          actual: { activity_id: 7, sport: 'strength', name: 'Posterior Chain Strength', duration_min: 58, avg_hr: 104, feel: 'normal', effort_label: 'moderate' } }] };
        if (tool === 'get_game' && mode === 'game_missing') throw { code: 'not_in_manifest', message: 'x' };
        if (tool === 'get_game' && mode === 'counting') return data['get_game:counting'];
        if (tool === 'get_game' && mode === 'foul') return { ...data.get_game, recent: data.get_game.recent.filter(e => e.date === '2026-12-09') };
        if (tool === 'apply_eased_run') {
          window.writes++;
          if (mode === 'easy_refuse') return { error: 'Garmin did not save the eased workout (RuntimeError). Nothing was changed.' };
          if (mode === 'easy_lost') throw { code: 'server_unavailable', message: 'x', retryable: true };
        }
        if (tool !== 'apply_session_change') return data[input && input.end_date ? tool + ':' + input.end_date : tool];
        window.writes++;
        const change = data.preview_session_change.change;
        if (mode === 'ok') return { status: 'done', change };
        if (mode === 'part') return { status: 'partly done', change, unfinished: ['Still on Garmin.'] };
        if (mode === 'stale') return { error: 'x', preview: data.preview_session_change };
        throw { code: mode, message: 'x', retryable: true };
      };
      const sample = Object.assign(async () => ({ text: '' }), { json: async () => { await new Promise(r => setTimeout(r, 100)); if (mode === 'claude_down') throw { code: 'upstream_error', message: 'x' }; return data['sample:analysis']; } });
      window.claude = { use: async name => name === 'sample' ? (mode === 'no_sample' ? null : sample) : name === 'mcp' ? { callTool: async (server, tool, input) => ({ payload: answer(tool, input) }) } : null };
      if (hot) window.claude.hot = { snapshot: take => { window.take = take; }, ...(viaReady ? { ready: start => setTimeout(() => start(hot), 50) } : { data: hot }) };
    }, [sample, mode, hot, viaReady]);
    try {
      await page.goto('http://page.test/');
      for (const t of taps) {
        if (t === 'swipe-left') {
          // A finger across most of the screen, sent as raw touches so the page sees a drag.
          const cdp = await context.newCDPSession(page), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 400 }] });
          await touch('touchStart', width - 40);
          for (let i = 1; i <= 12; i++) { await touch('touchMove', width - 40 - i * (width - 80) / 12); await page.waitForTimeout(16); }
          await touch('touchEnd'); await page.waitForTimeout(700);
        } else { await page.click(t, { timeout: 5000 }); await page.waitForTimeout(150); }
      }
      await page.waitForFunction(t => document.body.innerText.toLowerCase().includes(t.toLowerCase()), expected, { timeout: 5000 });
      const [scroll, writes] = await page.evaluate(() => [document.documentElement.scrollWidth, window.writes]);
      if (scroll > width) wrong.push('scrolls sideways');
      if (await page.evaluate(() => { const t = document.querySelector('.app:not(.desk) > .tabs'); return t && getComputedStyle(t).position !== 'fixed'; })) wrong.push('the tab bar does not float');
      if (name === 'no-sample' && await page.$('text="Analyze this run"')) wrong.push('offers an analysis without Claude');
      // What the page would hand on to the next version: the sheet as shown, a cut-off write never.
      if (hot) {
        const kept = await page.evaluate(() => window.take && JSON.parse(JSON.stringify(window.take())));
        if (!kept) wrong.push('registers no snapshot');
        else if (name === 'hot-writing' ? kept.change : !kept.change || kept.change.step !== 'ask') wrong.push('snapshots ' + JSON.stringify(kept.change));
      }
      if (writes !== (wantWrites ?? (taps === move ? 1 : 0))) wrong.push(writes + ' writes');
    } catch (e) { wrong.push(e.message.split('\n')[0]); }
    await page.waitForFunction(() => !document.querySelector('[data-moving]'), null, { timeout: 3000 }).catch(() => wrong.push('a sheet never came to rest'));
    await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true });
    console.log(wrong.length ? 'FAIL' : 'ok  ', name, wrong.join('; ')); bad += wrong.length;
    await context.close();
  }
  await browser.close(); process.exit(bad ? 1 : 0);
})();
