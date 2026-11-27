/* ============================================================
   graph.js —— 人物关系力导向图谱（模板：小红书极简风格）
   设计：浅底、圆形节点、主节点居中、关系文字挂连线
   动效：入场从中心爆炸散开 + 持续呼吸漂浮 + 鼠标气浪扰动 + 悬停聚焦
   无外部依赖，300 轮手写力迭代
   ============================================================ */
window.Graph = (function () {
  'use strict';

  // 三个层级的节点半径（按重要性）
  var SIZE = { core: 26, mid: 20, leaf: 16 };
  var MAIN = ['CH-caozhi', 'CH-luoshen'];
  var LABEL_MAX_LEN = 7; // 连线关系文字上限

  function el(name, attrs) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  /* 力导向布局模拟器 —— 无依赖、~300 轮收敛 */
  function simulateForceLayout(nodes, edges, width, height) {
    var CX = width / 2, CY = height / 2;
    var N = nodes.length;
    // 初始：全部堆在中心（半径 6px 随机散开一点，避免完全重合）
    for (var i = 0; i < N; i++) {
      var a = (i / N) * Math.PI * 2;
      nodes[i].x = CX + 6 * Math.cos(a);
      nodes[i].y = CY + 6 * Math.sin(a);
      nodes[i].vx = 0; nodes[i].vy = 0;
      nodes[i].idx = i;
    }

    var adj = {};
    edges.forEach(function (e) {
      (adj[e.from] = adj[e.from] || []).push(e.to);
      (adj[e.to] = adj[e.to] || []).push(e.from);
    });

    var ITER = 350;
    var K_REPEL = 7500;        // 节点间斥力（加大，避免挤成一团）
    var K_SPRING = 0.04;       // 弹簧力系数
    var D0 = 185;              // 弹簧目标距离（加大，边拉长，节点散开）
    var K_CENTER = 0.008;
    var DAMP = 0.82;
    var BOUND = 30;
    var MAIN_EXCLUDE = 70;     // 主节点排斥带半径，邻居不得进入

    for (var it = 0; it < ITER; it++) {
      var maxV = 0;

      // 1) 斥力（所有节点对）
      for (var i = 0; i < N; i++) {
        var ni = nodes[i];
        for (var j = i + 1; j < N; j++) {
          var nj = nodes[j];
          var dx = nj.x - ni.x, dy = nj.y - ni.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < 1) d2 = 1;
          var d = Math.sqrt(d2);
          var f = K_REPEL / d2;
          var fx = f * dx / d, fy = f * dy / d;
          ni.vx -= fx; ni.vy -= fy;
          nj.vx += fx; nj.vy += fy;
        }
      }

      // 2) 弹簧力（边连接的节点对）
      edges.forEach(function (e) {
        var a = nodes.find(function (n) { return n.id === e.from; });
        var b = nodes.find(function (n) { return n.id === e.to; });
        if (!a || !b) return;
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var f = K_SPRING * (d - D0);
        var fx = f * dx / d, fy = f * dy / d;
        a.vx += fx; a.vy += fy;
        b.vx -= fx; b.vy -= fy;
      });

      // 3) 主节点排斥带：邻居被硬推开，避免甄氏之类挤在主节点脚下
      var mainNodes = nodes.filter(function (n) { return MAIN.indexOf(n.id) >= 0; });
      for (var k = 0; k < N; k++) {
        var nk = nodes[k];
        if (MAIN.indexOf(nk.id) >= 0) continue;
        mainNodes.forEach(function (main) {
          var dxM = nk.x - main.x, dyM = nk.y - main.y;
          var d2M = dxM * dxM + dyM * dyM;
          var RM = MAIN_EXCLUDE + nk.r + main.r;
          if (d2M < RM * RM && d2M > 1) {
            var dM = Math.sqrt(d2M);
            var push = (RM - dM) * 0.55;
            nk.vx += (dxM / dM) * push;
            nk.vy += (dyM / dM) * push;
          }
        });
      }

      // 4) 中心引力 + 主节点温和锚定
      for (var k = 0; k < N; k++) {
        var nk = nodes[k];
        var dxC = CX - nk.x, dyC = CY - nk.y;
        // 主节点：用硬锚定覆盖这里的位置，force 模拟中仅用温和引力避免远离
        var kCenter = MAIN.indexOf(nk.id) >= 0 ? 0.002 : K_CENTER;
        nk.vx += dxC * kCenter;
        nk.vy += dyC * kCenter;
      }

      // 4) 边界排斥（防止跑出画布）
      for (var m = 0; m < N; m++) {
        var nm = nodes[m];
        if (nm.x < BOUND) nm.vx += 2;
        if (nm.x > width - BOUND) nm.vx -= 2;
        if (nm.y < BOUND) nm.vy += 2;
        if (nm.y > height - BOUND) nm.vy -= 2;
      }

      // 5) 更新位置 + 阻尼
      for (var q = 0; q < N; q++) {
        var nq = nodes[q];
        nq.vx *= DAMP; nq.vy *= DAMP;
        // 主节点限制最大速度，稳住
        if (MAIN.indexOf(nq.id) >= 0) { nq.vx *= 0.4; nq.vy *= 0.4; }
        nq.x += nq.vx; nq.y += nq.vy;
        var mag = Math.sqrt(nq.vx * nq.vx + nq.vy * nq.vy);
        if (mag > maxV) maxV = mag;
      }

      if (maxV < 0.06) break;
    }

    // 主节点锚在中心附近（互相错开，不叠在一起）
    var mainAnchors = {};
    if (MAIN.length >= 1) mainAnchors[MAIN[0]] = [CX - 90, CY];
    if (MAIN.length >= 2) mainAnchors[MAIN[1]] = [CX + 90, CY];
    for (var mm = 0; mm < N; mm++) {
      var anchor = mainAnchors[nodes[mm].id];
      if (anchor) { nodes[mm].x = anchor[0]; nodes[mm].y = anchor[1]; }
    }

    return nodes;
  }

  function render(container, opts) {
    var chars = opts.characters || [];
    var rel = opts.relations || {};
    var edges = rel.edges || [];
    var cbs = opts.callbacks || {};

    container.innerHTML = '';

    var wrap = document.createElement('div');
    wrap.className = 'graph-wrap';
    var tools = document.createElement('div');
    tools.className = 'graph-tools graph-tools-light';
    tools.innerHTML = '<span class="graph-tip">悬停节点高亮其关系网络　｜　鼠标经过时节点被轻轻推开、离开后慢慢落回　｜　点击查看详情</span>' +
      '<button type="button" class="graph-replay">↻ 重播</button>';
    wrap.appendChild(tools);

    var W = 1120, H = 500;
    var svg = el('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      preserveAspectRatio: 'xMidYMid meet',
      'class': 'graph-svg graph-light'
    });

    // ---- 浅色背景 + 中心柔光 ----
    var defs = el('defs');
    defs.innerHTML =
      '<radialGradient id="gBgLight" cx="50%" cy="48%" r="75%">' +
        '<stop offset="0%" stop-color="#FBF7EE"/>' +
        '<stop offset="60%" stop-color="#F2EEDD"/>' +
        '<stop offset="100%" stop-color="#E8E1CE"/>' +
      '</radialGradient>' +
      '<radialGradient id="gCenterGlow" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#D4C69A" stop-opacity=".18"/>' +
        '<stop offset="100%" stop-color="#D4C69A" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="gNode" cx="35%" cy="32%" r="70%">' +
        '<stop offset="0%" stop-color="#FFFFFF"/>' +
        '<stop offset="100%" stop-color="#F2EEE3"/>' +
      '</radialGradient>' +
      '<radialGradient id="gNodeCore" cx="35%" cy="32%" r="70%">' +
        '<stop offset="0%" stop-color="#FFFDF5"/>' +
        '<stop offset="100%" stop-color="#ECE4CB"/>' +
      '</radialGradient>';
    svg.appendChild(defs);
    svg.appendChild(el('rect', { x: 0, y: 0, width: W, height: H, 'class': 'graph-surface', fill: 'none' }));
    svg.appendChild(el('circle', {
      cx: W / 2, cy: H / 2, r: 360, fill: 'url(#gCenterGlow)', 'pointer-events': 'none'
    }));

    // ---- 构造节点 ----
    var nodeMap = {};
    var nodes = [];
    chars.forEach(function (c) {
      nodes.push({
        id: c.id, name: c.name, kind: c.type || 'person',
        main: MAIN.indexOf(c.id) >= 0,
        core: MAIN.indexOf(c.id) >= 0,
        sizeLevel: MAIN.indexOf(c.id) >= 0 ? 'core' : 'mid',
        orig: c
      });
    });
    // 额外关联节点（画家、版本、神话典故端点等）
    var extraNodes = (rel.extraNodes || []).slice();
    extraNodes.forEach(function (x) {
      nodes.push({
        id: x.id, name: x.name || x.id, kind: x.kind || 'node',
        core: false, sizeLevel: 'leaf',
        orig: x
      });
    });
    // 计算每个节点的连线数，决定大小层级
    var nodeIds = nodes.map(function (n) { return n.id; });
    nodes.forEach(function (n) {
      var connected = edges.filter(function (e) {
        return (e.from === n.id || e.to === n.id) &&
               nodeIds.indexOf(e.from) >= 0 && nodeIds.indexOf(e.to) >= 0;
      }).length;
      if (!n.core && connected <= 2) n.sizeLevel = 'leaf';
      else if (!n.core && connected >= 6) n.sizeLevel = 'mid';
      n.r = SIZE[n.sizeLevel];
      nodeMap[n.id] = n;
    });

    // ---- 力导向计算 ----
    simulateForceLayout(nodes, edges, W, H);
    // 沿河面横向铺开，留足节点间距，适配画境中央的宽幅区域。
    nodes.forEach(function (n) {
      n.x = Math.max(45, Math.min(W - 45, W / 2 + (n.x - W / 2) * 1.5));
      n.y = Math.max(36, Math.min(H - 36, n.y));
    });
    // 深拷贝稳态坐标，后面入场动画从 (CX,CY) 过渡到这里
    nodes.forEach(function (n) {
      n.fx = n.x; n.fy = n.y;
    });

    // 主节点锚回错开的位置（simulateForceLayout 已先做一次）
    var CX = W / 2, CY = H / 2;
    var mainAnchors2 = {};
    if (MAIN.length >= 1) mainAnchors2[MAIN[0]] = [CX - 90, CY];
    if (MAIN.length >= 2) mainAnchors2[MAIN[1]] = [CX + 90, CY];
    nodes.forEach(function (n) {
      if (mainAnchors2[n.id]) {
        n.fx = mainAnchors2[n.id][0]; n.fy = mainAnchors2[n.id][1];
        n.x = n.fx; n.y = n.fy;
      }
    });

    // ---- 邻接表 ----
    var adjEdges = {}, adjNodes = {};
    edges.forEach(function (e) {
      (adjEdges[e.from] = adjEdges[e.from] || []).push(e.id);
      (adjEdges[e.to] = adjEdges[e.to] || []).push(e.id);
      (adjNodes[e.from] = adjNodes[e.from] || {})[e.to] = 1;
      (adjNodes[e.to] = adjNodes[e.to] || {})[e.from] = 1;
    });

    // ---- 边：直线 + 关系文字挂中点 ----
    var edgeEls = {};
    var edgeGroup = el('g', { 'class': 'edges' });
    edges.forEach(function (e, ei) {
      var a = nodeMap[e.from], b = nodeMap[e.to];
      if (!a || !b) return;
      var disputed = /两说|⚠/.test((e.credibility || '') + (e.label || ''));
      var layer = (rel.layers || {})[e.layer];
      var g = el('g', { 'class': 'edge-g' + (disputed ? ' edge-disputed' : ''), 'data-id': e.id, 'data-layer': e.layer || '' });
      var base = el('line', {
        'class': 'edge', 'data-ei': ei,
        x1: a.fx, y1: a.fy, x2: b.fx, y2: b.fy,
        stroke: disputed ? '#B55245' : (layer ? layer.color : '#B8B0A0'),
        'stroke-dasharray': (disputed || e.layer === 'history') ? '5 4' : 'none',
        'stroke-width': disputed ? 1.5 : 0.85, 'stroke-opacity': 0.7
      });
      g.appendChild(base);

      // 关系文字（截断过长）
      var lbl = (e.label || '').slice(0, LABEL_MAX_LEN);
      if (lbl) {
        var mx = (a.fx + b.fx) / 2, my = (a.fy + b.fy) / 2;
        // 计算连线方向（用于把文字稍微推离连线）
        var dx = b.fx - a.fx, dy = b.fy - a.fy;
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var offX = -dy / len * 10, offY = dx / len * 10;
        var bg = el('rect', {
          x: mx + offX - lbl.length * 3.5 - 4,
          y: my + offY - 8,
          width: lbl.length * 7 + 8, height: 16, rx: 3,
          fill: '#FBF7EE', stroke: '#E0D8C2', 'stroke-width': 0.4,
          'pointer-events': 'none'
        });
        var txt = el('text', {
          x: mx + offX, y: my + offY + 4,
          'text-anchor': 'middle',
          'class': 'elabel-light'
        });
        txt.textContent = lbl;
        g.appendChild(bg);
        g.appendChild(txt);
      }
      edgeGroup.appendChild(g);
      edgeEls[e.id] = { g: g };
      g.style.cursor = 'pointer';
      g.addEventListener('click', function () { cbs.onEdge && cbs.onEdge(e.id); });
    });
    svg.appendChild(edgeGroup);

    // ---- 节点 ----
    var nodeEls = {};
    var nodeGroup = el('g', { 'class': 'nodes' });
    nodes.forEach(function (nd, idx) {
      var R = nd.r;
      var g = el('g', {
        'class': 'n-circle' + (nd.core ? ' n-core' : (nd.sizeLevel === 'leaf' ? ' n-leaf' : ' n-mid')),
        'data-id': nd.id,
        'data-si': idx,
        style: 'transform-origin:' + nd.x + 'px ' + nd.y + 'px;'
      });
      // 背景柔光（仅主节点）
      if (nd.core) {
        g.appendChild(el('circle', {
          cx: nd.x, cy: nd.y, r: R + 14,
          fill: '#D4C69A', opacity: 0.15, 'pointer-events': 'none'
        }));
      }
      // 外描边（核心金色、其余灰色）
      var ringColor = nd.core ? '#B8860B' : '#B8B0A0';
      var ringWidth = nd.core ? 1.8 : 1;
      // 圆主体
      var circle = el('circle', {
        cx: nd.x, cy: nd.y, r: R,
        fill: nd.core ? 'url(#gNodeCore)' : 'url(#gNode)',
        stroke: ringColor, 'stroke-width': ringWidth,
        'class': 'nbody'
      });
      g.appendChild(circle);
      // 名字（在圆内部居中）
      var nameText = nd.name;
      var fontSize;
      if (nd.core) fontSize = R > 24 ? 14 : 12;
      else if (nd.sizeLevel === 'leaf') fontSize = Math.max(9, R - 6);
      else fontSize = Math.max(10, R - 6);
      var t = el('text', {
        x: nd.x, y: nd.y + fontSize * 0.35,
        'text-anchor': 'middle',
        'class': 'nname',
        'font-size': fontSize,
        'font-weight': nd.core ? 600 : 400,
        fill: '#3A3A32'
      });
      t.textContent = nameText;
      g.appendChild(t);

      nodeGroup.appendChild(g);
      nodeEls[nd.id] = { g: g, node: nd };
      g.style.cursor = 'pointer';

      // 悬停聚焦
      g.addEventListener('mouseenter', function () { setFocus(nd.id); });
      g.addEventListener('mouseleave', clearFocus);
      g.addEventListener('click', function () {
        cbs.onNode && cbs.onNode(nd.id, nd.orig);
      });
    });
    svg.appendChild(nodeGroup);

    wrap.appendChild(svg);
    container.appendChild(wrap);

    var introRaf = null, floatRaf = null;
    // ---- 入场：从中心爆炸散开 ----
    function playIntro() {
      if (introRaf !== null) cancelAnimationFrame(introRaf);
      if (floatRaf !== null) cancelAnimationFrame(floatRaf);
      floatStart = 0;
      // 先把所有节点拉到中心（仅本次入场动画用）
      nodes.forEach(function (n) {
        n._gx = CX; n._gy = CY;   // 目标（tween 终点）
        n.x = CX; n.y = CY;       // 实际渲染坐标
        n._g = nodeEls[n.id].g;
      });
      edges.forEach(function (e) {
        var g = edgeEls[e.id].g;
        var line = g.querySelector('line');
        if (line) {
          line.setAttribute('x1', CX); line.setAttribute('y1', CY);
          line.setAttribute('x2', CX); line.setAttribute('y2', CY);
        }
        var t = g.querySelector('text'); if (t) t.setAttribute('opacity', 0);
        var bg = g.querySelector('rect'); if (bg) bg.setAttribute('opacity', 0);
      });

      var t0 = null, dur = 1200;
      function step(ts) {
        if (!t0) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        nodes.forEach(function (n) {
          n.x = CX + (n.fx - CX) * e;
          n.y = CY + (n.fy - CY) * e;
          renderNode(n);
        });
        renderAllEdges();
        edges.forEach(function (edge) {
          var item = edgeEls[edge.id];
          if (!item) return;
          item.g.querySelectorAll('text, rect').forEach(function (label) { label.setAttribute('opacity', p); });
        });
        if (p < 1) introRaf = requestAnimationFrame(step);
        else {
          // 切换到悬浮循环
          nodes.forEach(function (n) { n._gx = n.fx; n._gy = n.fy; });
          floatLoopStart();
        }
      }
      introRaf = requestAnimationFrame(step);
    }

    // ---- 鼠标扰动 + 持续悬浮（像水面倒影被风吹动） ----
    var mouse = { x: -9999, y: -9999, inside: false };
    svg.addEventListener('pointermove', function (ev) {
      var pt = svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      var local = pt.matrixTransform(svg.getScreenCTM().inverse());
      mouse.x = local.x; mouse.y = local.y; mouse.inside = true;
    });
    svg.addEventListener('pointerleave', function () { mouse.inside = false; });

    var floatStart = 0;
    var mouseReady = false;

    function floatLoopStart() {
      if (floatStart) return;
      floatStart = performance.now();
      floatTick();
    }

    function floatTick() {
      var t = (performance.now() - floatStart) / 1000;
      nodes.forEach(function (n) {
        // 1) 全局呼吸：极低频 sin，节点自己有一点相位偏移，像水面波纹
        var breathAmp = n.core ? 2.8 : 1.6;
        var breX = Math.sin(t * 0.73 + n.fx * 0.013) * breathAmp;
        var breY = Math.cos(t * 0.58 + n.fy * 0.011) * breathAmp;
        // 2) 更细微的高频抖动（只在中/外围节点）
        var jitterAmp = n.core ? 0.6 : 1.1;
        var jitX = Math.sin(t * 2.1 + n.fy * 0.02) * jitterAmp;
        var jitY = Math.cos(t * 1.8 + n.fx * 0.02) * jitterAmp;
        // 3) 鼠标气浪：距离越近推开越多，距离够远就没感觉
        var mShiftX = 0, mShiftY = 0;
        if (mouse.inside) {
          var mx = mouse.x, my = mouse.y;
          var dx = n.fx - mx, dy = n.fy - my;
          var d2 = dx * dx + dy * dy;
          var R2 = 170 * 170;      // 气浪作用半径 170px
          if (d2 < R2) {
            var d = Math.sqrt(d2) || 1;
            var p = 1 - d / 170;             // 0~1 越近越大
            var amp = n.core ? 10 : 22;     // 外围节点被推开更多
            mShiftX = (dx / d) * amp * p * p;
            mShiftY = (dy / d) * amp * p * p;
            // 鼠标刚好指到节点时不推反拉一点（增加质感）
            if (d < 40) {
              mShiftX *= -0.15; mShiftY *= -0.15;
            }
          }
        }
        var targetX = n.fx + breX + jitX + mShiftX;
        var targetY = n.fy + breY + jitY + mShiftY;
        // 主节点更"稳"一点（气浪小，呼吸弱）
        if (n.core) { targetX = n.fx + (breX + mShiftX * 0.35); targetY = n.fy + (breY + mShiftY * 0.35); }
        // 4) 实际位置 lerp 到目标（不是直接跳，这才是"飘"的感觉）
        var k = n.core ? 0.09 : 0.12;
        n.x += (targetX - n.x) * k;
        n.y += (targetY - n.y) * k;
        renderNode(n);
      });
      renderAllEdges();
      floatRaf = requestAnimationFrame(floatTick);
    }

    function renderNode(n) {
      var g = nodeEls[n.id].g;
      if (!g) return;
      g.querySelector('circle.nbody').setAttribute('cx', n.x);
      g.querySelector('circle.nbody').setAttribute('cy', n.y);
      var halo = g.querySelector('circle:not(.nbody)');
      if (halo) { halo.setAttribute('cx', n.x); halo.setAttribute('cy', n.y); }
      g.querySelector('text.nname').setAttribute('x', n.x);
      g.querySelector('text.nname').setAttribute('y', n.y + n.r * 0.38);
    }

    function renderAllEdges() {
      edges.forEach(function (e) {
        var a = nodeMap[e.from], b = nodeMap[e.to];
        var g = edgeEls[e.id].g;
        if (!a || !b || !g) return;
        var line = g.querySelector('line');
        if (line) { line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
                    line.setAttribute('x2', b.x); line.setAttribute('y2', b.y); }
        var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        var dx2 = b.x - a.x, dy2 = b.y - a.y;
        var len2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;
        var offX = -dy2 / len2 * 10, offY = dx2 / len2 * 10;
        var t = g.querySelector('text');
        var bg = g.querySelector('rect');
        if (t) { t.setAttribute('x', mx + offX); t.setAttribute('y', my + offY + 4); }
        if (bg) { bg.setAttribute('x', mx + offX - (t ? t.textContent.length * 3.5 + 4 : 0));
                  bg.setAttribute('y', my + offY - 8); }
      });
    }

    // ---- 悬停聚焦 ----
    function setFocus(id) {
      svg.classList.add('focus');
      nodes.forEach(function (nd) {
        var related = nd.id === id || (adjNodes[id] && adjNodes[id][nd.id]);
        nodeEls[nd.id].g.classList.toggle('hl', !!related);
      });
      edges.forEach(function (e) {
        if (edgeEls[e.id]) {
          var hl = e.from === id || e.to === id;
          edgeEls[e.id].g.classList.toggle('hl', hl);
        }
      });
    }
    function clearFocus() {
      svg.classList.remove('focus');
      nodes.forEach(function (nd) { nodeEls[nd.id].g.classList.remove('hl'); });
      edges.forEach(function (e) {
        if (edgeEls[e.id]) edgeEls[e.id].g.classList.remove('hl');
      });
    }

    // ---- 拖拽已移除，改为鼠标扰动 + 持续悬浮 ----

    // ---- 图层过滤 ----
    function setLayers(sel) {
      var visible = {};
      edges.forEach(function (e) {
        var show = (sel === 'all') || (e.layer === sel);
        if (!edgeEls[e.id]) return;
        edgeEls[e.id].g.style.display = show ? '' : 'none';
        if (show) { visible[e.from] = 1; visible[e.to] = 1; }
      });
      nodes.forEach(function (nd) {
        var keep = MAIN.indexOf(nd.id) >= 0 || !chars.some(function (c) { return c.id === nd.id; });
        var dim = sel !== 'all' && !visible[nd.id] && !keep;
        nodeEls[nd.id].g.classList.toggle('dim', !!dim);
      });
    }

    // ---- 重播按钮 ----
    function replay() { playIntro(); }
    tools.querySelector('.graph-replay').addEventListener('click', replay);

    // 页面进入后播放一次
    requestAnimationFrame(function () { playIntro(); });

    return { setLayers: setLayers, replay: replay };
  }

  return { render: render };
})();
