// =====================================================================
// ANUNCIOS — Carrusel automático de avisos sobre las tarjetas KPI
//   · Rota solo cada 6.5 s (el tiempo lo marca la animación de la barra).
//   · Se pausa con el mouse encima, con foco de teclado o con el botón.
//   · Mezcla avisos fijos (APP.announcements) con avisos calculados
//     del estado real: alertas en revisión y cámaras con problemas.
//   · Al registrar una alerta nueva, aparece primero.
// =====================================================================
(function () {
  'use strict';

  var root, stage, slide, tagEl, textEl, countEl, bar, btnPrev, btnNext, btnPlay;
  var pushed = [];
  var idx = 0;
  var ready = false;
  var paused = false;

  function icons() {
    if (typeof refreshIcons === 'function') refreshIcons();
    else if (window.lucide) window.lucide.createIcons();
  }

  /** Avisos calculados a partir del estado actual de la app. */
  function liveItems() {
    var out = [];
    var pending = APP.alerts.filter(function (a) { return a.status === 'review'; }).length;
    if (pending > 0) {
      out.push({
        type: 'warning', tag: 'Alertas',
        text: pending + (pending === 1 ? ' alerta está en revisión.' : ' alertas están en revisión.') + ' Prioriza las de mayor riesgo.'
      });
    }
    APP.cameras.filter(function (c) { return c.status === 'warning'; }).forEach(function (c) {
      out.push({
        type: 'warning', tag: 'Cámaras',
        text: c.id + ' · ' + c.name + ' opera con calidad reducida (' + c.quality + ').'
      });
    });
    return out;
  }

  function build() {
    var now = Date.now();
    pushed = pushed.filter(function (p) { return p.until > now; });
    return pushed.concat(liveItems(), APP.announcements || []);
  }

  function render() {
    if (!ready) return;
    var items = build();
    if (!items.length) { root.hidden = true; return; }
    root.hidden = false;
    idx = ((idx % items.length) + items.length) % items.length;

    var it = items[idx];
    tagEl.className = 'announce-tag ' + it.type;
    tagEl.textContent = it.tag;
    textEl.textContent = it.text;
    countEl.textContent = (idx + 1) + ' / ' + items.length;

    // Reinicia la animación de entrada y la barra de tiempo
    slide.classList.remove('in');
    bar.classList.remove('run');
    void root.offsetWidth;
    slide.classList.add('in');
    bar.classList.add('run');
  }

  function go(n) { idx = n; render(); }

  function setPaused(value) {
    paused = value;
    root.classList.toggle('is-paused', paused);
    btnPlay.innerHTML = '<i data-lucide="' + (paused ? 'play' : 'pause') + '"></i>';
    btnPlay.setAttribute('aria-label', paused ? 'Reanudar avisos' : 'Pausar avisos');
    btnPlay.setAttribute('aria-pressed', String(paused));
    stage.setAttribute('aria-live', paused ? 'polite' : 'off');
    icons();
  }

  /** Muestra un aviso nuevo de inmediato (dura 10 min en la lista). */
  window.pushAnnouncement = function (item) {
    item.until = Date.now() + 10 * 60 * 1000;
    pushed.unshift(item);
    pushed = pushed.slice(0, 3);
    go(0);
  };

  /** Recalcula los avisos sin saltar al siguiente. */
  window.refreshAnnouncements = function () { render(); };

  function init() {
    root = document.getElementById('announce');
    if (!root) return;
    stage   = document.getElementById('announceStage');
    slide   = document.getElementById('announceSlide');
    tagEl   = document.getElementById('announceTag');
    textEl  = document.getElementById('announceText');
    countEl = document.getElementById('announceCount');
    bar     = document.getElementById('announceBar');
    btnPrev = document.getElementById('announcePrev');
    btnNext = document.getElementById('announceNext');
    btnPlay = document.getElementById('announcePlay');
    ready = true;

    // Cuando termina la barra, pasa al siguiente aviso
    bar.addEventListener('animationend', function (e) {
      if (e.animationName === 'announceFill') go(idx + 1);
    });
    btnPrev.addEventListener('click', function () { go(idx - 1); });
    btnNext.addEventListener('click', function () { go(idx + 1); });
    btnPlay.addEventListener('click', function () { setPaused(!paused); });

    render();
    icons();
  }

  // ───────────────────────────────────────────────────────────────
  // KPIs: los números cuentan hasta su valor al aparecer en pantalla
  // ───────────────────────────────────────────────────────────────
  function countUp(el) {
    var m = /^(\d+(?:\.\d+)?)(.*)$/.exec(el.textContent.trim());
    if (!m) return;
    var end = parseFloat(m[1]);
    var dec = (m[1].split('.')[1] || '').length;
    var tail = m[2];
    var start = null;
    var dur = 900;
    function step(t) {
      if (start === null) start = t;
      var p = Math.min((t - start) / dur, 1);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = (end * e).toFixed(dec) + tail;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function initKpiCount() {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        countUp(entry.target);
      });
    }, { threshold: 0.6 });
    document.querySelectorAll('.kpi-grid .kpi-body .value').forEach(function (el) { io.observe(el); });
  }

  function start() { init(); initKpiCount(); }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
