/* 原视频提供播放时钟与卷轴材质；按屏幕尺寸居中展卷，画心始终随纸面展开。 */
window.bindIntroPainting = function (video, canvas) {
  if (!video || !canvas) return function () {};
  var ctx = canvas.getContext('2d');
  if (!ctx) return function () {};
  var intro = canvas.parentElement;
  var painting = new Image();
  var material = null, ink = null, sourceLeft = 617, sourceWidth = 150;
  var active = true, raf = null, width = 0, height = 0, ratio = 1;
  var lastRender = 0, lastTime = -1;
  var target = null, homeScroll = null, completed = false;

  function clamp(n) { return Math.max(0, Math.min(1, n)); }
  function smooth(start, end, time) {
    var t = clamp((time - start) / (end - start));
    return t * t * (3 - 2 * t);
  }
  function captureMaterial() {
    if (material) return true;
    if (video.readyState < 2) return false;
    material = document.createElement('canvas');
    material.width = 1280; material.height = 720;
    material.getContext('2d').drawImage(video, 0, 0, 1280, 720);
    // 第一帧保留原片的绢面、木轴与包边，之后只改变展开的宽度。
    var t = Math.min(1.5, video.currentTime);
    sourceLeft = 617 - t * 40;
    sourceWidth = Math.min(500, 150 + t * 250);
    return true;
  }
  function mix(a, b, p) { return a + (b - a) * p; }
  function measureTarget() {
    if (!intro.classList.contains('handoff') || !document.querySelector('#home.active')) return;
    var frame = document.getElementById('scrollFrame');
    var viewport = document.getElementById('scrollViewport');
    var image = document.getElementById('scrollImg');
    if (!frame || !viewport || !image || !image.naturalWidth) return;
    target = { frame: frame.getBoundingClientRect(), viewport: viewport.getBoundingClientRect(), image: image.getBoundingClientRect() };
    homeScroll = document.querySelector('.scene-scroll');
  }
  function layout(time) {
    var bodyHeight = Math.min(height * .76, width * 1.45);
    var rollerWidth = Math.min(bodyHeight * .164, width * .16);
    var maxWidth = width * .90;
    var firstPaper = Math.min(width * .10, bodyHeight * .12);
    var progress = smooth(.25, 3.5, time);
    var initialLeft = (width - rollerWidth - firstPaper) / 2;
    var left = initialLeft + (width * .05 - initialLeft) * progress;
    var top = (height - bodyHeight) / 2 - height * .025;
    var s = {
      left: left, top: top, bodyHeight: bodyHeight, rollerWidth: rollerWidth,
      paperWidth: firstPaper + (maxWidth - rollerWidth - firstPaper) * progress,
      knobHeight: bodyHeight * .075, beamHeight: bodyHeight * .037
    };
    if (target) {
      var p = smooth(4.6, 6.65, time);
      var f = target.frame, v = target.viewport;
      s.left = mix(s.left, f.left, p); s.top = mix(s.top, f.top, p);
      s.bodyHeight = mix(s.bodyHeight, f.height, p);
      s.rollerWidth = mix(s.rollerWidth, v.left - f.left, p);
      s.paperWidth = mix(s.paperWidth, v.width, p);
      s.knobHeight = mix(s.knobHeight, 18, p);
      s.beamHeight = mix(s.beamHeight, (f.height - v.height) / 2, p);
    }
    return s;
  }
  function strip(sx, sy, sw, sh, x, y, w, h) {
    ctx.drawImage(material, sx, sy, sw, sh, x, y, w, h);
  }
  function scroll(time) {
    var s = layout(time), x = s.left + s.rollerWidth, y = s.top + s.beamHeight;
    var paperHeight = s.bodyHeight - s.beamHeight * 2;
    var progress = target ? smooth(4.6, 6.65, time) : 0;
    var overlap = smooth(target ? 6.15 : 5.1, 6.9, time);
    var fade = 1 - overlap;
    if (homeScroll) homeScroll.style.opacity = overlap.toFixed(4);
    canvas.dataset.scrollBounds = JSON.stringify({
      left: s.left, right: x + s.paperWidth,
      top: s.top - s.knobHeight, bottom: s.top + s.bodyHeight + s.knobHeight
    });
    if (fade <= 0) return;
    ctx.save();
    ctx.globalAlpha = fade;
    // 绢面和包边向右铺开，镜头同时让左轴缓缓移向左侧，展开后两侧均衡。
    ctx.shadowColor = 'rgba(30,19,10,.38)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#c4a477'; ctx.fillRect(x, s.top, s.paperWidth, s.bodyHeight);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    strip(sourceLeft + 8, 150, Math.max(30, sourceWidth - 18), 440, x, y, s.paperWidth, paperHeight);

    if (ink) {
      ctx.save();
      var clipX = mix(x + 2, x, progress), clipY = mix(y + paperHeight * .025, y, progress);
      var clipWidth = mix(Math.max(0, s.paperWidth - 4), s.paperWidth, progress), clipHeight = mix(paperHeight * .95, paperHeight, progress);
      ctx.beginPath(); ctx.rect(clipX, clipY, clipWidth, clipHeight); ctx.clip();
      var artHeight = target ? mix(paperHeight * .95, target.image.height, progress) : paperHeight * .95;
      var artWidth = ink.width * artHeight / ink.height;
      var pan = Math.max(0, time - .25) * artHeight * .21;
      var artLeft = width < 650 ? x + s.paperWidth / 2 - artWidth * .84 + pan * .2 : x + s.paperWidth - artWidth + pan;
      var artTop = y + paperHeight * .025;
      if (target) { artLeft = mix(artLeft, target.image.left, progress); artTop = mix(artTop, target.image.top, progress); }
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = fade * .94;
      var visibleLeft = Math.max(artLeft, clipX), visibleRight = Math.min(artLeft + artWidth, clipX + clipWidth);
      if (visibleRight > visibleLeft) {
        var sourceScale = ink.width / artWidth;
        ctx.drawImage(ink, (visibleLeft - artLeft) * sourceScale, 0, (visibleRight - visibleLeft) * sourceScale, ink.height,
          visibleLeft, artTop, visibleRight - visibleLeft, artHeight);
      }
      ctx.restore();
    }
    strip(sourceLeft, 119, sourceWidth, 20, x - 1, s.top, s.paperWidth + 1, s.beamHeight);
    strip(sourceLeft, 600, sourceWidth, 19, x - 1, s.top + s.bodyHeight - s.beamHeight, s.paperWidth + 1, s.beamHeight);
    // 原片的轴头与卷起的绢面保持固定比例，展开时不横向拉伸。
    var knobWidth = s.rollerWidth * .52, knobX = s.left + s.rollerWidth * .23;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(knobX, s.top - s.knobHeight, knobWidth, s.bodyHeight + s.knobHeight * 2, 4); ctx.clip();
    strip(sourceLeft - 67, 78, 44, 40, knobX, s.top - s.knobHeight, knobWidth, s.knobHeight);
    strip(sourceLeft - 67, 618, 44, 38, knobX, s.top + s.bodyHeight, knobWidth, s.knobHeight);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.roundRect(s.left, s.top, s.rollerWidth, s.bodyHeight, [5, 8, 8, 5]); ctx.clip();
    strip(sourceLeft - 86, 118, 86, 500, s.left, s.top, s.rollerWidth, s.bodyHeight);
    ctx.restore();
    ctx.restore();
  }
  function draw(time) {
    if (!active || completed || !captureMaterial()) return;
    if (!target && time >= 4.6) measureTarget();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // 从开场起就共用首页的固定山水层，不再另画一层背景进行切换。
    ctx.fillStyle = 'rgba(26,19,12,' + (.30 * (1 - smooth(0, 5.8, time))) + ')';
    ctx.fillRect(0, 0, width, height);
    scroll(time);
    canvas.dataset.paintingTime = time.toFixed(3);
    lastTime = time;
    intro.classList.add('intro-composed');
  }
  function resize() {
    width = innerWidth; height = innerHeight;
    target = null;
    ratio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2560 * 1440 / (width * height)));
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
    canvas.style.left = '0'; canvas.style.top = '0';
    canvas.dataset.viewportWidth = width;
    draw(video.currentTime);
  }
  function paintCurrentFrame() { draw(video.currentTime); }
  function tick(now) {
    if (!active || completed || !canvas.isConnected) return;
    // 材质只采样一次；展开与交接跟随实际播放时钟，避免解码帧延迟拖住动效。
    if (now - lastRender >= 1000 / 30 && video.currentTime !== lastTime) {
      lastRender = now; draw(video.currentTime);
    }
    raf = requestAnimationFrame(tick);
  }
  painting.onload = function () {
    ink = document.createElement('canvas');
    ink.width = painting.naturalWidth; ink.height = painting.naturalHeight;
    var inkContext = ink.getContext('2d');
    inkContext.filter = 'brightness(1.45) saturate(.72)';
    inkContext.drawImage(painting, 0, 0);
    if (active) paintCurrentFrame();
  };
  painting.src = 'img/luoshen-story-guide.svg';
  video.addEventListener('loadeddata', paintCurrentFrame);
  video.addEventListener('seeked', paintCurrentFrame);
  resize(); window.addEventListener('resize', resize); raf = requestAnimationFrame(tick);
  function stop() {
    active = false;
    if (raf !== null) cancelAnimationFrame(raf);
    video.removeEventListener('loadeddata', paintCurrentFrame);
    video.removeEventListener('seeked', paintCurrentFrame);
    window.removeEventListener('resize', resize);
    if (homeScroll) homeScroll.style.opacity = '';
  }
  // 即使浏览器丢帧，也在停止视频前提交完整的交接状态。
  stop.completeHandoff = function () { draw(7.04); completed = true; };
  return stop;
};
