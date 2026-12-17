/* ============ 内嵌联动桥 v2（与「华夏千年历史长卷」双向同步）============
   上行：__atlasReady / __atlasAck / __atlasState / __atlasExit
   下行：{ __atlas:1, year, person, token } / { __atlas:1, __atlasQuery:1 }
   原则：只发消息，绝不重载文档，保证地图内部状态连续 */
/* iOS：锁整页上下滑动（overflow:hidden 在 iOS Safari 上仍会出现橡皮筋滚动）。
   仅在 touchstart 时检查一次目标祖先是否真的可滚动，避免 touchmove 每帧触发 getComputedStyle 强制布局。 */
(function () {
  var allowTouchScroll = false;
  var isScrollable = function (el) {
    var s = getComputedStyle(el);
    var ovY = s.overflowY;
    var ovX = s.overflowX;
    if ((ovY === 'auto' || ovY === 'scroll') && el.scrollHeight > el.clientHeight + 1) return true;
    if ((ovX === 'auto' || ovX === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
    return false;
  };
  var canScrollTarget = function (target) {
    var t = target;
    if (t && t.nodeType !== 1) t = t.parentElement;
    if (t && t.closest && t.closest('#atlas-svg, #scrubber-track')) return false;
    while (t && t.nodeType === 1 && t !== document.documentElement) {
      if (isScrollable(t)) return true;
      t = t.parentElement;
    }
    return false;
  };
  document.addEventListener('touchstart', function (e) {
    allowTouchScroll = e.touches.length === 1 && canScrollTarget(e.target);
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!allowTouchScroll) e.preventDefault();
  }, { passive: false });
  function resetTouchScroll(e) {
    if (!e.touches || e.touches.length === 0) allowTouchScroll = false;
  }
  document.addEventListener('touchend', resetTouchScroll, { passive: true });
  document.addEventListener('touchcancel', resetTouchScroll, { passive: true });
})();
(function () {
  var EMBED = false;
  try { EMBED = !!(window.parent && window.parent !== window); } catch (e) { EMBED = false; }

  function post(msg) {
    if (!EMBED) return;
    try { window.parent.postMessage(msg, '*'); } catch (e) {}
  }
  function app() { return window.atlasApp || null; }

  function snap() {
    var a = app();
    if (!a) return null;
    var p = (a.activePerson && a.activePerson.profiles && a.activePerson.profiles[0]) || null;
    var d = (a.dynasties && a.dynasties[a.dynastyIdx]) || null;
    return {
      __atlasState: 1,
      year: typeof a.year === 'number' ? a.year : null,
      person: p ? p.key : null,
      personName: p ? (p.zh || p.nameZh || '') : null,
      dyn: d ? (d.nameZh || d.name || '') : '',
      playing: !!a.playing
    };
  }

  var lastSig = '';
  var syncTimer = 0;
  function sync(force) {
    var s = snap();
    if (!s) return;
    var sig = s.year + '|' + s.person;
    if (!force && sig === lastSig) return;
    lastSig = sig;
    post(s);
  }
  window.__atlasSync = function () {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { sync(false); }, 120);
  };

  function apply(d) {
    var a = app();
    if (!a) return false;
    try {
      if (a.stopAutoplay) a.stopAutoplay();
      if (d.person) {
        if (!a.openPersonChronicle(d.person, -1)) return false;
        document.body.setAttribute('data-archive-tab', 'genealogy');
      } else {
        if (a.activePerson && a.closeGenealogyCard) a.closeGenealogyCard();
        if (typeof d.year === 'number' && isFinite(d.year) && a.jumpToYear) a.jumpToYear(d.year);
      }
      return true;
    } catch (e) { return false; }
  }

  var pending = null;

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (err) { return; } }
    if (!d || d.__atlas !== 1) return;
    if (d.__atlasQuery) {
      var s0 = snap() || {};
      post({ __atlasAck: 1, token: d.token || null, year: s0.year, person: s0.person, personName: s0.personName });
      return;
    }
    if (apply(d)) {
      post({ __atlasAck: 1, token: d.token || null, year: d.year, person: d.person || null });
      sync(true);
    } else {
      pending = d;
    }
  });

  function bindBack() {
    var b = document.getElementById('act-home');
    if (!b || b.__atlasBound) return;
    b.__atlasBound = 1;
    b.addEventListener('click', function (ev) {
      ev.preventDefault();
      var s = snap() || {};
      post({
        __atlasExit: 1,
        year: s.year, person: s.person, personName: s.personName, dyn: s.dyn
      });
    });
  }

  var tries = 0;
  var timer = setInterval(function () {
    tries += 1;
    if (app()) {
      clearInterval(timer);
      bindBack();
      post({ __atlasReady: 1 });
      if (pending) {
        var p = pending; pending = null;
        if (apply(p)) post({ __atlasAck: 1, token: p.token || null, year: p.year, person: p.person || null });
        sync(true);
      } else {
        sync(true);
      }
    } else if (tries > 500) {
      clearInterval(timer);
    }
  }, 60);
})();
