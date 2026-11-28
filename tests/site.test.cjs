const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');
let browser, server;
const base = 'http://127.0.0.1:18765';
before(async () => {
  server = spawn('python', ['-m', 'http.server', '18765', '--bind', '127.0.0.1'], { cwd: require('node:path').resolve(__dirname, '..'), stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    await new Promise(r => setTimeout(r, 50));
  }
  const installed = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
  browser = await chromium.launch({ headless: true, ...(installed ? { executablePath: installed } : {}) });
});
after(async () => { if (browser) await browser.close(); if (server) server.kill(); });
async function pageFor(hash = 'home') {
  const page = await browser.newPage();
  await page.goto(`${base}/site/#${hash}`);
  await page.waitForFunction(() => document.querySelectorAll('.char-card').length === 24);
  // 其他功能用例直接跳过开场；单独的开场用例验证完整播放与构图。
  await page.evaluate(() => document.getElementById('siteIntroSkip')?.click());
  await page.locator('#siteIntro').waitFor({ state: 'detached' });
  return page;
}
test('homepage shortcut opens the chosen section', async () => {
  const page = await pageFor();
  try {
    await page.locator('.scene-portals [data-act="nav"][data-target="characters"]').click();
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.section.active').getAttribute('id'), 'characters');
  } finally { await page.close(); }
});

test('storyboard loads only the playing clip and uses image covers for the remaining clips', async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const media = new Set();
  page.on('request', r => { if (/\/video\/m\d\//.test(r.url())) media.add(r.url()); });
  try {
    await page.goto(base + '/site/#chapters');
    await page.waitForFunction(() => { const v=document.querySelector('#chaptersBody .vplayer video');return v&&!v.paused&&v.currentTime>.1; });
    assert.equal(await page.locator('.vthumbs video').count(), 0);
    assert.equal(await page.locator('#chaptersBody .vthumbs img').count(), 7);
    assert.equal(media.size, 1, 'inactive thumbnail clips must not consume bandwidth');
    assert.ok((await page.locator('#chaptersBody .vplayer video').getAttribute('poster')).includes('m3-1.jpg'));
    await page.locator('#chaptersBody .vseg').nth(1).click();
    assert.equal(await page.locator('#chaptersBody .vplayer source').getAttribute('src'), 'video/m3/m3-2.mp4');
  } finally { await page.close(); }
});

test('entering the storyboard and changing chapters starts the matching video automatically', async () => {
  const page = await pageFor('chapters');
  try {
    await page.locator('[data-act="chapterMode"][data-id="video"]').click();
    await page.waitForFunction(() => { const v=document.querySelector('#chaptersBody .vplayer video'); return v && !v.paused && v.currentTime>0; }, null, {timeout:6000});
    await page.locator('[data-act="chapter"][data-i="1"]').click();
    await page.waitForFunction(() => { const v=document.querySelector('#chaptersBody .vplayer video'); return v && !v.paused && v.currentTime>0; }, null, {timeout:6000});
    assert.equal(await page.locator('#chaptersBody .vplayer source').getAttribute('src'), 'video/m3/m3-3.mp4');
    await page.locator('#chaptersBody .vplayer video').evaluate(v=>v.dispatchEvent(new Event('ended')));
    assert.equal(await page.locator('#chaptersBody .vplayer source').getAttribute('src'), 'video/m3/m3-4.mp4');
    await page.locator('#nav [data-target="home"]').click();
    await page.waitForFunction(() => document.querySelector('.section.active').id === 'home');
    assert.ok(await page.locator('#chaptersBody .vplayer video').evaluate(v=>v.paused));
    await page.locator('#nav [data-target="chapters"]').click();
    await page.waitForFunction(()=>{const v=document.querySelector('#chaptersBody .vplayer video');return v&&!v.paused;});
    await page.locator('[data-act="chapterMode"][data-id="painting"]').click();
    assert.equal(await page.locator('#chaptersBody .vplayer video').count(),0);
  } finally { await page.close(); }
});

test('right-hand opening, bookmarks and video scenes follow the corrected story mapping', async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(base + '/site/#home');
    await page.waitForFunction(() => document.querySelectorAll('.char-card').length === 24);
    await page.waitForFunction(() => document.querySelector('#scrollImg').naturalWidth > 0);
    const opening = await page.evaluate(() => {
      const vp = document.getElementById('scrollViewport').getBoundingClientRect();
      const lead = document.querySelector('.seg.lead').getBoundingClientRect();
      const tail = document.querySelector('.seg.tail').getBoundingClientRect();
      return { leadVisible: lead.left < vp.right && lead.right > vp.left, tailLeft: tail.right < lead.left,
        rightmostChapter: [...document.querySelectorAll('.hotspot')].sort((a,b)=>parseFloat(b.style.left)-parseFloat(a.style.left))[0].dataset.i };
    });
    assert.ok(opening.leadVisible && opening.tailLeft);
    assert.equal(opening.rightmostChapter, '0');
    assert.deepEqual(await page.locator('.hotspot').evaluateAll(nodes => nodes.sort((a,b) => parseFloat(b.style.left)-parseFloat(a.style.left)).map(n => +n.dataset.i)), [0,1,2,3,4]);
    assert.ok((await page.locator('#scrollImg').getAttribute('src')).endsWith('luoshen-story-guide.svg'));
    assert.equal(await page.evaluate(() => listChapterVideos('m1')[0]), 'video/m3/m3-1.mp4');
    assert.ok(await page.evaluate(() => listChapterVideos('m3').includes('video/m2/m2-3.mp4')));
    assert.ok(await page.evaluate(() => listChapterVideos('m4').includes('video/m5/m5-6.mp4')));
    await page.locator('.sdot').last().click();
    await page.waitForFunction(() => document.getElementById('scrollPos').textContent === '卷尾');
    assert.equal(await page.locator('#scrollPos').innerText(), '卷尾');
    await page.locator('.sdot').first().click();
    await page.waitForFunction(() => document.getElementById('scrollPos').textContent === '卷首');
    assert.equal(await page.locator('#scrollPos').innerText(), '卷首');
  } finally { await page.close(); }
});
test('graph relationship labels remain visible after entry and replay', async () => {
  const page = await pageFor('relations');
  try {
    for (let i = 0; i < 2; i++) {
      await page.waitForTimeout(1350);
      const labels = await page.locator('.edge-g text').evaluateAll(xs => xs.map(x => +getComputedStyle(x).opacity));
      assert.equal(labels.length, 38);
      assert.ok(labels.every(x => x > 0), 'all relationship names must be visible');
      if (!i) await page.locator('.graph-replay').click();
    }
  } finally { await page.close(); }
});
test('disputed relationship E25 has a red dashed line', async () => {
  const page = await pageFor('relations');
  try {
    const style = await page.locator('.edge-g').nth(24).locator('line').first().evaluate(x => ({ color: getComputedStyle(x).stroke, dash: getComputedStyle(x).strokeDasharray }));
    assert.equal(style.color, 'rgb(181, 82, 69)');
    assert.notEqual(style.dash, 'none');
  } finally { await page.close(); }
});
test('leaving chapters pauses the playing film', async () => {
  const page = await pageFor('chapters');
  try {
    await page.locator('[data-act="chapterMode"][data-id="video"]').click();
    await page.locator('#chaptersBody .vseg').first().click();
    await page.waitForFunction(() => { const v = document.querySelector('#chaptersBody .vplayer video'); return v && !v.paused; });
    await page.locator('#nav [data-target="characters"]').click();
    await page.waitForTimeout(150);
    assert.equal(await page.locator('#chaptersBody .vplayer video').evaluate(v => v.paused), true);
  } finally { await page.close(); }
});
test('closing a video modal pauses its film', async () => {
  const page = await pageFor();
  try {
    await page.evaluate(() => chapterVideoModal(0));
    await page.waitForFunction(() => { const v = document.querySelector('#modalBody .vplayer video'); return v && !v.paused; });
    await page.locator('.modal-close').click();
    assert.equal(await page.locator('#modalBody .vplayer video').evaluate(v => v.paused), true);
  } finally { await page.close(); }
});
test('clicking a handscroll hotspot opens its chapter; dragging does not', async () => {
  const page = await pageFor();
  try {
    await page.locator('#scrollViewport').scrollIntoViewIfNeeded();
    await page.evaluate(() => { document.querySelector('#scrollViewport').dispatchEvent(new Event('wheel')); });
    const point = await page.locator('.hotspot').first().evaluate(x => { const r = x.getBoundingClientRect(); const v = document.querySelector('#scrollViewport').getBoundingClientRect(); return { x: Math.max(r.left, v.left) + 80, y: r.top + r.height / 2 }; });
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + 80, point.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.section.active').getAttribute('id'), 'home');
    await page.mouse.click(point.x, point.y);
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.section.active').getAttribute('id'), 'chapters');
  } finally { await page.close(); }
});


test('JSON references and media files resolve within this work package', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const data = Object.fromEntries(['work', 'chapters', 'characters', 'relations', 'allusions', 'fuwen', 'versions', 'painter'].map(name => [name, JSON.parse(fs.readFileSync(path.join(root, 'data', name + '.json'), 'utf8'))]));
  const ids = list => new Set(list.map(x => x.id));
  for (const list of [data.chapters, data.characters, data.allusions, data.relations.edges, data.fuwen.units]) assert.equal(ids(list).size, list.length, 'duplicate IDs');
  const characters = ids(data.characters), allusions = ids(data.allusions), edges = ids(data.relations.edges);
  const nodes = new Set([...characters, ...ids(data.relations.extraNodes)]);
  for (const e of data.relations.edges) {
    assert.ok(nodes.has(e.from), e.id + ' source');
    assert.ok(nodes.has(e.to), e.id + ' destination');
    assert.ok(data.relations.layers[e.layer], e.id + ' layer');
  }
  for (const c of data.chapters) {
    for (const id of c.characters) assert.ok(characters.has(id), id);
    for (const id of c.allusionIds) assert.ok(allusions.has(id), id);
  }
  for (const u of data.fuwen.units) {
    for (const id of u.allusionIds || []) assert.ok(allusions.has(id), id);
    for (const id of u.edgeIds || []) assert.ok(edges.has(id), id);
  }
  for (const c of data.characters) for (const id of c.relations || []) assert.ok(edges.has(id), id);
  function checkMedia(value) {
    if (typeof value === 'string' && /^(img|video)\//.test(value)) assert.ok(fs.existsSync(path.join(root, 'site', value)), value);
    else if (value && typeof value === 'object') Object.values(value).forEach(checkMedia);
  }
  checkMedia(data);
});
test('desktop and mobile navigation, cards and graph layers work without script or resource errors', async () => {
  for (const width of [1440, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    try {
      await page.goto(base + '/site/');
      await page.waitForFunction(() => document.querySelectorAll('.char-card').length === 24);
      await page.evaluate(() => document.getElementById('siteIntroSkip')?.click());
      await page.locator('#siteIntro').waitFor({ state: 'detached' });
      for (const section of ['home', 'chapters', 'characters', 'relations', 'fuwen', 'allusions', 'painter', 'versions', 'about']) {
        await page.locator(`#nav [data-target="${section}"]`).click();
        await page.waitForFunction(id => document.querySelector('.section.active').id === id, section);
        assert.ok((await page.locator(`#${section}Body`).innerText()).length > 20);
      }
      await page.evaluate(() => { for (const c of D.chapters) for (const src of listChapterVideos(c.id)) { const video = document.createElement('video'); video.preload = 'metadata'; video.src = src; } });
      await page.locator('#nav [data-target="relations"]').click();
      await page.locator('[data-act="layer"][data-id="history"]').click();
      assert.equal(await page.locator('.edge-g:visible').count(), 4);
      await page.locator('[data-act="layer"][data-id="all"]').click();
      assert.equal(await page.locator('.edge-g:visible').count(), 38);
      await page.evaluate(() => edgeModal('E28'));
      const body = await page.locator('#modalBody').innerText();
      assert.ok(body.includes('待补充'));
      assert.ok(!body.includes('undefined'));
      await page.keyboard.press('Escape');
      await page.locator('#nav [data-target="characters"]').click();
      await page.locator('.char-card').first().click();
      assert.ok((await page.locator('#modalBody').innerText()).includes('曹植'));
      await page.keyboard.press('Escape');
      await page.screenshot({ path: `.screenshots/characters-${width}.png`, fullPage: true });
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  }
});


test('all functions live in one painting with no second homepage below it', async () => {
  const page = await pageFor();
  try {
    assert.equal(await page.locator('.scene-portals [data-act="nav"]').count(), 6);
    assert.ok(await page.locator('#homeBody #scrollImg').isVisible(), 'the full painting remains on the homepage');
    const initial = await page.locator('#scrollStrip').evaluate(e => e.style.transform);
    await page.waitForTimeout(1000);
    assert.notEqual(await page.locator('#scrollStrip').evaluate(e => e.style.transform), initial, 'homepage scroll animates after the opening');
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2), true);
    await page.locator('.scene-portals [data-target="chapters"]').click();
    await page.locator('[data-act="chapterMode"][data-id="fuwen"]').click();
    assert.ok(await page.locator('.chapter-pane[data-pane="fuwen"]').isVisible());
    await page.locator('[data-act="chapter"][data-i="2"]').first().click();
    assert.ok((await page.locator('.chapter-title').innerText()).includes('众神列阵'));
    assert.ok(await page.locator('.fu-unit.lit').count() > 0);
    await page.locator('#nav [data-target="relations"]').click();
    assert.equal(await page.locator('#graphBox').evaluate(e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)');
  } finally { await page.close(); }
});
test('opening scroll video plays and enters the landscape before title text appears', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(base + '/site/#home');
    await page.waitForFunction(() => { const video = document.querySelector('#siteIntroVideo'); return video && !video.paused && video.readyState >= 2; }, null, { timeout: 5000 });
    assert.ok((await page.locator('#siteIntroVideo source').getAttribute('src')).endsWith('intro.mp4'));
    assert.equal(await page.locator('main').evaluate(e => +getComputedStyle(e).opacity), 0, 'UI stays hidden while the scroll opens');
    await page.waitForFunction(() => Number(document.querySelector('#introPainting')?.dataset.paintingTime) > 1, null, { timeout: 5000 });
    assert.ok(await page.locator('#introPainting').evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0)), 'paint is drawn inside the opening scroll');
    await page.locator('#siteIntroVideo').evaluate(video => { video.addEventListener('pause', () => { window.introStoppedAt = video.currentTime; }); });
    await page.locator('#siteIntro').waitFor({ state: 'detached', timeout: 10000 });
    assert.ok(await page.evaluate(() => window.introStoppedAt >= 7.04 && window.introStoppedAt < 7.5));
    assert.equal(await page.locator('.scene-portals [data-act="nav"]').count(), 6);
  } finally { await page.close(); }
});

test('opening scroll starts centered and unfolds across the viewport to the right', async () => {
  for (const width of [1440, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      await page.goto(base + '/site/#home', { waitUntil: 'domcontentloaded' });
      async function pose(time) {
        await page.waitForFunction(t => {
          const c = document.querySelector('#introPainting');
          return c?.dataset.scrollBounds && Number(c.dataset.paintingTime) >= t;
        }, time, { timeout: 6000 });
        return page.locator('#introPainting').evaluate(c => JSON.parse(c.dataset.scrollBounds));
      }
      const start = await pose(.05);
      assert.ok(Math.abs((start.left + start.right) / 2 - width / 2) < width * .03, 'the closed scroll is centered');
      const open = await pose(3.8);
      assert.ok(open.left >= 0 && open.left < width * .1, 'the opened scroll reaches the left margin');
      assert.ok(open.right > width * .9 && open.right <= width, 'the right edge unfolds toward the right margin');
      assert.ok(open.right > start.right && open.right - open.left > width * .8);
      assert.ok(open.top > 0 && open.bottom < 900, 'both roller ends stay on screen');
      await page.locator('#siteIntroVideo').evaluate(video => video.pause());
      await page.setViewportSize({ width: 900, height: 600 });
      await page.waitForFunction(() => Number(document.querySelector('#introPainting')?.dataset.viewportWidth) === 900);
      const resized = await page.locator('#introPainting').evaluate(c => JSON.parse(c.dataset.scrollBounds));
      assert.ok(resized.right <= 900 && resized.bottom < 600, 'resizing preserves the complete scroll');
    } finally { await page.close(); }
  }
});

test('opening scroll settles into the homepage before its overlay disappears', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await page.addInitScript(() => {
      window.handoffProof = {};
      new MutationObserver(() => {
        const c = document.getElementById('introPainting');
        if (!c) return;
        const time = Number(c.dataset.paintingTime);
        if (time >= 5.4 && !window.handoffProof.early) {
          window.handoffProof.early = { opacity: +getComputedStyle(document.querySelector('main')).opacity,
            hidden: document.body.classList.contains('intro-playing') };
        }
        if (time >= 6.6 && !window.handoffProof.late) {
          const r = document.getElementById('scrollFrame').getBoundingClientRect();
          window.handoffProof.late = { drawn: JSON.parse(c.dataset.scrollBounds),
            frame: { left: r.left, top: r.top }, incomingOpacity: +getComputedStyle(document.querySelector('.scene-scroll')).opacity };
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-painting-time'] });
    });
    await page.goto(base + '/site/#home', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.handoffProof.late, null, { timeout: 14000 });
    const proof = await page.evaluate(() => window.handoffProof);
    assert.ok(proof.early.opacity > .2, 'the homepage already emerges during the opening');
    assert.equal(proof.early.hidden, false);
    const match = proof.late;
    assert.ok(Math.abs(match.drawn.left - match.frame.left) < 24, 'both scrolls share the same horizontal position');
    assert.ok(Math.abs(match.drawn.top - match.frame.top) < 55, 'the opening scroll arrives at the homepage height');
    assert.ok(match.incomingOpacity > .45, 'the interactive scroll is visible during the overlap');
    await page.locator('#siteIntro').waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(await page.locator('body').evaluate(el => el.classList.contains('intro-handoff')), false);
    assert.equal(await page.locator('.scene-scroll').evaluate(el => el.style.opacity), '');
    await page.locator('.scene-portals [data-target="characters"]').click();
    await page.waitForFunction(() => document.querySelector('.section.active').id === 'characters');
    assert.equal(await page.locator('.section.active').getAttribute('id'), 'characters');
  } finally { await page.close(); }
});

test('every atlas entry has a working illustration', async () => {
  const page = await pageFor('characters');
  try {
    assert.equal(await page.locator('.char-card .cimg img').count(), 24);
    await page.locator('.char-card .cimg img').evaluateAll(images => images.forEach(image => { image.loading = 'eager'; }));
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.char-card .cimg img')).every(image => image.complete && image.naturalWidth > 0));
    await page.locator('[data-act="filter"][data-id="凡人"]').click();
    assert.equal(await page.locator('.char-card .cimg img').count(), 3);
    await page.locator('.char-card[data-id="CH-yuzhe"]').click();
    assert.ok((await page.locator('#modalBody').innerText()).includes('AI 辅助生成'));
  } finally { await page.close(); }
});

test('all fifteen allusions have covers and illustrated details', async () => {
  const page = await pageFor('allusions');
  try {
    assert.equal(await page.locator('.allu-card .allusion-cover img').count(), 15);
    await page.locator('.allu-card .allusion-cover img').evaluateAll(images => images.forEach(image => { image.loading = 'eager'; }));
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.allu-card .allusion-cover img')).every(image => image.complete && image.naturalWidth > 0));
    await page.locator('.allu-card[data-id="C01"]').click();
    assert.equal(await page.locator('#modalBody .allusion-gallery img').count(), 1);
    assert.ok((await page.locator('#modalBody').innerText()).includes('AI 辅助生成'));
    await page.keyboard.press('Escape');
    await page.locator('.allu-card[data-id="C06"]').click();
    assert.equal(await page.locator('#modalBody .allusion-gallery img').count(), 2);
  } finally { await page.close(); }
});

test('painter gallery loads portraits and attributed works with readable full scrolls', async () => {
  const page = await pageFor('painter');
  try {
    assert.equal(await page.locator('.painter-portrait img').count(), 1);
    assert.equal(await page.locator('.painter-work-card').count(), 3);
    assert.ok((await page.locator('.painter-portrait').innerText()).includes('后世画像'));
    await page.locator('#painterBody img').evaluateAll(images => images.forEach(img => { img.loading = 'eager'; }));
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#painterBody img')).every(img => img.complete && img.naturalWidth > 0));
    await page.locator('.painter-work-card[data-id="nushi"]').click();
    await page.waitForFunction(() => { const img = document.querySelector('.painter-work-scroll img'); return img && img.complete && img.naturalWidth > 0; });
    assert.ok((await page.locator('#modalBody').innerText()).includes('摹本'));
    assert.equal(await page.locator('#modalBody .painter-museum-link').getAttribute('href'), 'https://britishmuseum.org.cn/exhibition.aspx?id=135');
    const scroll = page.locator('.painter-work-scroll');
    assert.ok(await scroll.evaluate(el => el.scrollWidth > el.clientWidth));
    await scroll.focus();
    const initialPosition = await scroll.evaluate(el => el.scrollLeft);
    assert.ok(initialPosition > 0, 'the painting starts at the right-hand opening');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(250);
    assert.ok(await scroll.evaluate(el => el.scrollLeft) < initialPosition, 'keyboard users can browse the long painting');
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#modalOverlay').evaluate(el => el.classList.contains('hidden')));
  } finally { await page.close(); }
});
