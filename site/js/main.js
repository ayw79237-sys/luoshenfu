/* ============================================================
   main.js —— 数据加载、hash 路由、8 个分区渲染器、弹层系统
   ============================================================ */
'use strict';

var D = {};                 // 全部数据
var state = { chapterMode: 'video', chapter: 0, charFilter: '全部', graphApi: null };
var CN_NUM = ['壹', '贰', '叁', '肆', '伍'];
var SECTIONS = ['home', 'chapters', 'characters', 'relations', 'fuwen', 'allusions', 'painter', 'versions', 'about'];

/* ---------------- 小工具 ---------------- */
function badge(c) {
  if (!c) return '';
  var cls = 'low';
  if (c.indexOf('高') === 0) cls = 'high';
  else if (c.indexOf('中') === 0 || c.indexOf('低—中') === 0) cls = 'mid';
  if (c.indexOf('两说') >= 0 || c.indexOf('⚠') >= 0) cls = 'warn';
  return '<span class="badge ' + cls + '">可信度 · ' + c + '</span>';
}
function find(arr, id) { return (arr || []).find(function (x) { return x.id === id; }); }
function charName(id) { var c = find(D.characters, id); return c ? c.name : id; }

/* ---------------- 弹层 ---------------- */
var overlay = document.getElementById('modalOverlay');
var modalBody = document.getElementById('modalBody');
function pauseVideos(root) {
  root.querySelectorAll('video').forEach(function (video) { video.pause(); });
}
function openModal(html) {
  pauseVideos(document);
  modalBody.innerHTML = html;
  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeModal() {
  pauseVideos(modalBody);
  overlay.classList.add('hidden');
  document.body.style.overflow = '';
}
overlay.addEventListener('click', function (e) { if (e.target === overlay) closeModal(); });
document.querySelector('.modal-close').addEventListener('click', closeModal);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
// 分区章节：键盘 ← → 翻幕（弹层打开时不劫持）
document.addEventListener('keydown', function (e) {
  if (!document.getElementById('modalOverlay').classList.contains('hidden')) return;
  var act = document.querySelector('.section.active');
  if (!act || act.id !== 'chapters') return;
  if (e.key === 'ArrowRight' && state.chapter < D.chapters.length - 1) {
    state.chapter++; renderChapters(); window.scrollTo(0, 0);
  } else if (e.key === 'ArrowLeft' && state.chapter > 0) {
    state.chapter--; renderChapters(); window.scrollTo(0, 0);
  }
});

document.addEventListener('keydown', function (e) {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-act]')) {
    e.preventDefault(); e.target.click();
  }
});

/* ---------------- 弹层内容 ---------------- */
// 人物形象图：AI 形象设定 + 宋摹本画中原型，均注明来源性质
function charGallery(c) {
  function figs(list, caption) {
    return (list || []).map(function (src, i) {
      // 器物设定图（img/obj/）单独标注，避免与人物形象混淆
      var cap = src.indexOf('img/obj/') >= 0 ? '器物设定示意（AI 辅助生成）' : caption;
      return '<figure><img src="' + src + '" alt="' + c.name + ' · ' + cap + '" loading="lazy">' +
        '<figcaption>' + cap + (list.length > 1 ? ' · ' + (i + 1) : '') + '</figcaption></figure>';
    }).join('');
  }
  var ai = figs(c.imgs, c.imageCaption || '形象设定示意（AI 辅助生成）');
  var og = figs(c.imgsOrig, '画中原型 · 宋摹本局部');
  if (!ai && !og) return '';
  return '<div class="char-gallery">' + ai + og + '</div>';
}

function characterModal(id) {
  var c = find(D.characters, id);
  if (!c) return;
  var edges = (c.relations || []).map(function (eid) {
    var e = find(D.relations.edges, eid);
    return e ? '<button class="chip gold" data-act="edge" data-id="' + e.id + '">' + e.id + ' ' + e.label + '</button>' : '';
  }).join('');
  openModal(
    '<h3>' + c.name + '</h3>' +
    '<p class="muted">' + c.group + ' ｜ 首现：' + c.firstChapter + ' ｜ ' + badge(c.credibility) + '</p>' +
    charGallery(c) +
    (c.imageNote ? '<p class="muted">配图说明：' + c.imageNote + '</p>' : '') +
    '<p><b>视觉特征：</b>' + c.visual + '</p>' +
    '<p><b>形象分析</b>（' + c.analysis.length + '字，初稿）</p><div class="quote">' + c.analysis + '</div>' +
    (edges ? '<p><b>人物关系</b>（点击查看赋文依据）</p><div class="chips">' + edges + '</div>' : '') +
    '<p><b>玩法挂载：</b>' + (c.plays || []).join(' / ') + '</p>' +
    '<p class="muted">史料依据：' + c.source + '</p>'
  );
}

function edgeModal(id) {
  var e = find(D.relations.edges, id);
  if (!e) return;
  var layer = D.relations.layers[e.layer];
  openModal(
    '<h3>' + e.id + ' · ' + e.label + '</h3>' +
    '<p class="muted">' + (layer ? layer.name : e.layer) + ' ｜ ' + charName(e.from) + ' → ' + charName(e.to) +
    ' ｜ 幕次：' + (e.chapter || '待补充') + ' ｜ ' + badge(e.credibility || '待核定') + '</p>' +
    '<div class="quote">' + (e.fuQuote || '此关系的赋文依据尚待补充。') + '</div>' +
    (e.note ? '<p class="muted">注：' + e.note + '</p>' : '') +
    '<p class="muted">已录入的赋文依据可供对照；待补充的关系不作为定论。存疑与争议两说并列。</p>'
  );
}

function allusionGallery(a) {
  if (!a.images || !a.images.length) return '';
  return '<div class="allusion-gallery">' + a.images.map(function (picture) {
    return '<figure><img src="' + picture.src + '" alt="' + picture.caption + '" loading="lazy"><figcaption>' + picture.caption + '</figcaption></figure>';
  }).join('') + '</div>' + (a.imageNote ? '<p class="muted allusion-image-note">' + a.imageNote + '</p>' : '');
}

function allusionModal(id) {
  var a = find(D.allusions, id);
  if (!a) return;
  var figs = (a.figures || []).map(function (f) { return '<span class="chip" style="cursor:default">' + f + '</span>'; }).join('');
  openModal(
    '<h3>' + a.id + ' · ' + a.title + '</h3>' +
    '<p class="muted">所属段落：' + a.chapter + ' ｜ ' + badge(a.credibility) + '</p>' +
    allusionGallery(a) +
    '<p><b>赋文出处</b></p><div class="quote">' + a.fuQuote + '</div>' +
    '<p><b>画面呈现：</b>' + (a.painting || '（无独立画面）') + '</p>' +
    '<p><b>典故释义：</b>' + a.meaning + '</p>' +
    (figs ? '<p><b>关联人物／母题</b></p><div class="chips">' + figs + '</div>' : '') +
    '<p><b>后世沿用：</b>' + a.legacy + '</p>' +
    '<p><b>应用例句：</b>' + a.example + '</p>' +
    (a.note ? '<div class="notice">备注：' + a.note + '</div>' : '')
  );
}

function termModal(i) {
  var t = D.painter.terms[i];
  if (!t) return;
  openModal('<h3>' + t.term + '</h3><div class="quote">' + t.def + '</div>');
}

function storyModal(id) {
  var s = find(D.versions.stories, id);
  if (!s) return;
  openModal(
    '<h3>' + s.id + ' · ' + s.title + '</h3>' +
    '<p class="muted">' + s.type + ' ｜ ' + s.time + ' ｜ ' + s.place + ' ｜ ' + badge(s.credibility) + '</p>' +
    '<div class="quote">' + s.text + '</div>' +
    '<p class="muted">史料依据：' + s.basis + '</p>' +
    '<p class="muted">图鉴呈现：' + s.display + '</p>'
  );
}

function fuUnitModal(id) {
  var u = find(D.fuwen.units, id);
  if (!u) return;
  var aChips = (u.allusionIds || []).map(function (x) {
    var a = find(D.allusions, x);
    return '<button class="chip gold" data-act="allu" data-id="' + x + '">' + x + ' ' + (a ? a.title : '') + '</button>';
  }).join('');
  var eChips = (u.edgeIds || []).map(function (x) {
    var e = find(D.relations.edges, x);
    return '<button class="chip" data-act="edge" data-id="' + x + '">' + x + ' ' + (e ? e.label : '') + '</button>';
  }).join('');
  openModal(
    '<h3>赋文 ' + u.id + '</h3>' +
    '<p class="muted">句段：' + (D.fuwen.segTitles[u.seg] || u.seg) + ' ｜ 点亮幕：' + u.chapterTag + '</p>' +
    '<div class="quote">' + u.text + '</div>' +
    (aChips ? '<p><b>关联典故卡</b></p><div class="chips">' + aChips + '</div>' : '') +
    (eChips ? '<p><b>关联关系边</b></p><div class="chips">' + eChips + '</div>' : '') +
    (!(aChips || eChips) ? '<p class="muted">此句暂无挂载的典故卡或关系边。</p>' : '')
  );
}

function nodeModal(node) {
  openModal('<h3>' + node.name + '</h3><div class="quote">' + (node.note || '（辅助节点）') + '</div>');
}

function paintInfoModal() {
  var chips = D.chapters.map(function (c, i) {
    return '<button class="chip gold" data-act="gotoChapter" data-i="' + i + '">幕' + c.no + ' · ' + c.name + '</button>';
  }).join('');
  openModal(
    '<h3>《洛神赋图》· 五幕导览</h3>' +
    '<p class="muted">画心：宋摹本《洛神赋图》（北京故宫博物院藏，学习演示用途）。原卷为传统手卷，<b>自右向左展开</b>；' +
    '本数字长卷已将卷首置于左端，向右拖动即按故事顺序浏览。</p>' +
    '<p class="muted">图中依次可见：车队行进（开卷）→ 曹植坐憩初见洛神 → 楼船 → 六龙云车 → 乘辇远去 → 岸边目送。' +
    '本导览按五幕重排宋摹本局部，原画全卷另存原序；五幕逐句解读见「分区章节」。</p>' +
    '<div class="chips">' + chips + '</div>' +
    '<p class="muted">选择任一幕，直达「分区章节」逐句点亮页面。</p>'
  );
}

/* ---------------- 首页 · 手卷式长卷预览 ---------------- */
// 画心：程序化生成一幅连续山水示意（远山—坡岸—水面—点景），横贯整个长卷
function scrollArt(W, H) {
  function ridge(base, amp, f1, p1, f2, p2, color, op) {
    var pts = [];
    for (var X = 0; X <= W; X += 26) {
      var y = base - amp * (0.55 * Math.sin(X * f1 + p1) + 0.30 * Math.sin(X * f2 + p2) + 0.15 * Math.sin(X * f1 * 3.1 + p1 * 2));
      pts.push(X + ' ' + y.toFixed(1));
    }
    return '<path d="M' + pts.join(' L ') + ' L ' + W + ' ' + H + ' L 0 ' + H + ' Z" fill="' + color + '" opacity="' + op + '"/>';
  }
  var s = ridge(H * 0.58, 46, 0.006, 0.8, 0.017, 2.1, '#7f9c8a', 0.30)
        + ridge(H * 0.66, 36, 0.008, 2.4, 0.021, 0.4, '#5e7e63', 0.30)
        + ridge(H * 0.74, 26, 0.010, 4.2, 0.027, 1.5, '#3f6257', 0.26);
  // 水面与波纹
  s += '<rect x="0" y="' + (H * 0.80).toFixed(0) + '" width="' + W + '" height="' + (H * 0.20).toFixed(0) + '" fill="#9fbdb4" opacity="0.28"/>';
  for (var y = H * 0.82; y < H - 6; y += 12) {
    var d = 'M 0 ' + y.toFixed(1);
    for (var X = 0; X < W; X += 40) d += ' q 20 -5 40 0';
    s += '<path d="' + d + '" fill="none" stroke="#46766f" stroke-width="1" opacity="' + (0.10 + (y - H * 0.82) / H * 0.5).toFixed(2) + '"/>';
  }
  // 岸树点簇
  [[160, .70], [210, .72], [520, .66], [1120, .70], [1500, .73], [2100, .68], [2620, .72]].forEach(function (t) {
    var tx = t[0], ty = H * t[1];
    s += '<ellipse cx="' + tx + '" cy="' + ty + '" rx="16" ry="9" fill="#4c6b4f" opacity=".35"/>' +
      '<ellipse cx="' + (tx + 12) + '" cy="' + (ty - 7) + '" rx="11" ry="7" fill="#4c6b4f" opacity=".3"/>' +
      '<rect x="' + (tx - 1) + '" y="' + ty + '" width="2.4" height="12" fill="#6b5236" opacity=".45"/>';
  });
  // 小舟（幕1 洛水）
  s += '<g opacity=".5"><path d="M 330 ' + (H * .86).toFixed(0) + ' q 22 8 44 0 l -6 7 q -16 5 -32 0 Z" fill="#5a4328"/>' +
    '<path d="M 352 ' + (H * .86).toFixed(0) + ' l 0 -18 l 14 18 Z" fill="#6b5236" opacity=".8"/></g>';
  // 云气
  [[700, .18], [1750, .14], [2450, .20]].forEach(function (c) {
    s += '<ellipse cx="' + c[0] + '" cy="' + (H * c[1]).toFixed(0) + '" rx="70" ry="12" fill="#c9d6c9" opacity=".30"/>' +
      '<ellipse cx="' + (c[0] + 40) + '" cy="' + (H * c[1] - 9).toFixed(0) + '" rx="46" ry="9" fill="#c9d6c9" opacity=".24"/>';
  });
  // 飞鸟
  [[980, .16], [1010, .19], [2480, .15], [2510, .18]].forEach(function (b) {
    s += '<path d="M ' + b[0] + ' ' + (H * b[1]).toFixed(0) + ' q 6 -7 12 0 q 6 -7 12 0" fill="none" stroke="#3f5a56" stroke-width="1.6" opacity=".55"/>';
  });
  return s;
}

function buildStripFallback() {
  // 容错画心：图片缺失/加载失败时，退回程序生成的示意山水（仅中段五幕，引首/跋由页面自带）
  var SEG = 470;
  var W = SEG * D.chapters.length;
  var H = 270;
  var segs = [];
  D.chapters.forEach(function (c, i) {
    segs.push('<div class="seg" style="width:' + SEG + 'px" data-act="gotoChapter" data-i="' + i + '">' +
      '<span class="mood">' + c.mood + '</span>' +
      '<div class="big">' + CN_NUM[i] + '</div>' +
      '<div class="mname">' + c.name + '</div>' +
      '<div class="motif">“' + c.fuMotif + '”</div>' +
      '<div class="ti">' + (c.tiQuote || '') + '</div>' +
      '<span class="go">点击进入此幕 →</span></div>');
  });
  return '<svg class="scroll-art" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H +
    '" preserveAspectRatio="none" aria-hidden="true">' + scrollArt(W, H) + '</svg>' + segs.join('');
}

// 画心分块热区：按幕等分覆盖画心，点击直接播放该幕视频
function buildScrollHotspots() {
  var n = D.chapters.length;
  var hs = D.chapters.map(function (c, i) {
    var range = c.guideRange;
    var left = (range[0] * 100).toFixed(4);
    var w = ((range[1] - range[0]) * 100).toFixed(4);
    return '<button type="button" class="hotspot" data-act="playChapterVideo" data-i="' + i + '" ' +
      'style="left:' + left + '%;width:' + w + '%" title="幕' + c.no + ' · ' + c.name + ' · 点击播放此幕视频">' +
      '<span class="hs-tag">幕' + CN_NUM[i] + '</span>' +
      '<span class="hs-pop"><b>' + c.name + '</b><em>' + (c.fuMotif || '') + '</em><i>▶ 点击播放此幕视频</i></span>' +
      '</button>';
  }).join('');
  return '<div class="scroll-hotspots">' + hs + '</div>';
}

function buildLongscroll() {
  var dots = ['卷首', '前段', '中段', '后段', '卷尾']
    .map(function (t, i) { return '<button class="sdot" data-di="' + i + '" title="' + t + '"></button>'; }).join('');

  return '<div class="scroll-head"><h3>洛神赋图 · 手卷预览</h3><span class="hint">按住拖动展卷 · 点画面板块播放该幕视频 · <button type="button" class="linklike" data-act="paintInfo">五幕导览</button></span></div>' +
    '<div class="scroll-frame" id="scrollFrame">' +
    '<div class="roller left"><span class="knob top"></span><span class="knob bottom"></span></div>' +
    '<div class="scroll-viewport" id="scrollViewport">' +
    '<div class="scroll-strip" id="scrollStrip">' +
    '<div class="seg lead" data-act="nav" data-target="chapters">' +
    '<div class="lead-tag">洛神赋图</div>' +
    '<div class="lead-side"><div class="lead-sub">传东晋 · 顾恺之</div>' +
    '<div class="lead-sub2">宋摹本 · 图赋互证</div>' +
    '<span class="seal-mini">丹青</span>' +
    '<span class="lead-go">进入五幕章节 →</span></div></div>' +
    '<div class="scroll-painting" id="scrollPainting">' +
    '<img id="scrollImg" class="scroll-img" src="img/luoshen-story-guide.svg" draggable="false" decode="async" ' +
    'alt="宋摹本局部按五幕重排的叙事导览卷，右起洛水初遇">' +
    buildScrollHotspots() +
    '</div>' +
    '<div class="seg tail" data-act="nav" data-target="versions">' +
    '<div class="tail-tag">跋</div>' +
    '<div class="lead-side"><div class="lead-sub">一画多本</div>' +
    '<div class="lead-sub2">约 9—10 件摹本传世</div>' +
    '<span class="lead-go">查看版本与流传 →</span></div></div>' +
    '</div>' +
    '<div class="scroll-shade left"></div><div class="scroll-shade right"></div>' +
    '<div class="scroll-hint"><span>←</span>向右拖动展卷<span>→</span></div>' +
    '</div>' +
    '<div class="roller right"><span class="knob top"></span><span class="knob bottom"></span></div></div>' +
    '<div class="scroll-progress"><div class="scroll-dots">' + dots + '</div>' +
    '<div class="scroll-bar"><i id="scrollBarFill"></i></div>' +
    '<span class="scroll-pos" id="scrollPos">卷首</span></div>' +
    '<p class="scroll-note">画心：宋摹本《洛神赋图》局部叙事重排（原卷另见“原画全卷”）。本导览按五幕重排宋摹本局部，并非原卷原序；卷首位于最右端，向右拖动画面查看左侧后续内容。热区依五幕顺序排列；解佩情节结合赋文与分镜对读。五幕逐句解读见「分区章节」。</p>';
}

function bindLongscroll() {
  var vp = document.getElementById('scrollViewport');
  var strip = document.getElementById('scrollStrip');
  if (!vp || !strip) return;
  var frame = document.getElementById('scrollFrame');
  var posLabel = document.getElementById('scrollPos');
  var x = 0, minX = 0, dragging = false, moved = false, interactionStarted = false;
  var sx = 0, bx = 0, lx = 0, lt = 0, vel = 0, raf = null;
  var bar = document.getElementById('scrollBarFill');
  var dots = [].slice.call(document.querySelectorAll('.scroll-dots .sdot'));

  function measure() {
    minX = Math.min(0, vp.clientWidth - strip.offsetWidth);
  }
  function clamp(v) { return Math.max(minX, Math.min(0, v)); }
  function targets() { // 5 个位置书签：卷首 0 → 卷尾满行程
    var r = -minX, t = [];
    for (var i = 0; i < dots.length; i++) t.push(r * (1 - i / (dots.length - 1)));
    return t;
  }
  function apply() {
    strip.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
    if (bar) bar.style.width = (minX < 0 ? (1 - x / minX) * 100 : 0) + '%';
    var t = targets(), best = 0, bd = Infinity;
    t.forEach(function (o, i) { var dd = Math.abs(-x - o); if (dd < bd) { bd = dd; best = i; } });
    dots.forEach(function (d, i) { d.classList.toggle('active', i === best); });
    if (posLabel && dots[best]) posLabel.textContent = dots[best].getAttribute('title');
  }
  function glideTo(tx) {
    if (raf) cancelAnimationFrame(raf);
    var from = x, to = clamp(tx), t0 = null, dur = 420;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      x = from + (to - from) * (1 - Math.pow(1 - p, 3)); apply();
      if (p < 1) raf = requestAnimationFrame(step); else raf = null;
    }
    raf = requestAnimationFrame(step);
  }
  vp.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    interactionStarted = true;
    stopAuto();
    dragging = true; moved = false;
    if (frame) frame.classList.add('touched');
    sx = e.clientX; bx = x; lx = e.clientX; lt = performance.now(); vel = 0;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    vp.classList.add('dragging');
  });
  vp.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - sx;
    if (!moved && Math.abs(dx) > 6) {
      moved = true;
      if (vp.setPointerCapture) try { vp.setPointerCapture(e.pointerId); } catch (ex) {}
    }
    x = clamp(bx + dx);
    var now = performance.now(), dt = now - lt || 16;
    vel = (e.clientX - lx) / dt; lx = e.clientX; lt = now;
    apply();
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false; vp.classList.remove('dragging');
    glideTo(x + vel * 120);
  }
  vp.addEventListener('pointerup', endDrag);
  vp.addEventListener('pointercancel', endDrag);
  // 捕获阶段拦截拖动产生的 click，普通点击仍由原热区处理。
  vp.addEventListener('click', function (e) {
    if (!moved) return;
    e.stopPropagation();
    e.preventDefault();
    moved = false;
  }, true);
  dots.forEach(function (d) {
    d.addEventListener('click', function () {
      interactionStarted = true;
      stopAuto();
      if (frame) frame.classList.add('touched');
      measure();
      glideTo(-targets()[+d.getAttribute('data-di')] + 16);
    });
  });
  window.addEventListener('resize', function () {
    stopAuto();
    measure(); x = clamp(x); apply();
  });

  // 画心图片：加载完成后重新测量；失败则切换为程序生成的示意画心
  var img = document.getElementById('scrollImg');
  if (img) {
    var onImg = function () {
      measure(); x = interactionStarted ? clamp(x) : minX; apply();
      img.classList.add('loaded');
    };
    if (img.complete && img.naturalWidth) onImg();
    else {
      img.addEventListener('load', onImg);
      img.addEventListener('error', function () {
        var wrap = document.getElementById('scrollPainting');
        if (wrap) wrap.outerHTML = buildStripFallback();
        measure(); x = clamp(x); apply();
      });
    }
  }

  measure();
  x = minX;
  apply();

  /* 进入首页：手卷自动铺开一段，随后交给手动拖动 */
  var autoRaf = null, autoTimer = null, fallbackTimer = null;
  var hint = document.querySelector('.scroll-hint');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var panPlayed = false;

  function resetHint() {
    if (hint) hint.innerHTML = '<span>←</span>向右拖动展卷<span>→</span>';
  }
  function stopAuto() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    if (autoRaf) { cancelAnimationFrame(autoRaf); autoRaf = null; }
    resetHint();
  }
  function startIntro() {
    measure();
    var dist = Math.min(560, Math.max(240, -minX * 0.18));
    var to = clamp(x + dist);
    if (Math.abs(to - x) < 20) { resetHint(); return; }
    if (hint) hint.innerHTML = '<span>◈</span>展卷中 · 可随时拖动';
    var from = x, t0 = null, dur = 5200;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      var e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      x = from + (to - from) * e; apply();
      if (p < 1) autoRaf = requestAnimationFrame(step);
      else { autoRaf = null; resetHint(); }
    }
    autoRaf = requestAnimationFrame(step);
  }

  function panOnce(delay) {
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      autoTimer = null;
      if (reduceMotion) return;
      startIntro();
    }, delay);
  }

  function playIntro() {
    // 开场影片还没结束时先不铺开，等它播完再触发
    if (document.getElementById('siteIntro')) return;
    var home = document.getElementById('home');
    if (home && !home.classList.contains('active')) return;
    if (reduceMotion) return;
    if (document.getElementById('modalOverlay') && !document.getElementById('modalOverlay').classList.contains('hidden')) return;
    if (panPlayed) return;
    panPlayed = true;
    panOnce(280);
  }
  // 每次切回首页都重新铺开一次
  window.__scrollIntro = function () { panPlayed = false; playIntro(); };
  // 自然开场结束时，让首页接住开场画心的位置，避免重新跳回引首。
  window.__prepareScrollHandoff = function () {
    if (!img || !img.naturalWidth) return;
    stopAuto(); measure();
    x = minX; apply();
  };

  if (!reduceMotion && !document.getElementById('siteIntro')) fallbackTimer = setTimeout(playIntro, 600);
}

/* 开场影片：打开网站先播放，播完（或点击跳过）淡出进入首页 */
function bindSiteIntro() {
  var intro = document.getElementById('siteIntro');
  if (!intro) { document.body.classList.remove('intro-playing'); return; }
  var vid = document.getElementById('siteIntroVideo');
  var snd = document.getElementById('siteIntroSound');
  var stopPainting = window.bindIntroPainting ? window.bindIntroPainting(vid, document.getElementById('introPainting')) : function () {};
  var finished = false, handoffStarted = false;
  function reveal() {
    document.body.classList.add('scene-entering');
    document.body.classList.remove('intro-playing');
    setTimeout(function () { document.body.classList.remove('scene-entering'); }, 2600);
  }
  function onKey(e) { if (e.key === 'Escape') finish(false); }
  function beginHandoff() {
    if (handoffStarted || finished) return;
    handoffStarted = true;
    if (document.getElementById('home').classList.contains('active') && typeof window.__prepareScrollHandoff === 'function') window.__prepareScrollHandoff();
    intro.classList.add('handoff');
    document.body.classList.add('intro-handoff');
    reveal();
  }
  function finish(natural) {
    if (finished) return;
    finished = true;
    if (vid) vid.pause();
    document.removeEventListener('keydown', onKey);
    var restoreFocus = !natural || intro.contains(document.activeElement);
    var seamless = natural && handoffStarted;
    if (seamless && stopPainting.completeHandoff) stopPainting.completeHandoff();
    intro.inert = true;
    if (seamless) {
      // 画卷和背景已在播放中完成交接，移除透明覆盖层即可。
      intro.classList.add('hide');
    } else if (natural) {
      // 留住无字画面，让它先缓缓虚化、对齐山水，再显出界面。
      intro.classList.add('settling');
      setTimeout(function () { intro.classList.add('hide'); }, 400);
      setTimeout(reveal, 850);
    } else {
      intro.classList.add('quick-exit', 'hide');
      stopPainting();
      document.body.classList.remove('intro-handoff');
      var sceneScroll = document.querySelector('.scene-scroll');
      if (sceneScroll) sceneScroll.style.opacity = '';
      reveal();
    }
    setTimeout(function () {
      stopPainting();
      intro.remove();
      document.body.classList.remove('intro-handoff');
      startVisibleChapterVideo();
      if (typeof window.__scrollIntro === 'function') window.__scrollIntro();
      var current = document.querySelector('.nav-btn.active');
      if (current && restoreFocus) current.focus({ preventScroll: true });
    }, seamless ? 320 : natural ? 1900 : 450);
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (vid) vid.pause();
    stopPainting();
    intro.remove();
    document.body.classList.remove('intro-playing');
    return;
  }
  document.addEventListener('keydown', onKey);
  intro.addEventListener('click', function () { finish(false); });
  if (vid) {
    vid.addEventListener('ended', function () { finish(true); });
    vid.addEventListener('error', function () { finish(false); });
    var source = vid.querySelector('source');
    if (source) source.addEventListener('error', function () { finish(false); });
    vid.addEventListener('timeupdate', function () {
      if (!finished && vid.currentTime >= 4.6 && intro.classList.contains('intro-composed')) beginHandoff();
      if (!finished && vid.currentTime >= 7.04) finish(true);
    });
    var play = vid.play();
    if (play && play.catch) play.catch(function () { finish(false); });
  } else { finish(false); }
  if (snd && vid) {
    snd.addEventListener('click', function (e) {
      e.stopPropagation();
      vid.muted = !vid.muted;
      snd.textContent = vid.muted ? '声音：关' : '声音：开';
      snd.setAttribute('aria-pressed', String(!vid.muted));
      snd.setAttribute('aria-label', vid.muted ? '开启开场声音' : '关闭开场声音');
    });
  }
}

// ============ 视频播放器辅助 ============

function listChapterVideos(chapterId) {
  var chapter = find(D.chapters, chapterId);
  if (chapter && chapter.videos) return chapter.videos.map(function (v) { return v.src; });
  return [];

}

function videoPlayerBlock(chapterId, mainId) {
  var urls = listChapterVideos(chapterId);
  if (!urls.length) return '';
  var items = urls.map(function (u, idx) {
    var clip = find(D.chapters, chapterId).videos[idx];
    return '<div class="vseg" data-vidx="' + idx + '" data-src="' + u + '" data-poster="' + clip.poster + '">' +
      '<img src="' + clip.poster + '" alt="' + clip.caption + '" loading="lazy" decoding="async">' +
      '<span class="vseg-label">' + (idx + 1) + '/' + urls.length + ' · ' + find(D.chapters, chapterId).videos[idx].caption + '</span>' +
      '</div>';
  }).join('');
  return '<div class="vplayer-wrap">' +
    '<div class="vplayer" id="' + (mainId || ('vp-' + chapterId)) + '"></div>' +
    '<div class="vthumbs" data-act="vthumbs">' + items + '</div>' +
    '</div>';
}

function chapterVideoHtml(chapterId, title) {
  var urls = listChapterVideos(chapterId);
  if (!urls.length) return '';
  return '<div class="card chapter-video">' +
    '<h3>' + (title || '分镜视频') + ' <span class="vcount">' + urls.length + ' 段</span></h3>' +
    videoPlayerBlock(chapterId) +
    '<p class="muted">进入本幕即播放，播完自动接续。默认静音，可在播放器中开启声音；点击缩略图切换片段。素材为 AI 动画分镜。</p>' +
    '</div>';
}

/* 跳到指定幕的章节页 */
function chapterJump(i, focusVideo) {
  var gi = Math.max(0, Math.min(D.chapters.length - 1, +i || 0));
  closeModal();
  if (focusVideo) state.chapterMode = 'video';
  state.chapter = gi; renderChapters();
  if (location.hash === '#chapters') showSection('chapters'); else location.hash = 'chapters';
  // 先滚顶，保证下一次滚动能定位准
  window.scrollTo(0, 0);
  // 等 DOM 渲染稳定（rAF 一帧就够）
  if (focusVideo) {
    requestAnimationFrame(function () {
      var card = document.querySelector('.chapter-video');
      if (!card) return;
      // 直接滚到视频卡顶，不用 smooth（用户要的是"一跳到位"）
      card.scrollIntoView({ behavior: 'auto', block: 'nearest' });
      // 滚到位立即点第一个缩略图触发播放
      var firstSeg = card.querySelector('.vseg[data-vidx="0"]');
      if (firstSeg) firstSeg.click();
    });
  }
}

/* 点击手卷某个板块 → 跳到章节页该幕视频区并直接开始播 */
function playChapterVideoAndJump(i) {
  var idx = Math.max(0, Math.min(D.chapters.length - 1, +i || 0));
  chapterJump(idx, true);
}

/* 点击手卷某个板块 → 直接弹出该幕视频播放器 */
function chapterVideoModal(i) {
  var idx = Math.max(0, Math.min(D.chapters.length - 1, +i || 0));
  var ch = D.chapters[idx];
  var urls = listChapterVideos(ch.id);
  if (!urls.length) { chapterJump(idx); return; }
  openModal(
    '<h3>幕' + ch.no + ' · ' + ch.name +
    ' <span class="vcount">' + urls.length + ' 段</span></h3>' +
    '<p class="muted" style="margin:0 0 10px">' + (ch.fuMotif || '') +
    '　·　点击下方缩略图切换片段，播完自动连播。</p>' +
    videoPlayerBlock(ch.id, 'vp-modal') +
    '<div class="modal-actions">' +
    '<button class="btn" data-act="gotoChapter" data-i="' + idx + '">阅读完整章节 →</button>' +
    '</div>'
  );
  bindChapterVideos();
  var first = modalBody.querySelector('.vthumbs .vseg');
  if (first) first.click();
}

function bindChapterVideos() {
  // 多段播放器：点缩略图切换播放源 + 自动连播
  document.querySelectorAll('.vthumbs .vseg').forEach(function (seg) {
    if (seg.dataset.bound) return;
    seg.dataset.bound = '1';
    seg.addEventListener('click', function () {
      var wrap = seg.closest('.vplayer-wrap');
      var vplayer = wrap.querySelector('.vplayer');
      var src = seg.getAttribute('data-src');
      pauseVideos(vplayer);
      // 渲染主 video（首次 / 切换）
      vplayer.innerHTML = '<video controls playsinline autoplay muted preload="auto" poster="' + seg.getAttribute('data-poster') + '">' +
        '<source src="' + src + '" type="video/mp4"></video>';
      vplayer.classList.add('has-video');
      vplayer.querySelector('video').play().catch(function () {});
      // 高亮
      wrap.querySelectorAll('.vseg').forEach(function (x) { x.classList.remove('active'); });
      seg.classList.add('active');
      // 自动连播：当前段播完 → 下一段
      vplayer.querySelector('video').addEventListener('ended', function () {
        var next = seg.nextElementSibling;
        if (!next) return;
        next.click();
      });
    });
  });
}

function startVisibleChapterVideo() {
  var section = document.getElementById('chapters');
  if (!section.classList.contains('active') || state.chapterMode !== 'video' || document.getElementById('siteIntro') || !overlay.classList.contains('hidden')) return;
  var player = section.querySelector('.vplayer video');
  if (player) {
    player.play().catch(function () {});
  } else {
    var first = section.querySelector('.vthumbs .vseg');
    if (first) first.click();
  }
}

/* ---------------- 分区渲染 ---------------- */
function workOverviewHtml() {
  var w = D.work;
  var stats = [
    [D.chapters.length, '叙事幕'], [D.allusions.length, '典故卡'], [D.characters.length, '人物卡'],
    [D.relations.edges.length, '关系边'], [D.versions.pedigree.length, '摹本节点'], [D.painter.terms.length, '术语条目']
  ].map(function (s) { return '<div class="stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>'; }).join('');

  var sizes = w.sizes.map(function (s) { return '<p style="margin:2px 0">· ' + s.value + ' <span class="badge warn">' + s.status + '</span></p>'; }).join('');
  var notices = w.notices.map(function (n) { return '<div class="notice">' + n + '</div>'; }).join('');
  var quick = [['chapters', '五幕章节'], ['characters', '人物形象'], ['relations', '人物关系'], ['fuwen', '赋文'], ['allusions', '典故库'], ['versions', '版本流传']]
    .map(function (q) { return '<button class="chip" data-act="nav" data-target="' + q[0] + '">' + q[1] + '</button>'; }).join('');

  return '<h2 class="atlas-heading">作品总览</h2>' +
    '<div class="hook">' + w.hook + '</div>' +
    '<div class="stats">' + stats + '</div>' +
    '<div class="card"><h3>作品底账</h3><table class="kv">' +
    '<tr><th>作品编号</th><td>' + w.id + ' · ' + w.code + '</td></tr>' +
    '<tr><th>作者</th><td>' + w.author + '（' + w.authorId + '）</td></tr>' +
    '<tr><th>年代</th><td>' + w.dynasty + '</td></tr>' +
    '<tr><th>题材</th><td>' + w.genre + ' ｜ 一级分类：' + w.category + ' ｜ 次要标签：' + w.subTags.join('、') + '</td></tr>' +
    '<tr><th>材质形制</th><td>' + w.material + '，' + w.form + '</td></tr>' +
    '<tr><th>尺寸</th><td>' + sizes + '</td></tr>' +
    '<tr><th>现藏</th><td>' + w.museum + '（' + w.museumId + ' · ' + w.region + '）</td></tr>' +
    '<tr><th>分类路径</th><td>' + w.path + '</td></tr>' +
    '<tr><th>可信度</th><td>' + badge(w.credibility) + '</td></tr>' +
    '</table></div>' +
    '<div class="card"><h3>版本与摹本说明</h3><p style="margin:0 0 8px">' + w.versionNote + '</p>' +
    '<p class="muted" style="margin:0 0 8px"><b>鉴藏与流传：</b>' + w.provenance + '</p>' +
    '<p class="muted" style="margin:0"><b>著录文献：</b>' + w.catalogue + '</p></div>' +
    notices +
    '<div class="card"><h3>快捷入口</h3><div class="chips" style="margin:0">' + quick + '</div></div>' +
    '<p class="muted">数据来源：' + w.sources + '</p>';
}

function renderHome() {
  var portals = [
    ['chapters', '循卷', '五幕长卷', '洛水初遇，至乘龙归去'],
    ['characters', '识人', '人物形象', '隔水相望，照见众生'],
    ['relations', '观系', '人物关系', '一线牵引，图赋互证'],
    ['fuwen', '听赋', '赋文赏析', '循曹植笔意，读洛水之思'],
    ['allusions', '寻典', '典故拾遗', '十五则旧事，藏于画间'],
    ['versions', '溯源', '版本流传', '一画多本，千年递藏']
  ];
  document.getElementById('homeBody').innerHTML =
    '<div class="scene-inscription"><span>洛水烟波</span><span>丹青入梦</span><i>一卷之间 · 与古人相逢</i></div>' +
    '<div class="scene-scroll">' + buildLongscroll() + '</div>' +
    '<div class="scene-portals">' + portals.map(function (item, i) {
      return '<button class="scene-portal portal-' + i + '" data-act="nav" data-target="' + item[0] + '">' +
        '<span class="portal-seal">' + item[1] + '</span><span class="portal-copy"><b>' + item[2] + '</b><small>' + item[3] + '</small></span></button>';
    }).join('') + '</div>' +
    '<div class="scene-colophon"><div><button data-act="workInfo">作品小识</button>　<button data-act="painterWork" data-id="luoshen">原画全卷</button></div><span>宋摹本局部 · 五幕叙事导览</span></div>';
  bindLongscroll();
}

function fuSpan(u, litTags) {
  var tags = u.chapterTag.split('→');
  var lit = litTags ? tags.some(function (t) { return t === litTags; }) : false;
  var has = (u.allusionIds || []).length + (u.edgeIds || []).length > 0;
  return '<span class="fu-unit ' + (lit ? 'lit ' : (litTags ? 'dim ' : '')) + (has ? 'haslink' : '') +
    '" data-act="unit" data-id="' + u.id + '" title="' + u.id + '">' + u.text + '</span>';
}

function renderChapters() {
  pauseVideos(document.getElementById('chaptersBody'));
  var ch = D.chapters[state.chapter];
  var mode = state.chapterMode;
  var rail = D.chapters.map(function (c, i) {
    return '<button class="chapter-stop' + (state.chapter === i ? ' active' : '') + '" data-act="chapter" data-i="' + i + '"><span>' + CN_NUM[i] + '</span><b>' + c.name + '</b></button>';
  }).join('');
  var modes = [['painting', '观画'], ['fuwen', '赋文'], ['video', '分镜'], ['allusions', '典故'], ['characters', '人物']];
  var tabs = modes.map(function (m) {
    return '<button role="tab" aria-selected="' + (mode === m[0]) + '" class="' + (mode === m[0] ? 'active' : '') + '" data-act="chapterMode" data-id="' + m[0] + '">' + m[1] + '</button>';
  }).join('');
  var panos = (ch.panos || []).map(function (p) {
    return '<figure class="pano-item" data-act="zoom" data-src="' + p.src + '" data-cap="' + p.cap + '"><img src="' + p.src + '" alt="' + p.cap + '" loading="lazy"><figcaption>' + p.cap + '</figcaption></figure>';
  }).join('');
  var allusions = ch.allusionIds.map(function (id) {
    var a = find(D.allusions, id);
    return '<button class="scene-text-entry" data-act="allu" data-id="' + id + '"><b>' + (a ? a.title : id) + '</b><span>' + (a ? a.fuQuote : '') + '</span></button>';
  }).join('');
  var characters = (ch.characters || []).map(function (id) {
    var c = find(D.characters, id);
    return '<button class="scene-person-entry" data-act="char" data-id="' + id + '">' + (c && c.imgs ? '<img src="' + c.imgs[0] + '" alt="' + c.name + '形象设定">' : '<span class="person-mark">' + charName(id).slice(0, 1) + '</span>') + '<b>' + charName(id) + '</b></button>';
  }).join('');
  function pane(id, html) { return '<div class="chapter-pane' + (mode === id ? ' active' : '') + '" data-pane="' + id + '">' + html + '</div>'; }
  document.getElementById('chaptersBody').innerHTML =
    '<div class="chapter-rail" aria-label="选择章节">' + rail + '</div>' +
    '<div class="chapter-composition"><div class="chapter-heading"><span class="chapter-eyebrow">第' + CN_NUM[state.chapter] + '幕 · ' + ch.mood + '</span><h3 class="chapter-title">' + ch.name + '</h3><p>“' + ch.fuMotif + '”</p></div>' +
    '<div class="chapter-modes" role="tablist" aria-label="本幕内容">' + tabs + '</div>' +
    '<div class="chapter-panes">' +
    pane('painting', '<figure class="chapter-painting"><svg role="img" aria-label="' + ch.paintingCaption + '" viewBox="' + (5658 * ch.paintingRange[0]) + ' 0 ' + (5658 * (ch.paintingRange[1] - ch.paintingRange[0])) + ' 540"><image href="img/luoshen-gugong.jpg" width="5658" height="540"/></svg><figcaption>宋摹本 · ' + ch.paintingCaption + '</figcaption></figure><div class="pano-grid">' + panos + '</div><p class="muted">下方场景设定为 AI 辅助生成，非文物原貌；点击可放大。</p>') +
    pane('fuwen', '<div class="fu-block">' + D.fuwen.units.map(function (u) { return fuSpan(u, '幕' + ch.no); }).join('') + '</div><p class="muted">金色点亮句属于当前幕，点击查看典故与关系。</p>') +
    pane('video', chapterVideoHtml(ch.id, '分镜 · ' + ch.name)) +
    pane('allusions', '<div class="scene-text-list">' + allusions + '</div>') +
    pane('characters', '<div class="scene-person-list">' + characters + '</div>') +
    '</div></div><aside class="chapter-guide"><span class="scene-kicker">画中意</span><p>' + ch.guideText + '</p><details><summary>画面与叙事</summary><p>' + ch.sceneDesc + '</p></details><small>导赏初稿 · 待专业审校</small></aside>';
  bindChapterVideos();
  startVisibleChapterVideo();
}

function renderCharacters() {
  document.querySelector('#characters .sec-sub').textContent = D.characters.length + ' 条人物、灵兽与器物图鉴 · ' + D.characters.filter(function (c) { return c.imgs && c.imgs.length; }).length + ' 条配图 · 选择画像查看分析与来源说明';
  var box = document.getElementById('charactersBody');
  var groups = ['全部'].concat(D.characters.map(function (c) { return c.group; })
    .filter(function (g, i, arr) { return arr.indexOf(g) === i; }));
  var counts = {};
  D.characters.forEach(function (c) { counts[c.group] = (counts[c.group] || 0) + 1; });

  var btns = groups.map(function (g) {
    var label = g === '全部' ? '全部 ' + D.characters.length : g + ' ' + (counts[g] || 0);
    return '<button class="' + (state.charFilter === g ? 'active' : '') + '" data-act="filter" data-id="' + g + '">' + label + '</button>';
  }).join('');

  var list = D.characters.filter(function (c) { return state.charFilter === '全部' || c.group === state.charFilter; })
    .map(function (c) {
      return '<div class="char-card' + (c.imgs ? ' has-img' : '') + (c.imageCredit ? ' generated-image' : '') + '" role="button" tabindex="0" data-type="' + c.type + '" data-act="char" data-id="' + c.id + '">' +
        (c.imgs ? '<div class="cimg"><img src="' + c.imgs[0] + '" alt="' + c.name + ' 形象设定示意" style="object-position:' + (c.imagePosition || '50% 18%') + ';object-fit:' + (c.imageFit || (c.type === 'prop' ? 'contain' : 'cover')) + '" loading="lazy"></div>' : '') +
        '<div class="cname">' + c.name + ' ' + badge(c.credibility) + '</div>' +
        '<div class="cgroup">' + c.group + ' · 首现 ' + c.firstChapter + '</div>' +
        '<div class="cvisual">' + c.visual + '</div></div>';
    }).join('');

  box.innerHTML = '<div class="filters">' + btns + '</div>' +
    '<div class="grid grid-3">' + list + '</div>' +
    '<p class="muted">选择人物，查看形象分析与相关典故。画像为 AI 辅助形象设定，原型局部见人物详情。</p>';
}

function renderRelations() {
  var box = document.getElementById('relationsBody');
  document.querySelector('#relations .sec-sub').textContent = D.relations.edges.length +
    ' 条关系边 · 四图层切换 · 悬停聚焦关系网络 · 点击节点看人物卡、点线看赋文依据';
  var counts = {};
  D.relations.edges.forEach(function (e) { counts[e.layer] = (counts[e.layer] || 0) + 1; });
  var btn = function (id, label, n) {
    return '<button class="chip' + (id === 'all' ? ' red' : '') + '" data-act="layer" data-id="' + id + '">' + label + (n !== undefined ? ' ' + n : '') + '</button>';
  };
  var legend = Object.keys(D.relations.layers).map(function (k) {
    return '<span><span class="sw" style="background:' + D.relations.layers[k].color + '"></span>' + D.relations.layers[k].name + '</span>';
  }).join('') + '<span>虚线 = 文史／争议边</span>';

  box.innerHTML =
    '<div class="filters">' + btn('all', '全部', D.relations.edges.length) +
    btn('narrative', '叙事层', counts.narrative || 0) + btn('deity', '仪仗层', counts.deity || 0) +
    btn('allusion', '典故层', counts.allusion || 0) + btn('history', '文史层', counts.history || 0) + '</div>' +
    '<div class="legend">' + legend + '</div>' +
    '<div id="graphBox"></div>' +
    '<p class="muted">悬停节点可聚焦其关系网络；点节点 → 人物卡预览；点边 → 关系名 + 赋文依据 + 幕次。E25 感甄说为争议边（红色虚线），两说并存。</p>';

  state.graphApi = Graph.render(document.getElementById('graphBox'), {
    characters: D.characters,
    relations: D.relations,
    callbacks: {
      onNode: function (id, nd) {
        if (id.indexOf('CH-') === 0) characterModal(id);
        else if (nd && nd.kind === 'painter') painterIntroModal();
        else nodeModal(nd || { name: id, note: '' });
      },
      onEdge: edgeModal
    }
  });
}

function painterIntroModal() {
  var p = D.painter;
  openModal('<h3>' + p.name + '（' + p.dates + '）</h3>' +
    '<p class="muted">' + p.courtesy + ' ｜ ' + p.hometown + ' ｜ ' + p.identity + ' ｜ ' + p.sanjue.join('·') + '</p>' +
    '<div class="quote">' + p.bio[0] + '</div>' +
    '<p class="muted">详见「画家技法」分区。</p>');
}

function renderFuwen() {
  var box = document.getElementById('fuwenBody');
  var segs = Object.keys(D.fuwen.segTitles);
  var html = '';
  segs.forEach(function (s) {
    var units = D.fuwen.units.filter(function (u) { return u.seg === s; })
      .map(function (u) { return fuSpan(u, null); }).join('');
    html += '<div class="seg-head">' + s + ' · ' + D.fuwen.segTitles[s] + '</div>' +
      '<div class="fu-block">' + units + '</div>';
  });
  html += '<div class="notice">点亮说明：句底金色高亮 = 有挂载（典故卡／关系边）；在各幕章节页中，属于当前幕的句子会整体点亮。' +
    '引文底本《文选》通行本；异文从通行本不改字。</div>';
  html += '<div class="card"><h3>术语表（' + D.painter.terms.length + ' 条）</h3><div class="term-grid">' +
    D.painter.terms.map(function (t, i) {
      return '<div class="term-item" data-act="term" data-i="' + i + '"><b>' + t.term + '</b><br><span class="muted">' + t.def + '</span></div>';
    }).join('') + '</div></div>';
  box.innerHTML = html;
}

function renderAllusions() {
  var box = document.getElementById('allusionsBody');
  document.querySelector('#allusions .sec-sub').textContent = D.allusions.length + ' 则典故 · 图文对读 · 选择一则查看原句、释义与配图';
  var list = D.allusions.map(function (a) {
    var cover = (a.images || [])[0];
    return '<div class="allu-card" role="button" tabindex="0" data-act="allu" data-id="' + a.id + '">' +
      (cover ? '<figure class="allusion-cover"><img src="' + cover.src + '" alt="' + cover.caption + '" loading="lazy"><figcaption>AI 意象配图</figcaption></figure>' : '') +
      '<div class="allusion-copy"><div class="aid">' + a.id + ' · ' + a.chapter + '</div>' +
      '<div class="atitle">' + a.title + '</div>' +
      '<div class="aquote">' + a.fuQuote.slice(0, 42) + (a.fuQuote.length > 42 ? '…' : '') + '</div>' +
      '<div class="allusion-confidence">' + badge(a.credibility) + '</div></div></div>';
  }).join('');
  box.innerHTML = '<div class="allusions-grid">' + list + '</div>' +
    '<p class="muted">以卡表为准收录 15 则，C01 为序段用典。配图为 AI 文学意象，与宋摹本原图分别标示。</p>';
}

function painterWorkModal(id) {
  var w = find(D.painter.works, id);
  if (!w) return;
  openModal('<div class="painter-work-detail"><span class="painter-eyebrow">传世画卷 · 细读</span><h3>《' + w.title + '》</h3>' +
    '<p class="muted">' + w.version + '　｜　' + w.collection + '</p>' +
    '<p class="painter-scroll-tip">从右侧卷首向左展卷 · 按住画面拖动，或使用下方横轴 · 聚焦画面后可用方向键</p>' +
    '<div class="painter-work-scroll" tabindex="0" role="region" aria-label="' + w.title + '横向画卷"><img src="' + w.src + '" alt="' + w.title + ' · ' + w.version + '完整图像" draggable="false"></div>' +
    '<p>' + w.description + '</p><div class="anec"><h4>看画提示</h4><p>' + w.lookFor + '</p></div>' +
    '<p class="painter-attribution">' + w.attribution + '</p>' +
    '<div class="painter-source-links"><a class="painter-museum-link" href="' + w.museumUrl + '" target="_blank" rel="noopener noreferrer">馆藏资料 ↗</a>' +
    (w.imageSourceUrl ? '<a href="' + w.imageSourceUrl + '" target="_blank" rel="noopener noreferrer">图片出处 ↗</a>' : '') + '</div>' +
    '<p class="painter-image-credit">图像：' + w.imageSource + '</p></div>');
  var frame = modalBody.querySelector('.painter-work-scroll');
  var img = frame.querySelector('img');
  function toStart() { frame.scrollLeft = frame.scrollWidth - frame.clientWidth; }
  if (img.complete) toStart(); else img.addEventListener('load', toStart, { once: true });
  var origin;
  frame.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    origin = { x: e.clientX, scroll: frame.scrollLeft };
    frame.setPointerCapture(e.pointerId); frame.classList.add('dragging'); frame.focus();
  });
  frame.addEventListener('pointermove', function (e) { if (origin) frame.scrollLeft = origin.scroll + origin.x - e.clientX; });
  function release() { origin = null; frame.classList.remove('dragging'); }
  frame.addEventListener('pointerup', release);
  frame.addEventListener('pointercancel', release);
  frame.addEventListener('lostpointercapture', release);
}

function renderPainter() {
  var p = D.painter;
  var box = document.getElementById('painterBody');
  var bio = p.bio.map(function (t) { return '<p style="text-indent:2em;margin:8px 0">' + t + '</p>'; }).join('');
  var anec = p.anecdotes.map(function (a) {
    return '<div class="anec"><h4>' + a.title + '</h4><p>' + a.text + '</p></div>';
  }).join('');
  var rep = p.reputation.map(function (r) {
    return '<div class="rep"><div class="q">“' + r.quote + '”</div><div class="w">—— ' + r.who + ' ｜ ' + r.note + '</div></div>';
  }).join('');
  var th = p.theories.map(function (t) { return '<div class="anec"><h4>' + t.term + '</h4><p>' + t.def + '</p></div>'; }).join('');
  var tech = p.techniques.map(function (t) { return '<div class="anec" style="border-left-color:var(--green)"><h4>' + t.name + '</h4><p>' + t.desc + '</p></div>'; }).join('');
  var works = p.works.map(function (w, i) {
    return '<button type="button" class="painter-work-card" data-act="painterWork" data-id="' + w.id + '" aria-label="展开' + w.title + '画卷">' +
      '<span class="painter-work-art"><img src="' + w.src + '" alt="' + w.title + ' · 局部预览" loading="lazy" style="object-position:' + w.position + ' center"><span>展开画卷 ↗</span></span>' +
      '<span class="painter-work-title"><small>0' + (i + 1) + '</small>《' + w.title + '》</span>' +
      '<span class="painter-work-theme">' + w.theme + '</span><span class="painter-work-meta">' + w.version + '<br>' + w.collection + '</span></button>';
  }).join('');
  var examples = p.techniqueExamples.map(function (t, i) {
    return '<article class="painter-technique"><button type="button" class="painter-tech-art" data-act="painterWork" data-id="' + t.workId + '" aria-label="在完整画卷中观察' + t.term + '">' +
      '<img src="' + t.src + '" alt="' + t.caption + '" loading="lazy" style="object-position:' + t.position + '"></button>' +
      '<span class="painter-eyebrow">0' + (i + 1) + ' / ' + t.term + '</span><h4>' + t.title + '</h4><p>' + t.description + '</p><small>' + t.caption + '</small></article>';
  }).join('');

  box.innerHTML =
    '<svg class="painter-filter-defs" width="0" height="0" aria-hidden="true"><defs><filter id="painter-ink" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 .19 0 0 0 0 .13 0 0 0 0 .08 -.2126 -.7152 -.0722 0 1"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs></svg>' +
    '<div class="painter-profile"><figure class="painter-portrait"><img src="' + p.portrait.src + '" alt="' + p.portrait.caption + '"><figcaption>' + p.portrait.caption + '<a href="' + p.portrait.sourceUrl + '" target="_blank" rel="noopener noreferrer">画像出处 ↗</a></figcaption></figure>' +
    '<div class="painter-profile-copy"><span class="painter-eyebrow">东晋 · 人物画</span><h3>' + p.name + '</h3><p class="painter-dates">' + p.courtesy + '　／　' + p.dates + '</p>' +
    '<p class="painter-intro">' + p.intro + '</p><p class="painter-birthplace">' + p.hometown + '　·　' + p.identity + '</p>' +
    '<div class="painter-seals">' + p.sanjue.map(function (s) { return '<span>' + s + '</span>'; }).join('') + '</div>' +
    '<p class="painter-portrait-note">' + p.portrait.note + '</p></div></div>' +
    '<div class="painter-gallery-heading"><h3>传世画卷</h3><p>三卷对读，循迹识人 · 点击局部展开长卷</p></div><div class="painter-works">' + works + '</div>' +
    '<p class="painter-attribution">以下通过传世摹本理解顾恺之的绘画传统；作品归属与年代见各卷馆藏资料。</p>' +
    '<div class="painter-gallery-heading"><h3>从画中看技法</h3><p>衣纹、目光与山水，都可以细读</p></div><div class="painter-techniques">' + examples + '</div>' +
    '<div class="card"><h3>小传</h3>' + bio + '</div>' +
    '<div class="grid grid-2"><div class="card"><h3>三绝轶事</h3>' + anec + '</div>' +
    '<div><div class="card"><h3>画论主张</h3>' + th + '</div>' +
    '<div class="card"><h3>技法样本</h3>' + tech + '</div></div></div>' +
    '<div class="card"><h3>千年评价起伏</h3>' + rep + '</div>' +
    '<p class="muted">来源：' + p.source + '</p>';
}

function renderVersions() {
  var box = document.getElementById('versionsBody');
  var ped = D.versions.pedigree.map(function (v) {
    return '<div class="card" style="margin-bottom:10px"><h3 style="font-size:16px">' + v.id + ' · ' + v.name + ' ' + badge(v.credibility) + '</h3>' +
      '<p style="margin:0"><b>现藏：</b>' + v.location + ' ｜ <b>断代：</b>' + v.date + '</p>' +
      '<p style="margin:4px 0"><b>辨识特征：</b>' + v.feature + '</p>' +
      (v.chain.length ? '<p class="muted" style="margin:0"><b>递藏链：</b>' + v.chain.join(' → ') + '</p>' : '') +
      (v.note ? '<p class="muted" style="margin:4px 0 0">注：' + v.note + '</p>' : '') + '</div>';
  }).join('');
  var tl = '<ul class="timeline">' + D.versions.timeline.map(function (t) {
    return '<li><span class="ty">' + t.year + '</span> —— ' + t.event +
      ' <span class="badge ' + (t.credibility === '高' ? 'high' : 'mid') + '">' + t.credibility + '</span>' +
      (t.note ? '<br><span class="muted">' + t.note + '</span>' : '') + '</li>';
  }).join('') + '</ul>';
  var stories = '<div class="grid grid-2">' + D.versions.stories.map(function (s) {
    return '<div class="story-card" data-act="story" data-id="' + s.id + '">' +
      '<div class="stitle">' + s.id + ' · ' + s.title + ' ' + badge(s.credibility) + '</div>' +
      '<div>' + s.text.slice(0, 60) + '…</div>' +
      '<div class="smeta">' + s.type + ' ｜ ' + s.time + ' ｜ ' + s.place + '</div></div>';
  }).join('') + '</div>';

  box.innerHTML =
    '<div class="card"><h3>摹本谱系 · ' + D.versions.pedigree.length + ' 节点</h3>' +
    '<p class="muted" style="margin:0 0 10px">底本已佚，现存约九至十件摹本（版本总数有三四种口径，以“多值＋置信度”承载）——故事 S03。</p>' + ped + '</div>' +
    '<div class="card"><h3>递藏时间轴</h3>' + tl + '</div>' +
    '<div class="card"><h3>流传故事</h3>' + stories + '</div>';
}

function renderAbout() {
  var items = [
    ['作品表述', '本站所示《洛神赋图》均为传世宋摹本（传东晋顾恺之作），非原作真迹；顾恺之真迹无存。'],
    ['学术分歧', '凡断代、作者归属、“感甄说”等存在分歧处，一律两说并列并附出处，不给唯一结论。'],
    ['尺寸与年代', '底账尺寸（纵 27.1 厘米、横 572.8 厘米等）为【待馆方核定】项，采用多值并列。'],
    ['图片', '首页为《洛神赋图》宋摹本局部按五幕重排的叙事导览，并非原卷原序；可通过“原画全卷”查看未经重排的全貌（北京故宫博物院藏；来源：项目资料包）。人物卡的「形象设定示意」与各幕「场景设定」图集为 AI 辅助生成的设定图，非文物原貌；「画中原型」小图为宋摹本局部。正式上线前按馆藏授权矩阵逐张核对并标注来源。'],
    ['AI 板块', '为占位入口，未实装；后续实装时所有生成内容将带显著标识与“非文物原貌”提示。'],
    ['内容版本', '文案标注“初稿”者待专业审校后定稿；数据底稿与工作流见项目 README（附录 A–J）。']
  ];
  document.getElementById('aboutBody').innerHTML =
    '<div class="card"><h3>合规与学术声明</h3>' +
    items.map(function (x) { return '<div class="anec"><h4>' + x[0] + '</h4><p>' + x[1] + '</p></div>'; }).join('') + '</div>' +
    '<div class="card"><h3>数据来源</h3><p style="margin:0">桌面资料包《项目1：丹青活起来》：总策划架构方案、六表补齐资料库、A001 洛神赋图设计说明书、典故卡表、洛神赋朗读文本、画家小传。</p></div>' +
    '<div class="card"><h3>技术说明</h3><p style="margin:0">纯静态站点（HTML + CSS + 原生 JS），数据驱动：内容全部由 <code>data/*.json</code> 渲染，可复制到 A002–A005。本地预览：<code>python -m http.server 8080</code>。</p></div>';
}

/* ---------------- 路由 ---------------- */
function showSection(id) {
  if (SECTIONS.indexOf(id) < 0) id = 'home';
  document.body.classList.toggle('is-home', id === 'home');
  document.body.dataset.section = id;
  document.querySelectorAll('.section').forEach(function (s) {
    if (s.id !== id) pauseVideos(s);
    s.classList.toggle('active', s.id === id);
  });
  document.querySelectorAll('.nav-btn').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-target') === id);
    b.setAttribute('aria-current', b.getAttribute('data-target') === id ? 'page' : 'false');
  });
  window.scrollTo(0, 0);
  if (id === 'chapters') startVisibleChapterVideo();
  if (id === 'home' && typeof window.__scrollIntro === 'function') {
    setTimeout(window.__scrollIntro, 260);
  }
}

/* ---------------- 事件委托 ---------------- */
document.body.addEventListener('click', function (e) {
  var t = e.target.closest('[data-act]');
  if (!t) return;
  var act = t.getAttribute('data-act');
  var id = t.getAttribute('data-id');
  if (act === 'char') characterModal(id);
  else if (act === 'allu') allusionModal(id);
  else if (act === 'painterWork') painterWorkModal(id);
  else if (act === 'edge') edgeModal(id);
  else if (act === 'term') termModal(+t.getAttribute('data-i'));
  else if (act === 'story') storyModal(id);
  else if (act === 'unit') fuUnitModal(id);
  else if (act === 'zoom') {
    var cap = t.getAttribute('data-cap');
    openModal('<h3>' + cap + '</h3><img class="zoom-img" src="' + t.getAttribute('data-src') + '" alt="' + cap + '">' +
      '<p class="muted">AI 场景设定示意（非文物原貌），用于情节对照，不作为文物复原依据。</p>');
  }
  else if (act === 'workInfo') { openModal(workOverviewHtml()); }
  else if (act === 'chapterMode') { pauseVideos(document.getElementById('chaptersBody')); state.chapterMode = id; renderChapters(); }
  else if (act === 'enterAtlas') {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('homeBody').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }
  else if (act === 'nav') { location.hash = t.getAttribute('data-target'); }
  else if (act === 'playChapterVideo') { playChapterVideoAndJump(t.getAttribute('data-i')); }
  else if (act === 'gotoChapter') { chapterJump(t.getAttribute('data-i')); }
  else if (act === 'paintInfo') { paintInfoModal(); }
  else if (act === 'filter') { state.charFilter = id; renderCharacters(); }
  else if (act === 'layer') {
    if (state.graphApi) state.graphApi.setLayers(id);
    t.parentNode.querySelectorAll('[data-act="layer"]').forEach(function (button) { button.classList.toggle('active', button === t); });
  }
  else if (act === 'chapter') {
    var i = +t.getAttribute('data-i');
    if (i >= 0 && i < D.chapters.length) { state.chapter = i; renderChapters(); window.scrollTo(0, 0); }
  }
});
document.getElementById('nav').addEventListener('click', function (e) {
  var b = e.target.closest('.nav-btn');
  if (b) location.hash = b.getAttribute('data-target');
});
window.addEventListener('hashchange', function () {
  showSection(location.hash.replace('#', ''));
});

/* ---------------- 启动 ---------------- */
(function boot() {
  bindSiteIntro();
  var files = ['work', 'chapters', 'characters', 'relations', 'allusions', 'fuwen', 'versions', 'painter'];
  Promise.all(files.map(function (f) {
    return fetch('../data/' + f + '.json?v=9').then(function (r) {
      if (!r.ok) throw new Error(f + ' HTTP ' + r.status);
      return r.json();
    });
  })).then(function (arr) {
    files.forEach(function (f, i) { D[f] = arr[i]; });
    renderHome(); renderChapters(); renderCharacters(); renderRelations();
    renderFuwen(); renderAllusions(); renderPainter(); renderVersions(); renderAbout();
    showSection(location.hash.replace('#', '') || 'home');
  }).catch(function (err) {
    console.error(err);
    document.getElementById('loadBanner').classList.remove('hidden');
  });
})();
