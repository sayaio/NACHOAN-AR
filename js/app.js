/**
 * Logika Utama WebAR Hologram Food Menu NACHOAN (v2)
 * -------------------------------------------------
 * - `auto-normalize`: Menyeragamkan skala & titik tumpu semua model .glb
 * - `nachoan-targets`: Membangun entitas target MindAR (0..10) secara otomatis dari `AR_TARGETS`
 * - Menampilkan deskripsi menu pada 2D Screen-Space HUD Card (anti gepeng & anti miring)
 * - Menampilkan popup ajakan order website saat target logo (index 9 & 10) terdeteksi
 * - Kontrol interaktif: gesture drag horizontal, zoom, toggle rotasi, dan reset scan
 */

(function initWebARApp() {
  'use strict';

  const DEFAULT_MODEL_SIZE = 1.28;
  const MIN_ZOOM = 0.7;
  const MAX_ZOOM = 2.2;
  const ZOOM_STEP = 0.15;

  const targetHandlers = {
    onFound: null,
    onLost: null,
  };

  /**
   * Menghitung bounding box lokal objek 3D tanpa terpengaruh rotasi/skala marker parent.
   * @param {THREE.Object3D} rootObj
   * @returns {THREE.Box3}
   */
  function getLocalBox3(rootObj) {
    const box = new THREE.Box3();
    const corner = new THREE.Vector3();
    rootObj.updateMatrix();

    function traverseLocal(obj, parentMatrix, isRoot) {
      const localMatrix = new THREE.Matrix4();
      if (isRoot) {
        localMatrix.copy(obj.matrix);
      } else {
        obj.updateMatrix();
        localMatrix.multiplyMatrices(parentMatrix, obj.matrix);
      }

      if (obj.isMesh && obj.geometry) {
        if (!obj.geometry.boundingBox) {
          obj.geometry.computeBoundingBox();
        }
        const geomBox = obj.geometry.boundingBox;
        if (geomBox && !geomBox.isEmpty()) {
          const { min, max } = geomBox;
          for (let ix = 0; ix < 2; ix += 1) {
            for (let iy = 0; iy < 2; iy += 1) {
              for (let iz = 0; iz < 2; iz += 1) {
                corner.set(
                  ix ? max.x : min.x,
                  iy ? max.y : min.y,
                  iz ? max.z : min.z
                );
                corner.applyMatrix4(localMatrix);
                box.expandByPoint(corner);
              }
            }
          }
        }
      }

      for (let i = 0; i < obj.children.length; i += 1) {
        traverseLocal(obj.children[i], localMatrix, false);
      }
    }

    traverseLocal(rootObj, new THREE.Matrix4(), true);
    return box;
  }

  /**
   * Membuat struktur entitas hologram 3D untuk target bertipe 'menu'.
   * Untuk target bertipe 'logo', tidak ada objek 3D yang dibuat.
   */
  function createMenuHologramChildren(targetConfig) {
    const stageEl = document.createElement('a-entity');
    stageEl.className = 'hologram-stage';
    stageEl.setAttribute('rotation', '90 0 0');

    // Piringan cahaya hangat di dasar hologram
    const glowDisc = document.createElement('a-circle');
    glowDisc.setAttribute('radius', '0.58');
    glowDisc.setAttribute('rotation', '-90 0 0');
    glowDisc.setAttribute(
      'material',
      'color: #fde68a; shader: flat; opacity: 0.22; transparent: true; side: double;'
    );
    glowDisc.setAttribute(
      'animation',
      'property: material.opacity; from: 0.16; to: 0.34; dir: alternate; dur: 1600; easing: easeInOutSine; loop: true'
    );

    // Cincin luar kuning amber berdenyut
    const outerRing = document.createElement('a-ring');
    outerRing.setAttribute('radius-inner', '0.57');
    outerRing.setAttribute('radius-outer', '0.63');
    outerRing.setAttribute('rotation', '-90 0 0');
    outerRing.setAttribute(
      'material',
      'color: #f59e0b; shader: flat; opacity: 0.9; transparent: true; side: double;'
    );
    outerRing.setAttribute(
      'animation',
      'property: scale; from: 0.97 0.97 0.97; to: 1.04 1.04 1.04; dir: alternate; dur: 1600; easing: easeInOutSine; loop: true'
    );

    // Cincin aksen crimson di dalam
    const innerRing = document.createElement('a-ring');
    innerRing.setAttribute('radius-inner', '0.43');
    innerRing.setAttribute('radius-outer', '0.455');
    innerRing.setAttribute('position', '0 0.02 0');
    innerRing.setAttribute('rotation', '-90 0 0');
    innerRing.setAttribute(
      'material',
      'color: #c6181f; shader: flat; opacity: 0.85; transparent: true; side: double;'
    );

    // Pembungkus animasi melayang -> rotasi manual -> putar 360 -> model GLB
    const floatEl = document.createElement('a-entity');
    floatEl.className = 'hologram-float';
    floatEl.setAttribute('position', '0 0.12 0');
    floatEl.setAttribute(
      'animation__float',
      'property: position; from: 0 0.10 0; to: 0 0.20 0; dir: alternate; dur: 2200; easing: easeInOutSine; loop: true'
    );

    const manualEl = document.createElement('a-entity');
    manualEl.className = 'hologram-manual';

    const spinEl = document.createElement('a-entity');
    spinEl.className = 'hologram-spin';
    spinEl.setAttribute(
      'animation__spin',
      'property: rotation; from: 0 0 0; to: 0 360 0; dur: 12000; easing: linear; loop: true'
    );

    const modelEl = document.createElement('a-entity');
    modelEl.setAttribute('gltf-model', `#${targetConfig.modelId}`);
    modelEl.setAttribute('auto-normalize', `targetSize: ${DEFAULT_MODEL_SIZE}`);

    spinEl.appendChild(modelEl);
    manualEl.appendChild(spinEl);
    floatEl.appendChild(manualEl);

    stageEl.appendChild(glowDisc);
    stageEl.appendChild(outerRing);
    stageEl.appendChild(innerRing);
    stageEl.appendChild(floatEl);

    return stageEl;
  }

  if (typeof AFRAME !== 'undefined') {
    /**
     * Komponen `auto-normalize`: menyeragamkan ukuran & alas semua model .glb.
     */
    if (!AFRAME.components['auto-normalize']) {
      AFRAME.registerComponent('auto-normalize', {
        schema: {
          targetSize: { type: 'number', default: DEFAULT_MODEL_SIZE },
        },

        init() {
          this.isNormalized = false;
          this.onModelLoaded = this.normalizeModel.bind(this);
          this.el.addEventListener('model-loaded', this.onModelLoaded);

          if (this.el.getObject3D('mesh')) {
            this.normalizeModel();
          }
        },

        normalizeModel() {
          if (this.isNormalized) return;
          const mesh = this.el.getObject3D('mesh');
          if (!mesh || typeof THREE === 'undefined') return;

          mesh.traverse((node) => {
            if (node.isMesh) {
              node.frustumCulled = false;
            }
          });

          const initialBox = getLocalBox3(mesh);
          if (initialBox.isEmpty()) return;

          const size = new THREE.Vector3();
          initialBox.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z);

          if (maxDim > 0) {
            const scaleFactor = this.data.targetSize / maxDim;
            mesh.scale.multiplyScalar(scaleFactor);
            mesh.updateMatrix();
          }

          const normalizedBox = getLocalBox3(mesh);
          const center = new THREE.Vector3();
          normalizedBox.getCenter(center);

          mesh.position.x -= center.x;
          mesh.position.z -= center.z;
          mesh.position.y -= normalizedBox.min.y;
          mesh.updateMatrixWorld(true);

          this.isNormalized = true;
        },

        remove() {
          this.el.removeEventListener('model-loaded', this.onModelLoaded);
        },
      });
    }

    /**
     * Komponen `nachoan-targets`: mendaftarkan seluruh target MindAR (0..10)
     * secara sinkron dari `window.AR_TARGETS` sebelum MindAR mulai melacak.
     */
    if (!AFRAME.components['nachoan-targets']) {
      AFRAME.registerComponent('nachoan-targets', {
        init() {
          const targets = Array.isArray(window.AR_TARGETS)
            ? window.AR_TARGETS
            : [];

          targets.forEach((targetConfig) => {
            const targetEl = document.createElement('a-entity');
            targetEl.className = 'ar-target';
            targetEl.setAttribute(
              'data-target-index',
              String(targetConfig.targetIndex)
            );
            targetEl.setAttribute(
              'mindar-image-target',
              `targetIndex: ${targetConfig.targetIndex}`
            );

            // Hanya target bertipe 'menu' yang merender objek 3D hologram
            if (targetConfig.type === 'menu') {
              targetEl.appendChild(createMenuHologramChildren(targetConfig));
            }

            targetEl.addEventListener('targetFound', () => {
              targetHandlers.onFound?.(targetConfig.targetIndex);
            });

            targetEl.addEventListener('targetLost', () => {
              targetHandlers.onLost?.(targetConfig.targetIndex);
            });

            this.el.appendChild(targetEl);
          });
        },
      });
    }
  }

  /**
   * Deteksi dukungan transisi discrete `display` untuk animasi masuk/keluar lintas browser.
   */
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (
      !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
      !document.body
    ) {
      supportsDisplayTransition = false;
      return false;
    }

    const probe = document.createElement('div');
    probe.style.cssText =
      'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function showElement(el) {
    if (!el) return;
    el.removeAttribute('data-closing');
    el.hidden = false;
  }

  async function hideElement(el) {
    if (!el || el.hidden) return;

    if (canTransitionDisplay()) {
      el.hidden = true;
    } else {
      el.setAttribute('data-closing', '');
    }

    const animations = el.getAnimations ? el.getAnimations() : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((anim) => anim.finished)),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    }

    if (el.hasAttribute('data-closing')) {
      el.removeAttribute('data-closing');
      el.hidden = true;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const sceneEl = document.getElementById('ar-scene');
    const loadingOverlay = document.getElementById('loading-overlay');
    const loadingText = document.getElementById('loading-status-text');
    const retryCameraBtn = document.getElementById('retry-camera-btn');
    const statusPill = document.getElementById('camera-status');
    const statusText = document.getElementById('camera-status-text');
    const reticleEl = document.getElementById('scan-reticle');
    const gestureLayer = document.getElementById('ar-gesture-layer');

    // Elemen 2D Screen-Space HUD Card untuk deskripsi menu
    const menuCardEl = document.getElementById('menu-card');
    const menuTitleEl = document.getElementById('menu-title');
    const menuDescEl = document.getElementById('menu-description');

    const toggleRotateBtn = document.getElementById('toggle-rotate-btn');
    const toggleRotateLabel = document.getElementById('toggle-rotate-label');
    const zoomOutBtn = document.getElementById('zoom-out-btn');
    const zoomInBtn = document.getElementById('zoom-in-btn');
    const resetScanBtn = document.getElementById('reset-scan-btn');

    // Elemen Popup Order Website saat scan Logo Nachoan
    const logoOrderModal = document.getElementById('logo-order-modal');
    const logoOrderTitle = document.getElementById('logo-order-title');
    const logoOrderMessage = document.getElementById('logo-order-message');
    const logoOrderCta = document.getElementById('logo-order-cta');
    const logoOrderCloseBtn = document.getElementById('logo-order-close-btn');

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const state = {
      activeTargetIndex: null,
      activeTargetType: null,
      isAutoRotating: !prefersReducedMotion,
      zoomLevel: 1,
      manualYawByTarget: new Map(),
      isDragging: false,
      lastPointerX: 0,
      activePointerId: null,
    };

    function setCameraStatus(isDetected, label) {
      if (!statusPill || !statusText) return;
      statusPill.classList.toggle('is-detected', isDetected);
      statusText.textContent = label;
    }

    function syncMotionAnimations() {
      const spinEntities = document.querySelectorAll('.hologram-spin');
      spinEntities.forEach((el) => {
        const spinComp = el.components?.animation__spin;
        if (!spinComp) return;
        if (state.isAutoRotating) {
          spinComp.play();
        } else {
          spinComp.pause();
        }
      });

      const floatEntities = document.querySelectorAll('.hologram-float');
      floatEntities.forEach((el) => {
        const floatComp = el.components?.animation__float;
        if (!floatComp) return;
        if (prefersReducedMotion && !state.isAutoRotating) {
          floatComp.pause();
        } else {
          floatComp.play();
        }
      });

      if (toggleRotateLabel) {
        toggleRotateLabel.textContent = state.isAutoRotating
          ? 'Jeda Putar'
          : 'Putar 360°';
      }
      if (toggleRotateBtn) {
        toggleRotateBtn.classList.toggle('is-paused', !state.isAutoRotating);
      }
    }

    function applyTransformToTarget(targetIndex) {
      const targetEl = document.querySelector(
        `.ar-target[data-target-index="${targetIndex}"]`
      );
      if (!targetEl) return;

      const manualEl = targetEl.querySelector('.hologram-manual');
      if (!manualEl) return;

      const yaw = state.manualYawByTarget.get(targetIndex) ?? 0;
      manualEl.setAttribute('rotation', `0 ${yaw.toFixed(2)} 0`);
      const s = state.zoomLevel.toFixed(3);
      manualEl.setAttribute('scale', `${s} ${s} ${s}`);
    }

    function updateZoomButtons() {
      if (zoomOutBtn) {
        zoomOutBtn.disabled = state.zoomLevel <= MIN_ZOOM + 0.001;
      }
      if (zoomInBtn) {
        zoomInBtn.disabled = state.zoomLevel >= MAX_ZOOM - 0.001;
      }
    }

    function renderMenuCard(targetData) {
      if (!targetData) return;
      if (menuTitleEl) menuTitleEl.textContent = targetData.name;
      if (menuDescEl) menuDescEl.textContent = targetData.description;
    }

    function renderLogoOrderPopup(targetData) {
      if (!targetData) return;
      if (logoOrderTitle) logoOrderTitle.textContent = targetData.title;
      if (logoOrderMessage) logoOrderMessage.textContent = targetData.message;
      if (logoOrderCta) {
        logoOrderCta.href = targetData.orderUrl;
        logoOrderCta.textContent = targetData.ctaLabel;
      }
    }

    function handleTargetFound(targetIndex) {
      const targetData = window.getTargetByIndex?.(targetIndex);
      if (!targetData) return;

      state.activeTargetIndex = targetIndex;
      state.activeTargetType = targetData.type;

      if (targetData.type === 'logo') {
        // Sembunyikan kartu makanan bila sedang terbuka, tampilkan popup order website
        hideElement(menuCardEl);
        hideElement(reticleEl);
        renderLogoOrderPopup(targetData);
        showElement(logoOrderModal);
        setCameraStatus(true, 'Logo NACHOAN Terdeteksi');
        return;
      }

      // Target bertipe 'menu': tutup popup logo jika masih ada, tampilkan kartu deskripsi 2D
      hideElement(logoOrderModal);
      hideElement(reticleEl);
      renderMenuCard(targetData);
      showElement(menuCardEl);
      setCameraStatus(true, `${targetData.name} Terdeteksi`);
      applyTransformToTarget(targetIndex);
      syncMotionAnimations();
    }

    function handleTargetLost(targetIndex) {
      if (state.activeTargetIndex !== targetIndex) return;

      // Jika popup logo sedang terbuka, biarkan tetap tampil sampai user klik Tutup
      // agar mudah menekan tombol "Order Sekarang" tanpa harus terus mengarahkan kamera.
      if (state.activeTargetType === 'logo' && logoOrderModal && !logoOrderModal.hidden) {
        state.activeTargetIndex = null;
        state.activeTargetType = null;
        return;
      }

      state.activeTargetIndex = null;
      state.activeTargetType = null;

      setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      hideElement(menuCardEl);
      showElement(reticleEl);
    }

    targetHandlers.onFound = handleTargetFound;
    targetHandlers.onLost = handleTargetLost;

    if (sceneEl) {
      sceneEl.addEventListener('loaded', () => {
        syncMotionAnimations();
        if (loadingText) {
          loadingText.textContent = 'Mengaktifkan kamera AR...';
        }
      });

      sceneEl.addEventListener('arReady', () => {
        syncMotionAnimations();
        hideElement(loadingOverlay);
        setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      });

      sceneEl.addEventListener('arError', () => {
        if (loadingOverlay) {
          loadingOverlay.classList.add('has-error');
        }
        if (loadingText) {
          loadingText.textContent =
            'Kamera tidak dapat diakses. Pastikan izin kamera aktif dan halaman dibuka melalui HTTPS atau localhost.';
        }
        if (retryCameraBtn) {
          retryCameraBtn.hidden = false;
        }
        setCameraStatus(false, 'Kamera tidak tersedia');
      });
    }

    if (retryCameraBtn) {
      retryCameraBtn.addEventListener('click', () => {
        window.location.reload();
      });
    }

    // Drag horizontal pada layar untuk memutar model makanan 3D secara manual
    if (gestureLayer) {
      gestureLayer.addEventListener('pointerdown', (event) => {
        if (
          state.activeTargetIndex === null ||
          state.activeTargetType !== 'menu'
        ) {
          return;
        }
        state.isDragging = true;
        state.activePointerId = event.pointerId;
        state.lastPointerX = event.clientX;
        gestureLayer.setPointerCapture?.(event.pointerId);
      });

      gestureLayer.addEventListener('pointermove', (event) => {
        if (
          !state.isDragging ||
          event.pointerId !== state.activePointerId ||
          state.activeTargetIndex === null ||
          state.activeTargetType !== 'menu'
        ) {
          return;
        }

        const deltaX = event.clientX - state.lastPointerX;
        state.lastPointerX = event.clientX;

        const currentYaw =
          state.manualYawByTarget.get(state.activeTargetIndex) ?? 0;
        const nextYaw = (currentYaw + deltaX * 0.55) % 360;
        state.manualYawByTarget.set(state.activeTargetIndex, nextYaw);
        applyTransformToTarget(state.activeTargetIndex);
      });

      const stopDrag = (event) => {
        if (event.pointerId !== state.activePointerId) return;
        state.isDragging = false;
        state.activePointerId = null;
      };

      gestureLayer.addEventListener('pointerup', stopDrag);
      gestureLayer.addEventListener('pointercancel', stopDrag);
    }

    if (toggleRotateBtn) {
      toggleRotateBtn.addEventListener('click', () => {
        state.isAutoRotating = !state.isAutoRotating;
        syncMotionAnimations();
      });
    }

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', () => {
        state.zoomLevel = Math.min(MAX_ZOOM, state.zoomLevel + ZOOM_STEP);
        updateZoomButtons();
        if (
          state.activeTargetIndex !== null &&
          state.activeTargetType === 'menu'
        ) {
          applyTransformToTarget(state.activeTargetIndex);
        }
      });
    }

    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', () => {
        state.zoomLevel = Math.max(MIN_ZOOM, state.zoomLevel - ZOOM_STEP);
        updateZoomButtons();
        if (
          state.activeTargetIndex !== null &&
          state.activeTargetType === 'menu'
        ) {
          applyTransformToTarget(state.activeTargetIndex);
        }
      });
    }

    if (resetScanBtn) {
      resetScanBtn.addEventListener('click', () => {
        if (
          state.activeTargetIndex !== null &&
          state.activeTargetType === 'menu'
        ) {
          state.manualYawByTarget.set(state.activeTargetIndex, 0);
          state.zoomLevel = 1;
          applyTransformToTarget(state.activeTargetIndex);
          updateZoomButtons();
        }
        state.activeTargetIndex = null;
        state.activeTargetType = null;
        hideElement(menuCardEl);
        showElement(reticleEl);
        setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      });
    }

    if (logoOrderCloseBtn) {
      logoOrderCloseBtn.addEventListener('click', () => {
        state.activeTargetIndex = null;
        state.activeTargetType = null;
        hideElement(logoOrderModal);
        showElement(reticleEl);
        setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      });
    }

    updateZoomButtons();
    syncMotionAnimations();
  });
})();
