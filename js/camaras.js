// =====================================================================
// CÁMARAS — Render CCTV + Carrusel (cámaras y KPIs)
// =====================================================================

/** Estado del carrusel por contenedor. */
const CAM_CAROUSEL = {
  monitorGrid:     { mode: 'grid', index: 0, timer: null, cardSel: '.camera-card' },
  camerasFullGrid: { mode: 'grid', index: 0, timer: null, cardSel: '.camera-card' },
  kpiGrid:         { mode: 'grid', index: 0, timer: null, cardSel: '.kpi-card' }
};

const AUTO_MS = 3500; // auto-avance Coverflow / 3D

/** Asigna una escena a cada cámara (por tipo/ubicación). */
function getSceneForCamera(cam) {
  if (cam.scene) return cam.scene;
  const n = (cam.name || '').toLowerCase();
  if (n.includes('parque'))   return 'park';
  if (n.includes('comercio')) return 'shop';
  if (n.includes('mercado'))  return 'market';
  if (cam.icon === 'truck')   return 'vehicle';
  return 'street';
}

/** Genera el HTML de una tarjeta de cámara con feed CCTV animado. */
function cameraCardHTML(cam) {
  const isUnit = cam.icon === 'truck';
  const sceneType = getSceneForCamera(cam);
  const scene = { ...cam, scene: sceneType };

  const statusLabel = {
    online:  'En línea',
    warning: 'Señal débil',
    offline: 'Fuera de línea'
  }[cam.status] || 'En línea';

  const secondAction = isUnit
    ? `<button class="camera-btn secondary" data-action="contact-unit" data-id="${cam.id}" type="button">
         <i data-lucide="message-square"></i> Contactar
       </button>`
    : cam.status === 'online'
      ? `<button class="camera-btn secondary" data-action="camera-ptz" data-id="${cam.id}" type="button">
           <i data-lucide="rotate-cw"></i> PTZ
         </button>`
      : `<button class="camera-btn secondary" data-action="camera-diagnose" data-id="${cam.id}" type="button">
           <i data-lucide="wrench"></i> Diagnóstico
         </button>`;

  const primaryLabel  = isUnit ? 'Ver Ruta' : 'Ver en Vivo';
  const primaryIcon   = isUnit ? 'navigation' : 'play';
  const primaryAction = isUnit ? 'view-route' : 'view-live';

  return `
    <article class="camera-card" data-cam-id="${escapeHtml(cam.id)}">
      <div class="camera-preview">
        <span class="camera-status-badge ${cam.status}">
          <span class="dot"></span> ${statusLabel}
        </span>
        <span class="camera-live-tag">
          <span class="dot"></span> EN VIVO
        </span>
        ${getCCTVFeedHTML(scene)}
      </div>
      <div class="camera-info">
        <div class="cam-id">
          <strong>${escapeHtml(cam.id)} · ${escapeHtml(cam.name)}</strong>
          <span>${escapeHtml(cam.type)}</span>
        </div>
        <div class="cam-location">
          <i data-lucide="map-pin"></i>
          ${escapeHtml(cam.location)}
        </div>
        <div class="cam-meta">
          <span>${escapeHtml(cam.zone)}</span>
          <span class="divider"></span>
          <span>${escapeHtml(cam.specs || cam.quality)}</span>
        </div>
        <div class="camera-actions">
          <button class="camera-btn primary" data-action="${primaryAction}" data-id="${cam.id}" type="button">
            <i data-lucide="${primaryIcon}"></i> ${primaryLabel}
          </button>
          ${secondAction}
        </div>
        <button class="camera-request-btn" data-action="request-recording" data-id="${cam.id}" type="button">
          <i class="fa-solid fa-circle-plus" aria-hidden="true"></i> Solicitar Grabación
        </button>
      </div>
    </article>
  `;
}

/**
 * Envuelve un grid existente en la estructura del carrusel si aún no lo está.
 */
function ensureCarouselHost(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return null;

  let host = grid.closest('.cam-carousel-host');
  if (host) return host;

  host = document.createElement('div');
  host.className = 'cam-carousel-host';
  host.dataset.mode = (CAM_CAROUSEL[gridId] || {}).mode || 'grid';
  host.dataset.grid = gridId;
  host.dataset.autoplay = '1';

  const stage = document.createElement('div');
  stage.className = 'cam-carousel-stage';

  grid.parentNode.insertBefore(host, grid);
  stage.appendChild(grid);
  host.appendChild(stage);

  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'cam-carousel-nav prev';
  prev.setAttribute('aria-label', 'Anterior');
  prev.innerHTML = '<i data-lucide="chevron-left"></i>';
  prev.dataset.camNav = 'prev';
  prev.dataset.grid = gridId;

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'cam-carousel-nav next';
  next.setAttribute('aria-label', 'Siguiente');
  next.innerHTML = '<i data-lucide="chevron-right"></i>';
  next.dataset.camNav = 'next';
  next.dataset.grid = gridId;

  const dots = document.createElement('div');
  dots.className = 'cam-carousel-dots';
  dots.dataset.grid = gridId;

  host.appendChild(prev);
  host.appendChild(next);
  host.appendChild(dots);

  // Pausar marquee / autoplay al interactuar con una tarjeta
  host.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.camera-card, .kpi-card, button, a, input')) {
      pauseCarousel(gridId, 6000);
    }
  });

  return host;
}

function getCards(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return [];
  const sel = (CAM_CAROUSEL[gridId] || {}).cardSel || '.camera-card';
  // Solo originales (sin clones del marquee)
  return Array.from(grid.querySelectorAll(sel + ':not([data-clone])'));
}

function updateCarouselDots(gridId) {
  const host = document.querySelector(`.cam-carousel-host[data-grid="${gridId}"]`);
  if (!host) return;
  const dots = host.querySelector('.cam-carousel-dots');
  if (!dots) return;

  const n = getCards(gridId).length;
  const idx = (CAM_CAROUSEL[gridId] || {}).index || 0;
  dots.innerHTML = Array.from({ length: n }, (_, i) =>
    `<button type="button" class="cam-carousel-dot${i === idx ? ' active' : ''}"
             data-cam-dot="${i}" data-grid="${gridId}" aria-label="Ir a ítem ${i + 1}"></button>`
  ).join('');
}

/** Prepara clones para marquee infinito en modo Grid. */
function setupGridMarquee(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  const sel = (CAM_CAROUSEL[gridId] || {}).cardSel || '.camera-card';

  // Quitar clones previos
  grid.querySelectorAll('[data-clone]').forEach(n => n.remove());

  const originals = Array.from(grid.querySelectorAll(sel + ':not([data-clone])'));
  if (originals.length < 2) return;

  // Duplicar para loop seamless (translateX -50%)
  originals.forEach(node => {
    const clone = node.cloneNode(true);
    clone.setAttribute('data-clone', '1');
    clone.setAttribute('aria-hidden', 'true');
    // Evitar IDs duplicados
    clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    grid.appendChild(clone);
  });
}

function clearGridMarquee(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.querySelectorAll('[data-clone]').forEach(n => n.remove());
}

function applyCoverflow(gridId) {
  const cards = getCards(gridId);
  const n = cards.length;
  if (!n) return;

  const state = CAM_CAROUSEL[gridId];
  const idx = ((state.index % n) + n) % n;
  state.index = idx;

  const gap = gridId === 'kpiGrid' ? 180 : 210;
  const scaleStep = 0.12;
  const rotY = 42;

  cards.forEach((card, i) => {
    let offset = i - idx;
    if (offset > n / 2) offset -= n;
    if (offset < -n / 2) offset += n;

    const abs = Math.abs(offset);
    const x = offset * gap;
    const scale = Math.max(0.72, 1 - abs * scaleStep);
    const ry = offset * -rotY;
    const z = -abs * 80;

    card.classList.remove('is-center', 'is-side', 'is-far', 'is-hidden', 'is-front');
    if (abs === 0) card.classList.add('is-center');
    else if (abs === 1) card.classList.add('is-side');
    else if (abs === 2) card.classList.add('is-far');
    else card.classList.add('is-hidden');

    card.style.transform = `translateX(${x}px) translateZ(${z}px) rotateY(${ry}deg) scale(${scale})`;
  });

  updateCarouselDots(gridId);
}

function applyCarousel3D(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  const cards = getCards(gridId);
  const n = cards.length;
  if (!n) return;

  const state = CAM_CAROUSEL[gridId];
  const idx = ((state.index % n) + n) % n;
  state.index = idx;

  const cardW = gridId === 'kpiGrid' ? 260 : 280;
  const theta = 360 / n;
  const radius = Math.round((cardW / 2) / Math.tan(Math.PI / n)) + 40;

  const rot = -idx * theta;
  grid.style.transform = `translateZ(-${radius}px) rotateY(${rot}deg)`;

  cards.forEach((card, i) => {
    const angle = i * theta;
    card.style.transform = `rotateY(${angle}deg) translateZ(${radius}px)`;
    card.classList.toggle('is-front', i === idx);
    card.classList.remove('is-center', 'is-side', 'is-far', 'is-hidden');
  });

  updateCarouselDots(gridId);
}

function resetCardTransforms(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.style.transform = '';
  const sel = (CAM_CAROUSEL[gridId] || {}).cardSel || '.camera-card';
  grid.querySelectorAll(sel).forEach(card => {
    card.style.transform = '';
    card.classList.remove('is-center', 'is-side', 'is-far', 'is-hidden', 'is-front');
  });
}

function stopAutoTimer(gridId) {
  const state = CAM_CAROUSEL[gridId];
  if (state && state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

function startAutoTimer(gridId) {
  const state = CAM_CAROUSEL[gridId];
  if (!state) return;
  stopAutoTimer(gridId);
  if (state.mode === 'grid') return; // marquee CSS se encarga

  state.timer = setInterval(() => {
    const host = document.querySelector(`.cam-carousel-host[data-grid="${gridId}"]`);
    if (host && (host.matches(':hover') || host.classList.contains('is-paused'))) return;
    navCarousel(gridId, 'next');
  }, AUTO_MS);
}

function pauseCarousel(gridId, ms) {
  const host = document.querySelector(`.cam-carousel-host[data-grid="${gridId}"]`);
  if (!host) return;
  host.classList.add('is-paused');
  clearTimeout(host._pauseT);
  host._pauseT = setTimeout(() => {
    host.classList.remove('is-paused');
  }, ms || 5000);
}

function applyCarouselMode(gridId) {
  const host = ensureCarouselHost(gridId);
  if (!host) return;

  const state = CAM_CAROUSEL[gridId] || { mode: 'grid', index: 0 };
  host.dataset.mode = state.mode;
  // Marquee automático solo en la vista completa de cámaras (no KPIs ni dashboard)
  const allowMarquee = state.mode === 'grid' && gridId === 'camerasFullGrid';
  host.dataset.autoplay = allowMarquee ? '1' : '0';

  document.querySelectorAll(`.cam-mode-btn[data-grid="${gridId}"]`).forEach(btn => {
    btn.classList.toggle('active', btn.dataset.camMode === state.mode);
  });

  stopAutoTimer(gridId);

  if (state.mode === 'grid') {
    resetCardTransforms(gridId);
    if (allowMarquee) setupGridMarquee(gridId);
    else clearGridMarquee(gridId);
    const dots = host.querySelector('.cam-carousel-dots');
    if (dots) dots.innerHTML = '';
  } else {
    clearGridMarquee(gridId);
    if (state.mode === 'coverflow') {
      const grid = document.getElementById(gridId);
      if (grid) grid.style.transform = '';
      applyCoverflow(gridId);
    } else if (state.mode === 'carousel3d') {
      applyCarousel3D(gridId);
    }
    startAutoTimer(gridId);
  }

  if (typeof refreshIcons === 'function') refreshIcons();
}

function setCamViewMode(gridId, mode) {
  if (!CAM_CAROUSEL[gridId]) {
    CAM_CAROUSEL[gridId] = { mode: 'grid', index: 0, timer: null, cardSel: '.camera-card' };
  }
  CAM_CAROUSEL[gridId].mode = mode;
  CAM_CAROUSEL[gridId].index = 0;
  applyCarouselMode(gridId);
}

function navCarousel(gridId, dirOrIndex) {
  const state = CAM_CAROUSEL[gridId];
  if (!state || state.mode === 'grid') return;
  const n = getCards(gridId).length;
  if (!n) return;

  if (typeof dirOrIndex === 'number') {
    state.index = ((dirOrIndex % n) + n) % n;
  } else if (dirOrIndex === 'prev') {
    state.index = (state.index - 1 + n) % n;
  } else {
    state.index = (state.index + 1) % n;
  }

  if (state.mode === 'coverflow') applyCoverflow(gridId);
  else if (state.mode === 'carousel3d') applyCarousel3D(gridId);
}

/** Renderiza el grid de cámaras en el dashboard. */
function renderDashboardCameras() {
  const grid = document.getElementById('monitorGrid');
  if (!grid) return;
  grid.innerHTML = APP.cameras.map(cameraCardHTML).join('');
  ensureCarouselHost('monitorGrid');
  applyCarouselMode('monitorGrid');
  refreshIcons();
  updateCCTVTimestamps();
}

/** Renderiza el grid completo en la vista de cámaras. */
function renderFullCameras() {
  const grid = document.getElementById('camerasFullGrid');
  if (!grid) return;
  grid.innerHTML = APP.cameras.map(cameraCardHTML).join('');
  ensureCarouselHost('camerasFullGrid');
  applyCarouselMode('camerasFullGrid');
  refreshIcons();
  updateCCTVTimestamps();
}

/** Inicializa el carrusel de KPIs (contenido ya está en el HTML). */
function initKpiCarousel() {
  const grid = document.getElementById('kpiGrid');
  if (!grid) return;
  ensureCarouselHost('kpiGrid');
  applyCarouselMode('kpiGrid');
  if (typeof refreshIcons === 'function') refreshIcons();
}

/** Abre el modal de vista en vivo con la escena correspondiente. */
function openCameraLive(id) {
  const cam = APP.cameras.find(c => c.id === id);
  if (!cam) return;

  const sceneType = getSceneForCamera(cam);
  const scene = { ...cam, scene: sceneType };

  const view = document.getElementById('cameraLiveView');
  if (view) {
    view.innerHTML = `
      <div class="cctv-feed" data-camera="${escapeHtml(cam.id)}" data-status="${cam.status}" style="border-radius:8px;">
        ${getCCTVSceneHTML(sceneType)}
        <div class="cctv-scanlines"></div>
        <div class="cctv-noise"></div>
        <div class="cctv-vignette"></div>
        <div class="cctv-hud">
          <div class="cctv-hud-tl"><span>● CAM ${escapeHtml(cam.id)}</span></div>
          <div class="cctv-hud-tr"><span class="cctv-rec-dot"></span><span>REC</span></div>
          <div class="cctv-hud-bl"><span data-cctv-timestamp>--</span></div>
          <div class="cctv-hud-br"><span>${escapeHtml(cam.quality)}</span></div>
        </div>
        <div class="cctv-offline-overlay">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round">
            <path d="M18 6l-12 12M6 6l12 12"/>
          </svg>
          <span>SIN SEÑAL</span>
        </div>
      </div>
    `;
    updateCCTVTimestamps();
  }

  const info = document.getElementById('cameraLiveInfo');
  if (info) {
    info.textContent = `${cam.id} · ${cam.name} · ${cam.quality} · ${cam.zone}`;
  }

  openModal('modalCamera');
}

/** Manejador de acciones de cámara. */
function handleCameraAction(action, id) {
  const cam = APP.cameras.find(c => c.id === id);
  if (!cam && action !== 'camera-ptz') return;

  switch (action) {
    case 'view-live':
      openCameraLive(id);
      break;
    case 'view-route':
      showToast(`🗺️ Mostrando ruta de ${cam.name}`, 'success');
      if (leafletMap) leafletMap.setView([cam.lat, cam.lng], 17);
      break;
    case 'camera-ptz':
      showToast('🎮 Control PTZ activado. Use las flechas para mover.', 'info');
      break;
    case 'camera-diagnose':
      showToast(`🔧 Ejecutando diagnóstico de ${cam.name}...`, 'info');
      setTimeout(() => showToast(`✓ ${cam.name} — Ping 12 ms · Sin errores`, 'success'), 1200);
      break;
    case 'camera-snapshot':
      showToast('📸 Captura guardada en Descargas', 'success');
      break;
    case 'contact-unit':
      showToast(`📞 Llamando a ${cam.name}...`, 'info');
      setTimeout(() => showToast(`✓ Conexión establecida con ${cam.name}`, 'success'), 900);
      break;
  }
}

/** Delegación de eventos para acciones de cámara + carrusel. */
function initCameraActions() {
  document.addEventListener('click', (e) => {
    const modeBtn = e.target.closest('[data-cam-mode]');
    if (modeBtn) {
      setCamViewMode(modeBtn.dataset.grid, modeBtn.dataset.camMode);
      return;
    }

    const navBtn = e.target.closest('[data-cam-nav]');
    if (navBtn) {
      pauseCarousel(navBtn.dataset.grid, 8000);
      navCarousel(navBtn.dataset.grid, navBtn.dataset.camNav);
      return;
    }

    const dotBtn = e.target.closest('[data-cam-dot]');
    if (dotBtn) {
      pauseCarousel(dotBtn.dataset.grid, 8000);
      navCarousel(dotBtn.dataset.grid, parseInt(dotBtn.dataset.camDot, 10));
      return;
    }

    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const cameraActions = ['view-live', 'view-route', 'camera-ptz', 'camera-diagnose', 'camera-snapshot', 'contact-unit'];
    if (cameraActions.includes(action)) {
      handleCameraAction(action, id);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const activeHost = document.querySelector('.cam-carousel-host[data-mode="coverflow"], .cam-carousel-host[data-mode="carousel3d"]');
    if (!activeHost) return;
    if (e.target.closest('input, textarea, select, [contenteditable]')) return;
    const gridId = activeHost.dataset.grid;
    pauseCarousel(gridId, 8000);
    navCarousel(gridId, e.key === 'ArrowLeft' ? 'prev' : 'next');
  });

  // Inicializar KPIs tras el DOM listo
  initKpiCarousel();
}
