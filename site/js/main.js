/* ============================================================
   main.js —— 数据加载、hash 路由、8 个分区渲染器、弹层系统
   ============================================================ */
'use strict';

var D = {};                 // 全部数据
var state = { chapter: 0, charFilter: '全部', graphApi: null };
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
function openModal(html) {
  modalBody.innerHTML = html;
  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeModal() {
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
  var ai = figs(c.imgs, '形象设定示意（AI 辅助生成）');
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
    ' ｜ 幕次：' + e.chapter + ' ｜ ' + badge(e.credibility) + '</p>' +
    '<div class="quote">' + e.fuQuote + '</div>' +
    (e.note ? '<p class="muted">注：' + e.note + '</p>' : '') +
    '<p class="muted">每条关系边均可回溯至赋文原文；存疑与争议一律两说并列，不给唯一结论。</p>'
  );
}

function allusionModal(id) {
  var a = find(D.allusions, id);
  if (!a) return;
  var figs = (a.figures || []).map(function (f) { return '<span class="chip" style="cursor:default">' + f + '</span>'; }).join('');
  openModal(
    '<h3>' + a.id + ' · ' + a.title + '</h3>' +
    '<p class="muted">所属段落：' + a.chapter + ' ｜ ' + badge(a.credibility) + '</p>' +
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
    '此图约为原卷主要情节段，非全卷；五幕逐句解读见「分区章节」。</p>' +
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
    var left = (i / n * 100).toFixed(4);
    var w = (100 / n).toFixed(4);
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
    '<img id="scrollImg" class="scroll-img" src="img/luoshen-gugong.jpg" draggable="false" decode="async" ' +
    'alt="《洛神赋图》宋摹本全卷（北京故宫博物院藏）">' +
    buildScrollHotspots() +
    '</div>' +
    '<div class="seg tail" data-act="nav" data-target="versions">' +
    '<div class="tail-tag">跋</div>' +
    '<div class="lead-side"><div class="lead-sub">一画多本</div>' +
    '<div class="lead-sub2">约 9—10 件摹本传世</div>' +
    '<span class="lead-go">查看版本与流传 →</span></div></div>' +
    '</div>' +
    '<div class="scroll-shade left"></div><div class="scroll-shade right"></div>' +
    '<div class="scroll-hint"><span>←</span>拖动展卷<span>→</span></div>' +
    '<div class="scroll-intro" id="scrollIntro">' +
    '<video id="scrollIntroVideo" muted playsinline preload="auto" poster="img/luoshen-gugong.jpg">' +
    '<source src="video/home-scroll.mp4" type="video/mp4"></video>' +
    '<span class="intro-tip">卷轴展卷中 · 点击跳过</span>' +
    '<button type="button" class="intro-sound" id="introSound" title="开启/关闭声音">🔇</button>' +
    '</div>' +
    '</div>' +
    '<div class="roller right"><span class="knob top"></span><span class="knob bottom"></span></div></div>' +
    '<div class="scroll-progress"><div class="scroll-dots">' + dots + '</div>' +
    '<div class="scroll-bar"><i id="scrollBarFill"></i></div>' +
    '<span class="scroll-pos" id="scrollPos">卷首</span></div>' +
    '<p class="scroll-note">画心：宋摹本《洛神赋图》（北京故宫博物院藏 · 学习演示用途）。原卷为传统手卷，自右向左展开；本数字长卷已将卷首置于左端，向右拖动即按故事顺序阅读。五幕逐句解读见「分区章节」。</p>';
}

function bindLongscroll() {
  var vp = document.getElementById('scrollViewport');
  var strip = document.getElementById('scrollStrip');
  if (!vp || !strip) return;
  var frame = document.getElementById('scrollFrame');
  var posLabel = document.getElementById('scrollPos');
  var x = 0, minX = 0, dragging = false, moved = false;
  var sx = 0, bx = 0, lx = 0, lt = 0, vel = 0, raf = null;
  var bar = document.getElementById('scrollBarFill');
  var dots = [].slice.call(document.querySelectorAll('.scroll-dots .sdot'));

  function measure() {
    minX = Math.min(0, vp.clientWidth - strip.offsetWidth);
  }
  function clamp(v) { return Math.max(minX, Math.min(0, v)); }
  function targets() { // 5 个位置书签：卷首 0 → 卷尾满行程
    var r = -minX, t = [];
    for (var i = 0; i < dots.length; i++) t.push(r * i / (dots.length - 1));
    return t;
  }
  function apply() {
    strip.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
    if (bar) bar.style.width = (minX < 0 ? (x / minX) * 100 : 0) + '%';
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
    if (!introDone) { finishIntro(false); return; }
    stopAuto();
    dragging = true; moved = false;
    if (frame) frame.classList.add('touched');
    sx = e.clientX; bx = x; lx = e.clientX; lt = performance.now(); vel = 0;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    vp.classList.add('dragging');
    if (vp.setPointerCapture) try { vp.setPointerCapture(e.pointerId); } catch (ex) {}
  });
  vp.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - sx;
    if (Math.abs(dx) > 6) moved = true;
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
  // 拖动后拦截随之而来的 click，避免误触板块跳转；
  // 但如果明确点的是可交互按钮（.hotspot / [data-act]），放行让它正常触发
  strip.addEventListener('click', function (e) {
    if (moved) {
      var t = e.target;
      var isHotspot = t && t.closest('.hotspot');
      var isAct = t && t.closest('[data-act]');
      if (!isHotspot && !isAct) {
        e.stopPropagation();
        e.preventDefault();
      }
      moved = false;
    }
  }, true);
  dots.forEach(function (d) {
    d.addEventListener('click', function () {
      stopAuto();
      if (frame) frame.classList.add('touched');
      measure();
      glideTo(-targets()[+d.getAttribute('data-di')] + 16);
    });
  });
  window.addEventListener('resize', function () {
    stopAuto();
    if (!introDone) finishIntro(false);
    measure(); x = clamp(x); apply();
  });

  // 画心图片：加载完成后重新测量；失败则切换为程序生成的示意画心
  var img = document.getElementById('scrollImg');
  if (img) {
    var onImg = function () {
      measure(); x = clamp(x); apply();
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
  x = 0;
  apply();

  /* 进入首页：先播「卷轴展卷」影像，结束后淡出、露出真实手卷，再自动铺开一段，随后交给手动拖动 */
  var autoRaf = null, autoTimer = null, fallbackTimer = null, introCutTimer = null, autoPending = true;
  var hint = document.querySelector('.scroll-hint');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var intro = document.getElementById('scrollIntro');
  var introVid = document.getElementById('scrollIntroVideo');
  var introSound = document.getElementById('introSound');
  var introDone = false, introStarted = false;

  function resetHint() {
    if (hint) hint.innerHTML = '<span>←</span>拖动展卷<span>→</span>';
  }
  function stopAuto() {
    autoPending = false;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    if (autoRaf) { cancelAnimationFrame(autoRaf); autoRaf = null; }
    resetHint();
  }
  function startIntro() {
    measure();
    var dist = Math.min(560, Math.max(240, -minX * 0.18));
    var to = clamp(-dist);
    if (to > -20) { resetHint(); return; }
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

  /* 结束入场影像：淡出叠层，露出下方真实手卷 */
  function finishIntro(panAfter) {
    if (introDone) return;
    introDone = true;
    if (introCutTimer) { clearTimeout(introCutTimer); introCutTimer = null; }
    if (introVid) { try { introVid.pause(); } catch (e) {} }
    if (intro) {
      intro.classList.add('hide');
      setTimeout(function () { intro.classList.add('gone'); }, 800);
    }
    if (panAfter) startIntro();
  }

  function startIntroVideo() {
    if (!introVid) { finishIntro(true); return; }
    introVid.addEventListener('ended', function () { finishIntro(true); });
    introVid.addEventListener('error', function () { finishIntro(true); });
    // 元数据就绪后按片长设兜底，避免卡帧时永不交接
    introVid.addEventListener('loadedmetadata', function () {
      var d = isFinite(introVid.duration) ? introVid.duration : 0;
      if (d > 0) {
        if (introCutTimer) clearTimeout(introCutTimer);
        introCutTimer = setTimeout(function () { finishIntro(true); }, d * 1000 + 2500);
      }
    });
    if (intro) {
      intro.addEventListener('click', function () { finishIntro(false); });
      if (introSound) {
        // 阻止冒泡，避免点声音按钮被当成"点击画面跳过动画"
        introSound.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        introSound.addEventListener('click', function (e) {
          e.stopPropagation();
          introVid.muted = !introVid.muted;
          introSound.textContent = introVid.muted ? '🔇' : '🔊';
        });
      }
    }
    var p = introVid.play();
    if (p && p.catch) p.catch(function () { finishIntro(true); });
  }

  function panOnce(delay) {
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      autoTimer = null;
      if (reduceMotion) { autoPending = false; return; }
      autoPending = false;
      startIntro();
    }, delay);
  }

  function playIntro() {
    if (!autoPending && introStarted) return;
    var home = document.getElementById('home');
    if (home && !home.classList.contains('active')) return;
    if (reduceMotion) { autoPending = false; finishIntro(false); return; }
    if (!introStarted && intro && introVid) {
      introStarted = true;
      autoPending = false;
      startIntroVideo();
      return;
    }
    autoPending = false;
    panOnce(280);
  }
  window.__scrollIntro = playIntro;

  // 减少动态效果：直接跳过影像，露出静态手卷
  if (reduceMotion) finishIntro(false);
  else fallbackTimer = setTimeout(playIntro, 900);
}

// ============ 视频播放器辅助 ============

function listChapterVideos(chapterId) {
  // 同步枚举 video/{id}/ 目录下所有 mp4（用静态清单，避免 fetch 404）
  var MANIFEST = {
    m1: ['m1-1.mp4','m1-2.mp4','m1-3.mp4','m1-4.mp4'],
    m2: ['m2-1.mp4','m2-2.mp4','m2-3.mp4'],
    m3: ['m3-1.mp4','m3-2.mp4','m3-3.mp4','m3-4.mp4','m3-5.mp4','m3-6.mp4'],
    m4: ['m4-1.mp4','m4-2.mp4','m4-3.mp4','m4-4.mp4','m4-5.mp4','m4-6.mp4'],
    m5: ['m5-1.mp4','m5-2.mp4','m5-3.mp4','m5-4.mp4','m5-5.mp4','m5-6.mp4'],
  };
  var files = MANIFEST[chapterId] || [];
  return files.map(function (f) { return 'video/' + chapterId + '/' + f; });
}

function videoPlayerBlock(chapterId, mainId) {
  var urls = listChapterVideos(chapterId);
  if (!urls.length) return '';
  var items = urls.map(function (u, idx) {
    return '<div class="vseg" data-vidx="' + idx + '">' +
      '<video preload="metadata" playsinline muted>' +
      '<source src="' + u + '" type="video/mp4"></video>' +
      '<span class="vseg-label">' + (idx + 1) + '/' + urls.length + '</span>' +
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
    '<p class="muted">素材源自《洛神赋》AI动画分镜，点击缩略图切换；支持 autoplay / 手动播放。浏览器限制 autoplay 时默认静音，可随时点小喇叭开启声音。</p>' +
    '</div>';
}

/* 跳到指定幕的章节页 */
function chapterJump(i, focusVideo) {
  var gi = Math.max(0, Math.min(D.chapters.length - 1, +i || 0));
  closeModal();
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
      card.scrollIntoView({ behavior: 'auto', block: 'start' });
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
      var src = seg.querySelector('video source').getAttribute('src');
      // 渲染主 video（首次 / 切换）
      vplayer.innerHTML = '<video id="v-main" controls playsinline autoplay preload="auto">' +
        '<source src="' + src + '" type="video/mp4"></video></video>';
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

/* ---------------- 分区渲染 ---------------- */
function renderHome() {
  var w = D.work;
  var stats = [
    [D.chapters.length, '叙事幕'], [D.allusions.length, '典故卡'], [D.characters.length, '人物卡'],
    [D.relations.edges.length, '关系边'], [D.versions.pedigree.length, '摹本节点'], [D.painter.terms.length, '术语条目']
  ].map(function (s) { return '<div class="stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>'; }).join('');

  var sizes = w.sizes.map(function (s) { return '<p style="margin:2px 0">· ' + s.value + ' <span class="badge warn">' + s.status + '</span></p>'; }).join('');
  var notices = w.notices.map(function (n) { return '<div class="notice">' + n + '</div>'; }).join('');
  var quick = [['chapters', '五幕章节'], ['characters', '人物形象'], ['relations', '人物关系'], ['fuwen', '赋文'], ['allusions', '典故库'], ['versions', '版本流传']]
    .map(function (q) { return '<button class="chip" data-act="nav" data-target="' + q[0] + '">' + q[1] + '</button>'; }).join('');

  document.getElementById('homeBody').innerHTML =
    '<div class="hook">' + w.hook + '</div>' +
    '<div class="scroll-section">' + buildLongscroll() + '</div>' +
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
  bindLongscroll();
  bindChapterVideos();
}

function fuSpan(u, litTags) {
  var tags = u.chapterTag.split('→');
  var lit = litTags ? tags.some(function (t) { return t === litTags; }) : false;
  var has = (u.allusionIds || []).length + (u.edgeIds || []).length > 0;
  return '<span class="fu-unit ' + (lit ? 'lit ' : (litTags ? 'dim ' : '')) + (has ? 'haslink' : '') +
    '" data-act="unit" data-id="' + u.id + '" title="' + u.id + '">' + u.text + '</span>';
}

function renderChapters() {
  var box = document.getElementById('chaptersBody');
  var i = state.chapter;
  var ch = D.chapters[i];
  var dots = D.chapters.map(function (c, j) {
    var cls = 'dot' + (j === i ? ' active' : (j < i ? ' done' : ''));
    return '<button class="' + cls + '" data-act="chapter" data-i="' + j + '" title="幕' + c.no + ' · ' + c.name + '"></button>' +
      (j < D.chapters.length - 1 ? '<span class="dot-line"></span>' : '');
  }).join('');

  var chTag = '幕' + ch.no; // 与 fuwen.json 的 chapterTag（"幕N"／"幕3→幕5"）对齐
  var units = D.fuwen.units.map(function (u) { return fuSpan(u, chTag); }).join('');
  var alluChips = ch.allusionIds.map(function (id) {
    var a = find(D.allusions, id);
    return '<button class="chip gold" data-act="allu" data-id="' + id + '">' + id + ' ' + (a ? a.title : '') + '</button>';
  }).join('');
  var charChips = (ch.characters || []).map(function (id) {
    return '<button class="chip" data-act="char" data-id="' + id + '">' + charName(id) + '</button>';
  }).join('');
  var panoHtml = (ch.panos || []).map(function (p) {
    return '<figure class="pano-item" data-act="zoom" data-src="' + p.src + '" data-cap="' + p.cap + '">' +
      '<img src="' + p.src + '" alt="' + p.cap + '" loading="lazy">' +
      '<figcaption>' + p.cap + '</figcaption></figure>';
  }).join('');

  box.innerHTML =
    '<div class="dots">' + dots + '</div>' +
    '<div class="chapter-head"><h3>幕' + CN_NUM[i] + ' · ' + ch.name + '</h3>' +
    '<span class="mood">情绪基调：' + ch.mood + '</span><span class="dur">默认停留 ' + ch.duration + ' 秒</span></div>' +
    '<div class="stage">' +
    (ch.img ? '<img class="actimg" src="' + ch.img + '" alt="幕' + ch.no + ' 画心节选（分段位置示意）" onerror="this.remove()"><div class="wash"></div>' : '') +
    '<div class="big">' + CN_NUM[i] + '</div><div class="motif">“' + ch.fuMotif + '”</div>' +
    '<div class="note">' + (ch.img ? '画心节选 · 分段位置示意' : '分段图占位 · 待高清影像授权后替换') + '</div></div>' +
    '<div class="fu-block">' + units + '</div>' +
    '<p class="muted" style="margin:-6px 0 14px">↑ 点击点亮句查看典故与关系依据（' + chTag + ' 点亮映射见 README 附录 F）</p>' +
    '<div class="card"><h3>白话导赏（初稿 · ' + ch.guideText.length + '字）</h3><p style="margin:0 0 10px">' + ch.guideText + '</p>' +
    '<p class="muted" style="margin:0 0 4px"><b>画面描述：</b>' + ch.sceneDesc + '</p>' +
    '<p class="interact-hint" style="margin:0">交互提示：' + ch.interactHint + '</p></div>' +
    '<div class="card"><h3>场景设定 · 全景节选</h3><div class="pano-grid">' + panoHtml + '</div>' +
    '<p class="muted" style="margin:0">AI 场景设定示意（非文物原貌），按画卷情节顺序排列；点图可放大对照。真实画心请见上方宋摹本节选。</p></div>' +
    chapterVideoHtml(ch.id, '分镜视频 · 幕' + ch.no + ' 画面片段') +
    '<div class="card"><h3>挂载典故卡</h3><div class="chips" style="margin:0">' + alluChips + '</div></div>' +
    '<div class="card"><h3>关联人物</h3><div class="chips" style="margin:0">' + charChips + '</div></div>' +
    '<div class="chapter-nav">' +
    '<button class="btn ghost" data-act="chapter" data-i="' + (i - 1) + '" ' + (i === 0 ? 'disabled' : '') + '>← 上一幕</button>' +
    '<button class="btn" data-act="chapter" data-i="' + (i + 1) + '" ' + (i === D.chapters.length - 1 ? 'disabled' : '') + '>下一幕 →</button>' +
    '</div>';
  bindChapterVideos();
}

function renderCharacters() {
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
      return '<div class="char-card' + (c.imgs ? ' has-img' : '') + '" data-act="char" data-id="' + c.id + '">' +
        (c.imgs ? '<div class="cimg"><img src="' + c.imgs[0] + '" alt="' + c.name + ' 形象设定示意" loading="lazy"></div>' : '') +
        '<div class="cname">' + c.name + ' ' + badge(c.credibility) + '</div>' +
        '<div class="cgroup">' + c.group + ' · ' + c.type + ' · 首现 ' + c.firstChapter + '</div>' +
        '<div class="cvisual">' + c.visual + '</div></div>';
    }).join('');

  box.innerHTML = '<div class="filters">' + btns + '</div>' +
    '<div class="grid grid-3">' + list + '</div>' +
    '<p class="muted">八字段：名称、身份出处、首次出现幕、视觉特征、形象分析、关系、玩法挂载、史料依据。卡片缩略图为 AI 形象设定示意；点击卡片可查看设定图与宋摹本画中原型。</p>';
}

function renderRelations() {
  var box = document.getElementById('relationsBody');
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
  var list = D.allusions.map(function (a) {
    return '<div class="allu-card" data-act="allu" data-id="' + a.id + '">' +
      '<div class="aid">' + a.id + ' · ' + a.chapter + '</div>' +
      '<div class="atitle">' + a.title + '</div>' +
      '<div class="aquote">' + a.fuQuote.slice(0, 42) + '…</div>' +
      '<div style="margin-top:8px">' + badge(a.credibility) + '</div></div>';
  }).join('');
  box.innerHTML = '<div class="grid grid-3">' + list + '</div>' +
    '<p class="muted">口径说明称“共 14 张”，本站以卡表为准收录 15 张；C01 为“序”卡。点击卡片查看完整字段。</p>';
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

  box.innerHTML =
    '<div class="card"><h3>' + p.name + ' <span class="muted" style="font-size:14px">' + p.courtesy + ' · ' + p.dates + ' · ' + p.hometown + '</span></h3>' +
    '<p style="margin:0">' + p.identity + ' ｜ ' + p.sanjue.map(function (s) { return '<span class="badge mid">' + s + '</span>'; }).join(' ') + '</p></div>' +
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
    ['图片', '首页手卷画心为《洛神赋图》宋摹本全卷图（北京故宫博物院藏；来源：项目资料包，仅学习演示用途）。人物卡的「形象设定示意」与各幕「场景设定」图集为 AI 辅助生成的设定图，非文物原貌；「画中原型」小图为宋摹本局部。正式上线前按馆藏授权矩阵逐张核对并标注来源。'],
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
  document.querySelectorAll('.section').forEach(function (s) {
    s.classList.toggle('active', s.id === id);
  });
  document.querySelectorAll('.nav-btn').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-target') === id);
  });
  window.scrollTo(0, 0);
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
  else if (act === 'edge') edgeModal(id);
  else if (act === 'term') termModal(+t.getAttribute('data-i'));
  else if (act === 'story') storyModal(id);
  else if (act === 'unit') fuUnitModal(id);
  else if (act === 'zoom') {
    var cap = t.getAttribute('data-cap');
    openModal('<h3>' + cap + '</h3><img class="zoom-img" src="' + t.getAttribute('data-src') + '" alt="' + cap + '">' +
      '<p class="muted">AI 场景设定示意（非文物原貌），用于情节对照，不作为文物复原依据。</p>');
  }
  else if (act === 'nav') { location.hash = id; }
  else if (act === 'playChapterVideo') { playChapterVideoAndJump(t.getAttribute('data-i')); }
  else if (act === 'gotoChapter') { chapterJump(t.getAttribute('data-i')); }
  else if (act === 'paintInfo') { paintInfoModal(); }
  else if (act === 'filter') { state.charFilter = id; renderCharacters(); }
  else if (act === 'layer') { if (state.graphApi) state.graphApi.setLayers(id); }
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
  var files = ['work', 'chapters', 'characters', 'relations', 'allusions', 'fuwen', 'versions', 'painter'];
  Promise.all(files.map(function (f) {
    return fetch('../data/' + f + '.json?v=2').then(function (r) {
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
