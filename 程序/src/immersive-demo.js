import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DemoGesture } from './immersive-gestures.js';
import { demoScreens } from './immersive-screens.js';
import './immersive-demo.css';

const LOADING_SHOW_DELAY_MS = 500;
const LOADING_DURATIONS = [1000, 2000, 3000];

// Imported models may face opposite directions. Read the actual back material
// triangles instead of assuming +Z/-Z means the back for every GLB.
function backDirection(root, side = -.38) {
  const normal = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    const position = geometry.attributes.position;
    if (!position) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = Array.isArray(mesh.material) ? geometry.groups :
      [{ start: 0, count: geometry.index?.count || position.count, materialIndex: 0 }];
    for (const group of groups) {
      if (!/^back(?:\.\d+)?$/i.test(materials[group.materialIndex]?.name || '')) continue;
      for (let i = group.start; i < group.start + group.count; i += 3) {
        const index = j => geometry.index ? geometry.index.getX(j) : j;
        a.fromBufferAttribute(position, index(i)).applyMatrix4(mesh.matrixWorld);
        b.fromBufferAttribute(position, index(i + 1)).applyMatrix4(mesh.matrixWorld);
        c.fromBufferAttribute(position, index(i + 2)).applyMatrix4(mesh.matrixWorld);
        normal.add(b.sub(a).cross(c.sub(a)));
      }
    }
  });
  normal.y = 0;
  if (normal.lengthSq() < 1e-12) normal.set(0, 0, 1);
  normal.normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), normal);
  return normal.addScaledVector(right, side).add(new THREE.Vector3(0, .12, 0));
}

export function createImmersiveDemo({ state, viewport, skuSelect, onSkuChange }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'immersive-demo';
  dialog.setAttribute('aria-label', '沉浸式演示');
  dialog.innerHTML = `
    <div class="demo-tools">
      <span class="demo-tools-title">沉浸式演示</span>
      <select aria-label="演示 SKU"></select>
      <div class="demo-tools-divider" aria-hidden="true"></div>
      <div class="demo-loading-config" data-enabled="true">
        <div class="demo-loading-row">
          <span>模拟 Loading</span>
          <button type="button" class="demo-switch" id="demo-loading-toggle" role="switch" aria-checked="true" aria-label="开关 Loading 动效"></button>
        </div>
        <div class="demo-duration-group" role="group" aria-label="Loading 时长">
          ${LOADING_DURATIONS.map(ms => `<button type="button" class="demo-duration-btn" data-loading-ms="${ms}" aria-pressed="${ms === 2000}">${ms / 1000}s</button>`).join('')}
        </div>
        <p class="demo-loading-hint">前 0.5s 不展示切图，之后展示动效</p>
      </div>
      <div class="demo-tools-divider" aria-hidden="true"></div>
      <button type="button" class="demo-exit">返回工作台</button>
    </div>
    <div class="demo-device">
      <span class="demo-btn demo-btn-action" aria-hidden="true"></span>
      <span class="demo-btn demo-btn-vol-up" aria-hidden="true"></span>
      <span class="demo-btn demo-btn-vol-down" aria-hidden="true"></span>
      <span class="demo-btn demo-btn-power" aria-hidden="true"></span>
      <span class="demo-btn demo-btn-camera" aria-hidden="true"></span>
      <div class="demo-phone" data-screen="detail" data-hero="photo" data-tab="model" data-photo-view="overview">
        ${demoScreens}
        <div class="demo-island" aria-hidden="true"></div>
      </div>
      <div class="demo-touch-cursor" aria-hidden="true"><span></span></div>
    </div>`;
  document.body.append(dialog);
  const app = document.querySelector('#app');
  const device = dialog.querySelector('.demo-device');
  const touchCursor = dialog.querySelector('.demo-touch-cursor');
  const phone = dialog.querySelector('.demo-phone');
  const host = dialog.querySelector('.demo-model');
  const renderLayer = dialog.querySelector('.demo-renderer');
  const select = dialog.querySelector('select');
  const tools = dialog.querySelector('.demo-tools');
  const loadingConfig = dialog.querySelector('.demo-loading-config');
  const loadingToggle = dialog.querySelector('#demo-loading-toggle');
  const durationButtons = [...dialog.querySelectorAll('.demo-duration-btn')];
  const find = selector => phone.querySelector(selector);
  const detail = find('.demo-detail');
  const detailActions = find('.demo-detail-actions');
  const heroPill = find('.demo-hero-pill');
  const photoActionBtn = find('[data-hero-action="photo"]');
  const modelActionBtn = find('[data-hero-action="model"]');
  const modelActionLabel = find('.demo-action-model-label');
  const heroPhotoHit = find('.demo-hero-photo-hit');
  const guide = find('.demo-guide');
  const guideTrigger = find('.demo-guide-trigger');
  const guideClose = find('.demo-guide-close');
  const close = find('.demo-collapse');
  const controlsBar = find('.demo-controls');
  const hint = find('.demo-disclaimer');
  const about = find('.demo-about');
  const aboutClose = find('.demo-about-close');
  const photoPanel = find('.demo-photos');
  const xrayPanel = find('.demo-xray');
  const centerLoading = find('.demo-center-loading');
  const tabs = [...phone.querySelectorAll('.demo-tabs button')];
  const modelTabBtn = find('.demo-tabs button[data-tab="model"]');
  const modelTabLabel = modelTabBtn.querySelector('.demo-tab-label');
  const canvas = state.renderer.domElement;
  const gestures = new DemoGesture();
  const camera = new THREE.PerspectiveCamera(32, 1, .01, 1000);
  let active = false, expanded = false, controls, model, savedFocus;
  let savedControlsEnabled = true, previousSize = new THREE.Vector2();
  let previousAlpha = 1, previousInert = false, fitDistance = 1;
  let transition = null;
  const inlineOffset = .235;
  let frameOffset = inlineOffset;
  let heroMode = 'photo', guideDismissed = false, photoView = 'overview';
  let tab = 'model', aboutOpen = false;
  let sampleMaterials, sampleLoading = false;
  let loadingEnabled = true, loadingDurationMs = 2000;
  let pendingLoading = null;

  function clearLoadingUI() {
    centerLoading.hidden = true;
    modelTabBtn.classList.remove('is-tab-loading');
    modelTabLabel.textContent = '3D外观';
    modelActionBtn.classList.remove('is-hero-loading');
    modelActionLabel.textContent = '3D外观';
  }

  function cancelLoading() {
    if (!pendingLoading) return;
    clearTimeout(pendingLoading.showTimer);
    clearTimeout(pendingLoading.doneTimer);
    cancelAnimationFrame(pendingLoading.rafId);
    pendingLoading = null;
    clearLoadingUI();
  }

  function finishLoadingImmediately() {
    if (!pendingLoading) return;
    const { onComplete } = pendingLoading;
    cancelLoading();
    onComplete();
  }

  function runLoadingTask({ type, onShow, onProgress, onComplete }) {
    cancelLoading();
    if (!loadingEnabled || loadingDurationMs <= 0) {
      onComplete();
      return;
    }
    const total = loadingDurationMs;
    const delay = Math.min(LOADING_SHOW_DELAY_MS, total);
    const task = { type, onComplete, showTimer: 0, doneTimer: 0, rafId: 0 };
    pendingLoading = task;

    if (total > delay) {
      task.showTimer = window.setTimeout(() => {
        if (pendingLoading !== task) return;
        onShow?.();
        if (onProgress) {
          const visibleStart = performance.now();
          const visibleSpan = Math.max(1, total - delay);
          const tick = () => {
            if (pendingLoading !== task) return;
            const ratio = Math.min(1, (performance.now() - visibleStart) / visibleSpan);
            onProgress(ratio);
            if (ratio < 1) task.rafId = requestAnimationFrame(tick);
          };
          task.rafId = requestAnimationFrame(tick);
        }
      }, delay);
    }

    task.doneTimer = window.setTimeout(() => {
      if (pendingLoading !== task) return;
      cancelLoading();
      onComplete();
    }, total);
  }

  function positionHeroPill(instant = false) {
    const activeBtn = heroMode === '3d' ? modelActionBtn : photoActionBtn;
    if (!activeBtn || !heroPill) return;
    if (instant) detailActions.classList.add('no-pill-anim');
    heroPill.style.width = `${activeBtn.offsetWidth}px`;
    heroPill.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    if (instant) {
      heroPill.getBoundingClientRect();
      detailActions.classList.remove('no-pill-anim');
    }
  }

  function syncLoadingControls() {
    loadingConfig.dataset.enabled = String(loadingEnabled);
    loadingToggle.setAttribute('aria-checked', String(loadingEnabled));
    durationButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.loadingMs) === loadingDurationMs));
    });
  }

  function syncView() {
    const onModel = tab === 'model';
    const show3dInline = heroMode === '3d';
    phone.dataset.screen = 'detail';
    phone.dataset.hero = heroMode;
    phone.dataset.tab = tab;
    phone.dataset.photoView = photoView;
    phone.classList.toggle('is-about-open', aboutOpen);
    detail.inert = expanded;
    host.inert = (!expanded && !show3dInline) || (expanded && !onModel) || aboutOpen;
    controlsBar.inert = !expanded || aboutOpen;
    hint.inert = !expanded || !onModel || aboutOpen;
    about.inert = !aboutOpen;
    tools.inert = aboutOpen;
    photoPanel.inert = !expanded || tab !== 'photo';
    xrayPanel.inert = !expanded || tab !== 'xray';
    guide.hidden = guideDismissed || heroMode !== 'photo' || expanded;
    photoActionBtn.setAttribute('aria-pressed', String(heroMode === 'photo'));
    modelActionBtn.setAttribute('aria-pressed', String(heroMode === '3d'));
    hint.setAttribute('aria-expanded', String(aboutOpen));
    tabs.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tab === tab)));
    positionHeroPill();
  }

  function dismissGuide() {
    if (guideDismissed) return;
    guideDismissed = true;
    syncView();
  }

  function setAbout(value) {
    aboutOpen = value;
    gestures.reset();
    syncView();
    (value ? aboutClose : hint).focus({ preventScroll: true });
  }

  function selectTab(value, focus = false, subView = null) {
    const fromAbout = aboutOpen;
    aboutOpen = false;
    tab = value;
    if (subView) photoView = subView;
    gestures.reset();
    syncView();
    if (focus || fromAbout) tabs.find(button => button.dataset.tab === value).focus({ preventScroll: true });
  }

  function requestSelectTab(targetTab, focus = false, subView = null) {
    if (targetTab === 'model' && tab !== 'model') {
      if (pendingLoading?.type === 'tab-to-model') return;
      runLoadingTask({
        type: 'tab-to-model',
        onShow() {
          modelTabBtn.classList.add('is-tab-loading');
          modelTabLabel.textContent = '加载中';
        },
        onComplete() {
          selectTab('model', focus);
        },
      });
      return;
    }
    cancelLoading();
    selectTab(targetTab, focus, subView);
  }

  function requestEnterSmall3D() {
    guideDismissed = true;
    syncView();
    if (heroMode === '3d') return;
    if (pendingLoading?.type === 'enter-small') return;
    runLoadingTask({
      type: 'enter-small',
      onShow() {
        modelActionBtn.classList.add('is-hero-loading');
        modelActionLabel.textContent = '0%';
      },
      onProgress(ratio) {
        modelActionLabel.textContent = `${Math.min(99, Math.round(ratio * 99))}%`;
      },
      onComplete() {
        heroMode = '3d';
        syncView();
        host.focus({ preventScroll: true });
      },
    });
  }

  function requestExpandToModel() {
    if (expanded || transition || pendingLoading?.type === 'small-to-full') return;
    guideDismissed = true;
    runLoadingTask({
      type: 'small-to-full',
      onShow() {
        centerLoading.dataset.position = 'small';
        centerLoading.hidden = false;
      },
      onComplete() {
        heroMode = '3d';
        selectTab('model');
        setExpanded(true);
        host.focus({ preventScroll: true });
      },
    });
  }

  function openFullscreenMedia(targetTab, subView = null) {
    cancelLoading();
    guideDismissed = true;
    selectTab(targetTab, false, subView);
    setExpanded(true);
    tabs.find(item => item.dataset.tab === targetTab)?.focus({ preventScroll: true });
  }

  function requestCollapse() {
    if (!expanded || transition) return;
    if (tab === 'model') {
      if (pendingLoading?.type === 'full-to-small') return;
      runLoadingTask({
        type: 'full-to-small',
        onShow() {
          centerLoading.dataset.position = 'full';
          centerLoading.hidden = false;
        },
        onComplete() {
          heroMode = '3d';
          setExpanded(false);
          selectTab('model');
          positionHeroPill(true);
          host.focus({ preventScroll: true });
        },
      });
      return;
    }
    cancelLoading();
    setExpanded(false);
    positionHeroPill(true);
  }

  function loadSampleTextures() {
    if (sampleLoading || !usesDemoSample()) return;
    sampleLoading = true;
    const loader = new THREE.TextureLoader();
    const faces = ['front', 'back', 'left', 'right', 'top', 'bottom'];
    void Promise.all(faces.map(async face => {
      const map = await loader.loadAsync(`/immersive/flow/texture/${face}.png`);
      map.flipY = false;
      map.colorSpace = THREE.SRGBColorSpace;
      return [face, new THREE.MeshBasicMaterial({ map, toneMapped: false })];
    })).then(materials => { sampleMaterials = new Map(materials); }).catch(error => {
      sampleLoading = false;
      console.warn('沉浸演示示例贴图加载失败', error);
    });
  }

  function usesDemoSample() {
    return state.modelUrl?.split('?')[0] === '/models/SPU-iPhone17ProMax--1d6c00029252.glb';
  }

  function applySampleTextures() {
    // Only the matching untextured demonstration model uses the bundled sample.
    if (!sampleMaterials || !usesDemoSample() || [...state.materialRecords.values()].some(record => record.material.map)) return [];
    const swaps = [];
    const matchFace = material => {
      const name = material.name.toLowerCase().replace(/\.\d+$/, '');
      return sampleMaterials.get(/^back(?:-camera|detal)$/.test(name) ? 'back' : name) || material;
    };
    state.modelRoot.traverse(mesh => {
      if (!mesh.isMesh) return;
      const original = mesh.material;
      swaps.push([mesh, original]);
      mesh.material = Array.isArray(original) ? original.map(matchFace) : matchFace(original);
    });
    return swaps;
  }

  function syncSku() {
    if (select.innerHTML !== skuSelect.innerHTML) select.innerHTML = skuSelect.innerHTML;
    select.value = skuSelect.value;
    select.disabled = skuSelect.disabled;
  }
  new MutationObserver(syncSku).observe(skuSelect, { subtree: true, childList: true, attributes: true });
  select.addEventListener('change', () => onSkuChange(select.value));

  function fit(apply = true) {
    if (!state.modelRoot) return;
    const box = new THREE.Box3().setFromObject(state.modelRoot);
    if (box.isEmpty()) return;
    const center = apply ? box.getCenter(new THREE.Vector3()) : controls.target.clone();
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, .001);
    const direction = camera.position.clone().sub(controls.target).normalize();
    // Measure against a copy: even preparing an animation must not change the
    // live camera orientation or run OrbitControls with pending gesture state.
    const probe = camera.clone();
    probe.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 1);
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let distance = 0;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).sub(center);
        const depth = p.dot(direction);
        distance = Math.max(distance, Math.abs(p.dot(up)) / (tangent * (expanded ? .70 : .334)) + depth,
          Math.abs(p.dot(right)) / (tangent * camera.aspect * .90) + depth);
      }
    }
    if (!apply) return { distance, radius };
    fitDistance = distance;
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.near = radius / 100;
    camera.far = radius * 100;
    controls.target.copy(center);
    controls.minDistance = radius * .25;
    controls.maxDistance = distance * 3;
    camera.updateProjectionMatrix();
    controls.update();
  }
  function rebuildControls() {
    const target = controls.target.clone();
    const position = camera.position.clone();
    const quaternion = camera.quaternion.clone();
    const { minDistance, maxDistance } = controls;
    controls.dispose();
    controls = new OrbitControls(camera, host);
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.enableZoom = expanded;
    controls.rotateSpeed = .65;
    controls.zoomSpeed = .8;
    controls.minDistance = minDistance;
    controls.maxDistance = maxDistance;
    controls.target.copy(target);
    camera.position.copy(position);
    controls.update();
    camera.quaternion.copy(quaternion);
  }
  function resize(refit = true) {
    if (!active) return;
    const { width, height } = renderLayer.getBoundingClientRect();
    camera.aspect = Math.max(1, width) / Math.max(1, height);
    // Render across the whole screen in full view. Shift only the projection,
    // so zoomed geometry is not cut off by an invisible inner canvas edge.
    camera.setViewOffset(Math.max(1, width), Math.max(1, height), 0,
      height * frameOffset, Math.max(1, width), Math.max(1, height));
    state.renderer.setSize(Math.max(1, width), Math.max(1, height), false);
    if (refit) {
      const zoom = expanded ? camera.position.distanceTo(controls.target) / fitDistance : 1;
      fit();
      if (expanded) camera.position.sub(controls.target).multiplyScalar(zoom).add(controls.target);
    }
  }
  // ResizeObserver fires after the small/full layout change. Explicit mode
  // changes already frame the camera; do not overwrite a restored view then.
  let lastWidth = 0, lastHeight = 0;
  function rememberSize() {
    const r = renderLayer.getBoundingClientRect(); lastWidth = r.width; lastHeight = r.height;
  }
  new ResizeObserver(() => {
    const r = renderLayer.getBoundingClientRect();
    if (active && !transition && (r.width !== lastWidth || r.height !== lastHeight)) {
      resize();
      rememberSize();
      positionHeroPill(true);
    }
  }).observe(renderLayer);

  function setExpanded(value) {
    if (!active || value === expanded) return;
    const fromPosition = camera.position.clone();
    const fromTarget = controls.target.clone();
    const quaternion = camera.quaternion.clone();
    const direction = fromPosition.clone().sub(fromTarget).normalize();
    const fromDistance = fromPosition.distanceTo(fromTarget);
    const fromOffset = frameOffset;
    controls.enabled = false;
    controls.dispose();
    host.style.touchAction = 'none';
    gestures.reset();
    transition = null;
    expanded = value;
    phone.classList.toggle('is-expanded', value);
    host.setAttribute('aria-expanded', String(value));
    host.setAttribute('aria-label', value ? '全屏手机，拖动旋转，双指或滚轮缩放' : '旋转手机，点击或双指放大进入全屏');
    close.hidden = !value;
    syncView();
    controls.enableZoom = value;
    frameOffset = value ? .032 : inlineOffset;
    resize(false);
    // Keep the current orbit direction when closing. Returning to the saved
    // opposite view along a straight line can drive the camera through the mesh.
    const framing = fit(false);
    fitDistance = framing.distance;
    controls.minDistance = framing.radius * .25;
    controls.maxDistance = Math.max(framing.distance, fromDistance) * 3;
    if (!value) host.focus({ preventScroll: true });
    transition = {
      started: performance.now(), duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 460,
      target: fromTarget, direction, quaternion, fromDistance, toDistance: framing.distance,
      fromOffset, toOffset: frameOffset,
    };
    controls.enabled = false;
    // The render layer stays full-screen throughout. Only camera distance and
    // projection center animate; a shrinking canvas must never crop the mesh.
    animateTransition();
    rememberSize();
  }
  function animateTransition() {
    if (!transition) return;
    const t = transition;
    const progress = t.duration ? Math.min(1, (performance.now() - t.started) / t.duration) : 1;
    const eased = 1 - (1 - progress) ** 3;
    controls.target.copy(t.target);
    camera.position.copy(t.target).addScaledVector(t.direction,
      THREE.MathUtils.lerp(t.fromDistance, t.toDistance, eased));
    camera.quaternion.copy(t.quaternion);
    frameOffset = THREE.MathUtils.lerp(t.fromOffset, t.toOffset, eased);
    resize(false);
    if (progress === 1) {
      transition = null;
      rebuildControls();
    }
    rememberSize();
  }

  // Capture lets expansion happen before OrbitControls handles pinch movement.
  host.addEventListener('pointerdown', e => {
    if (!transition && !pendingLoading && e.button === 0) gestures.down(e);
  }, true);
  host.addEventListener('pointermove', e => {
    if (!transition && !pendingLoading && gestures.move(e) && !expanded && heroMode === '3d') requestExpandToModel();
  }, true);
  host.addEventListener('pointerup', e => {
    if (!transition && !pendingLoading && gestures.up(e) && !expanded && heroMode === '3d') requestExpandToModel();
  }, true);
  host.addEventListener('pointercancel', e => gestures.up(e, true), true);
  host.addEventListener('lostpointercapture', e => gestures.up(e, true), true);
  host.addEventListener('wheel', e => {
    if (!expanded && heroMode !== '3d') return;
    e.preventDefault();
    if (!transition && !expanded && !pendingLoading) requestExpandToModel();
  }, { passive: false, capture: true });
  host.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && !expanded && heroMode === '3d') {
      e.preventDefault();
      requestExpandToModel();
    }
  });

  // Detail hero photo click -> fullscreen real photo (overview, 图1)
  heroPhotoHit.addEventListener('click', () => openFullscreenMedia('photo', 'overview'));

  // Redrawn hero tab bar clicks
  phone.querySelectorAll('[data-hero-action]').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.dataset.heroAction;
      if (action === 'photo') {
        cancelLoading();
        if (heroMode === '3d') {
          heroMode = 'photo';
          syncView();
        } else {
          openFullscreenMedia('photo', 'overview');
        }
        return;
      }
      if (action === 'detail-photo') {
        openFullscreenMedia('photo', 'detail');
        return;
      }
      if (action === 'xray') {
        openFullscreenMedia('xray');
        return;
      }
      if (action === 'model') {
        if (heroMode !== '3d') requestEnterSmall3D();
        else requestExpandToModel();
      }
    });
  });

  // Onboarding guide clicks
  guideTrigger.addEventListener('click', () => requestEnterSmall3D());
  guideClose.addEventListener('click', e => {
    e.stopPropagation();
    dismissGuide();
  });

  // Photo screen top sub-tabs (概括 图1 ↔ 细节 图2)
  phone.querySelectorAll('[data-photo-subtab]').forEach(button => {
    button.addEventListener('click', () => {
      photoView = button.dataset.photoSubtab;
      syncView();
    });
  });

  // Fullscreen real bottom tabs & controls
  tabs.forEach(button => button.addEventListener('click', () => {
    const target = button.dataset.tab;
    requestSelectTab(target, false, target === 'photo' ? 'overview' : null);
  }));
  close.addEventListener('click', () => requestCollapse());
  hint.addEventListener('click', () => setAbout(true));
  aboutClose.addEventListener('click', () => setAbout(false));
  find('.demo-info-scrim').addEventListener('click', () => setAbout(false));
  find('.demo-about-photo').addEventListener('click', () => requestSelectTab('photo', false, 'overview'));
  find('.demo-xray-link').addEventListener('click', () => requestSelectTab('photo', true, 'overview'));
  find('.demo-detail-back').addEventListener('click', exit);
  dialog.querySelector('.demo-exit').addEventListener('click', exit);

  // Loading simulation debug panel controls
  loadingToggle.addEventListener('click', () => {
    loadingEnabled = !loadingEnabled;
    syncLoadingControls();
    if (!loadingEnabled && pendingLoading) finishLoadingImmediately();
  });
  durationButtons.forEach(button => {
    button.addEventListener('click', () => {
      loadingDurationMs = Number(button.dataset.loadingMs);
      syncLoadingControls();
    });
  });

  // Circular translucent light-blue operation cursor inside the device mockup
  function hideTouchCursor() {
    touchCursor.classList.remove('is-visible', 'is-pressed');
    device.classList.remove('has-touch-cursor');
  }

  function updateTouchCursor(e) {
    if (!active || e.pointerType !== 'mouse') {
      hideTouchCursor();
      return;
    }
    const rect = device.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left && e.clientX <= rect.right &&
      e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (!inside) {
      hideTouchCursor();
      return;
    }
    touchCursor.style.transform = `translate3d(${e.clientX - rect.left}px, ${e.clientY - rect.top}px, 0)`;
    touchCursor.classList.add('is-visible');
    device.classList.add('has-touch-cursor');
  }

  window.addEventListener('pointermove', updateTouchCursor, true);
  window.addEventListener('pointerdown', e => {
    if (!active || e.pointerType !== 'mouse') return;
    updateTouchCursor(e);
    if (touchCursor.classList.contains('is-visible')) touchCursor.classList.add('is-pressed');
  }, true);
  window.addEventListener('pointerup', () => touchCursor.classList.remove('is-pressed'), true);
  window.addEventListener('pointercancel', hideTouchCursor, true);
  window.addEventListener('blur', hideTouchCursor);
  document.addEventListener('mouseleave', hideTouchCursor);

  dialog.addEventListener('cancel', e => {
    e.preventDefault();
    if (aboutOpen) setAbout(false);
    else if (pendingLoading) cancelLoading();
    else if (expanded) requestCollapse();
    else if (!guideDismissed && heroMode === 'photo') dismissGuide();
    else exit();
  });

  function open() {
    if (active || !state.modelRoot) return;
    cancelLoading();
    savedFocus = document.activeElement;
    previousSize = state.renderer.getSize(new THREE.Vector2());
    previousAlpha = state.renderer.getClearAlpha();
    savedControlsEnabled = state.controls.enabled;
    previousInert = app.inert;
    app.inert = true;
    state.controls.enabled = false;
    active = true; expanded = false;
    heroMode = 'photo'; guideDismissed = false; photoView = 'overview';
    tab = 'model'; aboutOpen = false;
    frameOffset = inlineOffset;
    transition = null;
    phone.classList.remove('is-expanded'); close.hidden = true;
    host.setAttribute('aria-expanded', 'false');
    host.setAttribute('aria-label', '旋转手机，点击或双指放大进入全屏');
    gestures.reset(); syncSku(); syncLoadingControls();
    syncView();
    dialog.showModal();
    requestAnimationFrame(() => positionHeroPill(true));
    loadSampleTextures();
    renderLayer.append(canvas);
    controls = new OrbitControls(camera, host);
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.rotateSpeed = .65;
    controls.zoomSpeed = .8;
    controls.target.set(0, 0, 0);
    camera.position.copy(backDirection(state.modelRoot, usesDemoSample() ? .44 : undefined));
    camera.lookAt(controls.target);
    model = state.modelRoot;
    resize(false); fit(); rememberSize();
    photoActionBtn.focus({ preventScroll: true });
  }
  function exit() {
    if (!active) return;
    hideTouchCursor();
    cancelLoading();
    transition = null;
    controls.dispose(); gestures.reset();
    canvas.style.touchAction = 'none';
    viewport.append(canvas);
    state.renderer.setSize(Math.max(1, viewport.clientWidth || previousSize.x),
      Math.max(1, viewport.clientHeight || previousSize.y), false);
    state.camera.aspect = Math.max(1, viewport.clientWidth) / Math.max(1, viewport.clientHeight);
    state.camera.updateProjectionMatrix();
    state.renderer.setClearAlpha(previousAlpha);
    state.controls.enabled = savedControlsEnabled;
    app.inert = previousInert;
    active = false; expanded = false;
    dialog.close(); savedFocus?.focus({ preventScroll: true });
  }
  function render() {
    if (!active) return;
    animateTransition();
    if (model !== state.modelRoot) { model = state.modelRoot; fit(); }
    if (select.value !== skuSelect.value || select.disabled !== skuSelect.disabled) syncSku();
    if (!expanded && phone.dataset.hero === 'photo') return;
    const swaps = applySampleTextures();
    const background = state.scene.background;
    const helpers = [state.grid, state.axes].filter(Boolean).map(object => [object, object.visible]);
    try {
      state.scene.background = null;
      helpers.forEach(([object]) => { object.visible = false; });
      state.renderer.setClearAlpha(0);
      // enabled=false does not stop OrbitControls.update() from moving a
      // camera. The animation owns the camera exclusively until it finishes.
      if (!transition) controls.update();
      state.renderer.render(state.scene, camera);
    } finally {
      swaps.forEach(([mesh, material]) => { mesh.material = material; });
      state.scene.background = background;
      helpers.forEach(([object, visible]) => { object.visible = visible; });
      state.renderer.setClearAlpha(previousAlpha);
    }
  }
  return { open, render, get active() { return active; } };
}
