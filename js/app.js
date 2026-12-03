/**
 * Logika Utama WebAR Hologram Food Menu (NACHOAN Theme)
 * -----------------------------------------------------
 * - `auto-normalize`: Menyeragamkan ukuran & titik tumpu seluruh model .glb
 * - `hologram-menu-card`: Merender detail menu (nama, kategori, kalori, deskripsi, komposisi)
 *   langsung sebagai panel hologram 3D di dalam scene AR agar tidak menghalangi pandangan
 * - `look-at-camera`: Menjaga panel hologram menu selalu menghadap kamera dengan rapi
 * - Kontrol interaktif: drag horizontal untuk memutar 3D, zoom, jeda/putar 360°, dan reset scan
 */

(function initWebARApp() {
  'use strict';

  const DEFAULT_MODEL_SIZE = 1.28;
  const MIN_ZOOM = 0.7;
  const MAX_ZOOM = 2.2;
  const ZOOM_STEP = 0.15;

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
   * Helper menggambar persegi panjang membulat di Canvas 2D.
   */
  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /**
   * Membungkus teks ke beberapa baris sesuai lebar maksimal canvas.
   */
  function wrapTextLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let currentLine = '';

    for (let i = 0; i < words.length; i += 1) {
      const word = words[i];
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
    return lines;
  }

  /**
   * Merender kartu detail menu bergaya NACHOAN (krim hangat, merah crimson, emas cheddar)
   * ke dalam elemen <canvas> untuk dijadikan tekstur hologram 3D.
   */
  function drawHologramMenuCanvas(canvas, menu) {
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx || !menu) return;

    ctx.clearRect(0, 0, W, H);

    const pad = 28;
    const cardX = pad;
    const cardY = pad;
    const cardW = W - pad * 2;
    const cardH = H - pad * 2;

    // Aura cahaya hologram hangat
    ctx.save();
    ctx.shadowColor = 'rgba(245, 158, 11, 0.36)';
    ctx.shadowBlur = 26;
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 36);
    const bgGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    bgGrad.addColorStop(0, 'rgba(255, 249, 242, 0.94)');
    bgGrad.addColorStop(1, 'rgba(253, 238, 222, 0.90)');
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.restore();

    // Garis scanline hologram sangat halus di dalam kartu
    ctx.save();
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 36);
    ctx.clip();
    ctx.fillStyle = 'rgba(198, 24, 31, 0.025)';
    for (let y = cardY; y < cardY + cardH; y += 10) {
      ctx.fillRect(cardX, y, cardW, 3);
    }
    // Aksen bar atas merah-oranye
    const topBarGrad = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
    topBarGrad.addColorStop(0, '#C6181F');
    topBarGrad.addColorStop(0.55, '#EA580C');
    topBarGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = topBarGrad;
    ctx.fillRect(cardX, cardY, cardW, 10);
    ctx.restore();

    // Border gradasi hologram hangat
    const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    borderGrad.addColorStop(0, 'rgba(198, 24, 31, 0.85)');
    borderGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.85)');
    borderGrad.addColorStop(1, 'rgba(198, 24, 31, 0.85)');
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 36);
    ctx.lineWidth = 3;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    // Siku sudut hologram halus
    const bLen = 28;
    const bOff = 12;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    // Kiri atas
    ctx.beginPath();
    ctx.moveTo(cardX - bOff, cardY + bLen);
    ctx.lineTo(cardX - bOff, cardY - bOff);
    ctx.lineTo(cardX + bLen, cardY - bOff);
    ctx.stroke();
    // Kanan bawah
    ctx.beginPath();
    ctx.moveTo(cardX + cardW - bLen, cardY + cardH + bOff);
    ctx.lineTo(cardX + cardW + bOff, cardY + cardH + bOff);
    ctx.lineTo(cardX + cardW + bOff, cardY + cardH - bLen);
    ctx.stroke();

    const innerX = cardX + 44;
    const innerW = cardW - 88;
    let cursorY = cardY + 52;

    // 1. Baris Badge: Kategori (kiri) + Kalori (kanan)
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    const catText = String(menu.category || '').toUpperCase();
    const catTextW = ctx.measureText(catText).width;
    const catPillW = catTextW + 40;
    const pillH = 44;

    roundRectPath(ctx, innerX, cursorY, catPillW, pillH, 22);
    ctx.fillStyle = '#C6181F';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(catText, innerX + 20, cursorY + pillH / 2 + 1);

    // Badge Kalori di kanan
    const calText = String(menu.calories || '');
    ctx.font = '700 23px "Plus Jakarta Sans", system-ui, sans-serif';
    const calTextW = ctx.measureText(calText).width;
    const calPillW = calTextW + 66;
    const calX = innerX + innerW - calPillW;

    roundRectPath(ctx, calX, cursorY, calPillW, pillH, 22);
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#F59E0B';
    ctx.stroke();

    // Ikon api sederhana di dalam badge kalori
    ctx.save();
    ctx.translate(calX + 18, cursorY + 10);
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.bezierCurveTo(13, 6, 19, 9, 19, 15);
    ctx.bezierCurveTo(19, 20, 15, 24, 10, 24);
    ctx.bezierCurveTo(5, 24, 1, 20, 1, 15);
    ctx.bezierCurveTo(1, 10, 5, 6, 11, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#9A3412';
    ctx.fillText(calText, calX + 46, cursorY + pillH / 2 + 1);

    cursorY += pillH + 28;

    // 2. Nama Menu
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 54px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#1F1A17';
    ctx.fillText(menu.name || '', innerX, cursorY + 42);
    cursorY += 62;

    // 3. Deskripsi Singkat
    ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#5C4E45';
    const descLines = wrapTextLines(ctx, menu.description, innerW).slice(0, 2);
    descLines.forEach((line, idx) => {
      ctx.fillText(line, innerX, cursorY + 24 + idx * 35);
    });
    cursorY += descLines.length * 35 + 24;

    // Garis pemisah tipis
    ctx.fillStyle = 'rgba(198, 24, 31, 0.16)';
    ctx.fillRect(innerX, cursorY, innerW, 2);
    cursorY += 26;

    // 4. Komposisi / Bahan (pills)
    ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#C6181F';
    ctx.fillText('KOMPOSISI UTAMA', innerX, cursorY + 14);
    cursorY += 32;

    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const ingredients = Array.isArray(menu.ingredients) ? menu.ingredients : [];
    let pillX = innerX;
    let pillY = cursorY;
    const ingPillH = 42;
    const gapX = 12;
    const gapY = 12;

    for (let i = 0; i < ingredients.length; i += 1) {
      const label = ingredients[i];
      const textW = ctx.measureText(label).width;
      const boxW = Math.min(textW + 30, innerW);

      if (pillX + boxW > innerX + innerW && pillX > innerX) {
        pillX = innerX;
        pillY += ingPillH + gapY;
      }
      if (pillY + ingPillH > cardY + cardH - 22) break;

      roundRectPath(ctx, pillX, pillY, boxW, ingPillH, 21);
      ctx.fillStyle = '#FFF0E3';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(198, 24, 31, 0.28)';
      ctx.stroke();

      ctx.fillStyle = '#7C2D12';
      ctx.fillText(label, pillX + 15, pillY + ingPillH / 2 + 1);

      pillX += boxW + gapX;
    }
  }

  if (typeof AFRAME !== 'undefined') {
    /**
     * Komponen `auto-normalize`: menyeragamkan ukuran dan alas model 3D (.glb).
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
     * Komponen `hologram-menu-card`: merender info menu ke tekstur canvas 3D pada <a-plane>.
     */
    if (!AFRAME.components['hologram-menu-card']) {
      AFRAME.registerComponent('hologram-menu-card', {
        schema: {
          targetIndex: { type: 'int', default: 0 },
        },

        init() {
          this.canvas = document.createElement('canvas');
          this.canvas.width = 1080;
          this.canvas.height = 640;
          this.texture = null;

          this.renderCardTexture();
          if (document.fonts?.ready) {
            document.fonts.ready.then(() => {
              this.renderCardTexture();
            });
          }
        },

        renderCardTexture() {
          if (typeof THREE === 'undefined') return;
          const menu = window.getMenuByTargetIndex?.(this.data.targetIndex);
          if (!menu) return;

          drawHologramMenuCanvas(this.canvas, menu);

          if (!this.texture) {
            this.texture = new THREE.CanvasTexture(this.canvas);
            if ('colorSpace' in this.texture && THREE.SRGBColorSpace) {
              this.texture.colorSpace = THREE.SRGBColorSpace;
            } else if ('encoding' in this.texture && THREE.sRGBEncoding) {
              this.texture.encoding = THREE.sRGBEncoding;
            }
            this.texture.anisotropy = 8;
          } else {
            this.texture.needsUpdate = true;
          }

          const applyToMesh = () => {
            const mesh = this.el.getObject3D('mesh');
            if (!mesh) return;
            mesh.frustumCulled = false;
            mesh.material = new THREE.MeshBasicMaterial({
              map: this.texture,
              transparent: true,
              opacity: 0.98,
              depthWrite: false,
              side: THREE.DoubleSide,
            });
          };

          if (this.el.getObject3D('mesh')) {
            applyToMesh();
          } else {
            this.el.addEventListener('object3dset', applyToMesh, { once: true });
          }
        },

        remove() {
          if (this.texture) {
            this.texture.dispose();
          }
        },
      });
    }

    /**
     * Komponen `look-at-camera`: memutar panel hologram agar selalu menghadap kamera pengguna.
     */
    if (!AFRAME.components['look-at-camera']) {
      AFRAME.registerComponent('look-at-camera', {
        init() {
          this.camWorldPos = new THREE.Vector3();
          this.targetEntity = this.el.closest('[mindar-image-target]');
        },

        tick() {
          if (
            this.targetEntity &&
            this.targetEntity.object3D &&
            !this.targetEntity.object3D.visible
          ) {
            return;
          }
          const camera = this.el.sceneEl?.camera;
          if (!camera) return;

          camera.getWorldPosition(this.camWorldPos);
          this.el.object3D.lookAt(this.camWorldPos);
        },
      });
    }
  }

  /**
   * Deteksi dukungan transisi discrete `display` (untuk animasi fade elegan lintas browser).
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
    const hudControlsEl = document.getElementById('hud-controls');

    const toggleRotateBtn = document.getElementById('toggle-rotate-btn');
    const toggleRotateLabel = document.getElementById('toggle-rotate-label');
    const zoomOutBtn = document.getElementById('zoom-out-btn');
    const zoomInBtn = document.getElementById('zoom-in-btn');
    const resetScanBtn = document.getElementById('reset-scan-btn');

    const targetEntities = Array.from(
      document.querySelectorAll('.menu-target')
    );

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const state = {
      activeTargetIndex: null,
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
        `.menu-target[data-target-index="${targetIndex}"]`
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

    function handleTargetFound(targetIndex) {
      state.activeTargetIndex = targetIndex;
      const menu = window.getMenuByTargetIndex?.(targetIndex);

      setCameraStatus(true, menu ? `${menu.name} Terdeteksi` : 'Menu Terdeteksi');
      hideElement(reticleEl);
      showElement(hudControlsEl);
      applyTransformToTarget(targetIndex);
      syncMotionAnimations();
    }

    function handleTargetLost(targetIndex) {
      if (state.activeTargetIndex !== targetIndex) return;
      state.activeTargetIndex = null;

      setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      hideElement(hudControlsEl);
      showElement(reticleEl);
    }

    targetEntities.forEach((targetEl) => {
      const targetIndex = Number(targetEl.getAttribute('data-target-index'));

      targetEl.addEventListener('targetFound', () => {
        handleTargetFound(targetIndex);
      });

      targetEl.addEventListener('targetLost', () => {
        handleTargetLost(targetIndex);
      });
    });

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

    if (gestureLayer) {
      gestureLayer.addEventListener('pointerdown', (event) => {
        if (state.activeTargetIndex === null) return;
        state.isDragging = true;
        state.activePointerId = event.pointerId;
        state.lastPointerX = event.clientX;
        gestureLayer.setPointerCapture?.(event.pointerId);
      });

      gestureLayer.addEventListener('pointermove', (event) => {
        if (
          !state.isDragging ||
          event.pointerId !== state.activePointerId ||
          state.activeTargetIndex === null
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
        if (state.activeTargetIndex !== null) {
          applyTransformToTarget(state.activeTargetIndex);
        }
      });
    }

    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', () => {
        state.zoomLevel = Math.max(MIN_ZOOM, state.zoomLevel - ZOOM_STEP);
        updateZoomButtons();
        if (state.activeTargetIndex !== null) {
          applyTransformToTarget(state.activeTargetIndex);
        }
      });
    }

    if (resetScanBtn) {
      resetScanBtn.addEventListener('click', () => {
        if (state.activeTargetIndex !== null) {
          state.manualYawByTarget.set(state.activeTargetIndex, 0);
          state.zoomLevel = 1;
          applyTransformToTarget(state.activeTargetIndex);
          updateZoomButtons();
        }
        state.activeTargetIndex = null;
        hideElement(hudControlsEl);
        showElement(reticleEl);
        setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      });
    }

    updateZoomButtons();
    syncMotionAnimations();
  });
})();
