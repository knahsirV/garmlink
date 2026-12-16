// Opens the built page with invented Garmlink answers, walks every tab and each
// way a move can end, and fails on an error, sideways scroll or a repeated write.
// Screenshots land in shots/. Needs Playwright with Chromium.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = path.join(root, 'shots');
fs.mkdirSync(shots, { recursive: true });
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample.json')));
const parts = ['plan', 'reference', 'log'].map(n => ({ path: `content/${n}.md`, markdown: fs.readFileSync(path.join(__dirname, 'sample-plan', n + '.md'), 'utf8') }));
sample.get_training_plan = { ...sample.get_training_plan, parts, markdown: parts.map(p => p.markdown).join('\n\n') };
const html = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>' +
  fs.readFileSync(path.join(root, 'dist/training-today.html'), 'utf8') + '</body></html>';
const font = (name, file) => `@font-face{font-family:"${name}";font-weight:1 1000;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'node_modules', file)).toString('base64')})}`;
const fonts = font('Manrope', '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2') + font('Instrument Serif', '@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2');

const tab = n => `[role=tab]:has-text("${n}")`;
const look = ['text="Change"', 'button:has-text("Thu 17")', 'text="See what changes"'], move = [...look, 'text="Move it"'];
// name, width, colours, how Garmlink behaves, taps, text that must show
const CASES = [
  ['today', 390, 'light', 'ok', [], 'Romanian deadlift'], ['week', 390, 'dark', 'ok', [tab('Week')], 'Planned against done'],
  ['progress', 390, 'light', 'ok', [tab('Progress')], 'Miles a week'], ['plan', 390, 'light', 'ok', [tab('Plan')], 'Rules'],
  ['january', 390, 'light', 'ok', [tab('Week'), ...Array(3).fill('[aria-label="Next week"]'), 'button.wk-day:nth-of-type(2)'], 'Run: Quality'],
  ['wide-today', 1200, 'light', 'ok', [], 'Recovery'], ['wide-progress', 1200, 'dark', 'ok', [tab('Progress')], 'Sleep'],
  ['preview', 390, 'light', 'ok', look, 'Check before saving'], ['moved', 390, 'light', 'ok', move, 'moved from'],
  ['refused', 390, 'light', 'refuse', look, 'already has'], ['stale', 390, 'light', 'stale', move, 'nothing was saved'],
  ['partly', 390, 'light', 'part', move, 'Still on Garmin'], ['declined', 390, 'light', 'approval_required', move, 'needs your approval'],
  ['no-answer', 390, 'light', 'server_unavailable', move, 'may or may not'], ['signed-out', 390, 'light', 'needs_reauth', [], 'sign in again']
];

(async () => {
  const browser = await chromium.launch(); let bad = 0;
  for (const [name, width, colorScheme, mode, taps, expected] of CASES) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, colorScheme, timezoneId: 'America/New_York' });
    const page = await context.newPage(), wrong = [];
    page.on('pageerror', e => wrong.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-16T18:30:00Z'));
    await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: fonts }));
    await page.route('http://page.test/**', r => r.fulfill({ contentType: 'text/html', body: html }));
    await page.addInitScript(([data, mode]) => {
      window.writes = 0;
      const answer = (tool, input) => {
        if (mode === 'needs_reauth') throw { code: mode, message: 'x' };
        if (tool === 'preview_session_change' && mode === 'refuse') return { error: 'Thu Dec 17 already has a session.' };
        if (tool !== 'apply_session_change') return data[input && input.end_date ? tool + ':' + input.end_date : tool];
        window.writes++;
        const change = data.preview_session_change.change;
        if (mode === 'ok') return { status: 'done', change };
        if (mode === 'part') return { status: 'partly done', change, unfinished: ['Still on Garmin.'] };
        if (mode === 'stale') return { error: 'x', preview: data.preview_session_change };
        throw { code: mode, message: 'x', retryable: true };
      };
      window.claude = { use: async () => ({ callTool: async (server, tool, input) => ({ payload: answer(tool, input) }) }) };
    }, [sample, mode]);
    try {
      await page.goto('http://page.test/');
      for (const t of taps) { await page.click(t, { timeout: 5000 }); await page.waitForTimeout(150); }
      await page.waitForFunction(t => document.body.innerText.toLowerCase().includes(t.toLowerCase()), expected, { timeout: 5000 });
      const [scroll, writes] = await page.evaluate(() => [document.documentElement.scrollWidth, window.writes]);
      if (scroll > width) wrong.push('scrolls sideways');
      if (writes !== (taps === move ? 1 : 0)) wrong.push(writes + ' writes');
    } catch (e) { wrong.push(e.message.split('\n')[0]); }
    await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true });
    console.log(wrong.length ? 'FAIL' : 'ok  ', name, wrong.join('; ')); bad += wrong.length;
    await context.close();
  }
  await browser.close(); process.exit(bad ? 1 : 0);
})();
