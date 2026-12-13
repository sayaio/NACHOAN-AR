/**
 * Logika Utama WebAR Hologram Food Menu NACHOAN (Final Targets)
 * ------------------------------------------------------------
 * - `auto-normalize`: Menyeragamkan skala & memusatkan titik tumpu semua model .glb
 * - `hologram-info-card`: Merender judul (56px) & deskripsi (36px) ke <canvas> 1024x680 (1.5:1)
 *   menjadi THREE.CanvasTexture pada <a-plane> 0.84x0.56 yang smooth mengikuti orientasi kamera (billboard)
 * - `nachoan-targets`: Membangun entitas target MindAR (0..6) secara otomatis dari `AR_TARGETS`,
 *   termasuk Combo Showcase (`targetIndex: 6`) yang bergantian setiap 5 detik
 * - Kontrol Gestur Penuh: 1 jari / mouse drag bebas 360° (sumbu X & Y), 2 jari pinch / wheel zoom (0.5x - 2.5x),
 *   jeda otomatis auto-rotasi saat disentuh, reset otomatis pada targetLost, dan tombol "Reset Posisi"
 */

(function initWebARApp() {
  'use strict';

  const DEFAULT_MODEL_SIZE = 0.92;
  const CARD_CANVAS_WIDTH = 1024;
  const CARD_CANVAS_HEIGHT = 680;
  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 2.5;
  const DRAG_SENSITIVITY = 0.55;

  const targetHandlers = {
    onFound: null,
    onLost: null,
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function getTouchDistance(touchA, touchB) {
    return Math.hypot(
      touchB.clientX - touchA.clientX,
      touchB.clientY - touchA.clientY
    );
  }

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
   * Menggambar kartu hologram 3D beresolusi tinggi (1024 x 680 px, rasio ~1.5:1)
   * dengan judul 56px Bold dan deskripsi 36px (lineHeight 50px) agar terbaca tajam di HP.
   */
  function drawHologramInfoCanvas(canvas, menu) {
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx || !menu) return;

    ctx.clearRect(0, 0, W, H);

    const outerPad = 20;
    const cardX = outerPad;
    const cardY = outerPad;
    const cardW = W - outerPad * 2;
    const cardH = H - outerPad * 2;
    const cornerRadius = 32;

    // Latar belakang semi-transparan gelap sesuai tema hangat aplikasi (#1f1a17)
    ctx.save();
    ctx.shadowColor = 'rgba(245, 158, 11, 0.36)';
    ctx.shadowBlur = 20;
    roundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
    const bgGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    bgGrad.addColorStop(0, 'rgba(31, 22, 18, 0.89)');
    bgGrad.addColorStop(1, 'rgba(18, 11, 9, 0.93)');
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.restore();

    // Scanline hologram halus & aksen bar atas merah-amber
    ctx.save();
    roundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
    ctx.clip();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.035)';
    for (let y = cardY; y < cardY + cardH; y += 10) {
      ctx.fillRect(cardX, y, cardW, 2);
    }
    const accentGrad = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
    accentGrad.addColorStop(0, '#c6181f');
    accentGrad.addColorStop(0.55, '#f59e0b');
    accentGrad.addColorStop(1, '#c6181f');
    ctx.fillStyle = accentGrad;
    ctx.fillRect(cardX, cardY, cardW, 8);
    ctx.restore();

    // Bingkai garis tepi bercahaya
    ctx.save();
    ctx.shadowColor = 'rgba(245, 158, 11, 0.5)';
    ctx.shadowBlur = 14;
    const borderGrad = ctx.createLinearGradient(
      cardX,
      cardY,
      cardX + cardW,
      cardY + cardH
    );
    borderGrad.addColorStop(0, 'rgba(198, 24, 31, 0.94)');
    borderGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.96)');
    borderGrad.addColorStop(1, 'rgba(198, 24, 31, 0.94)');
    roundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();
    ctx.restore();

    // Aksen sudut futuristik
    const bracketLen = 28;
    const bracketOff = 9;
    ctx.save();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';

    // Kiri atas
    ctx.beginPath();
    ctx.moveTo(cardX - bracketOff, cardY + bracketLen);
    ctx.lineTo(cardX - bracketOff, cardY - bracketOff);
    ctx.lineTo(cardX + bracketLen, cardY - bracketOff);
    ctx.stroke();

    // Kanan atas
    ctx.beginPath();
    ctx.moveTo(cardX + cardW - bracketLen, cardY - bracketOff);
    ctx.lineTo(cardX + cardW + bracketOff, cardY - bracketOff);
    ctx.lineTo(cardX + cardW + bracketOff, cardY + bracketLen);
    ctx.stroke();

    // Kiri bawah
    ctx.beginPath();
    ctx.moveTo(cardX - bracketOff, cardY + cardH - bracketLen);
    ctx.lineTo(cardX - bracketOff, cardY + cardH + bracketOff);
    ctx.lineTo(cardX + bracketLen, cardY + cardH + bracketOff);
    ctx.stroke();

    // Kanan bawah
    ctx.beginPath();
    ctx.moveTo(cardX + cardW - bracketLen, cardY + cardH + bracketOff);
    ctx.lineTo(cardX + cardW + bracketOff, cardY + cardH + bracketOff);
    ctx.lineTo(cardX + cardW + bracketOff, cardY + cardH - bracketLen);
    ctx.stroke();
    ctx.restore();

    // Padding dalam 48px di semua sisi agar teks tidak mepet bingkai
    const innerPad = 48;
    const contentX = cardX + innerPad;
    const contentW = cardW - innerPad * 2;
    let cursorY = cardY + innerPad;

    // 1. Judul Menu (56px Bold + dukungan emoji)
    ctx.textBaseline = 'top';
    ctx.font =
      '700 56px "Space Grotesk", "Plus Jakarta Sans", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillStyle = '#fffaf3';
    const titleLines = wrapTextLines(ctx, menu.name || '', contentW).slice(0, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, contentX, cursorY + idx * 66);
    });
    cursorY += titleLines.length * 66 + 18;

    // 2. Garis pemisah tipis
    const dividerGrad = ctx.createLinearGradient(
      contentX,
      0,
      contentX + contentW,
      0
    );
    dividerGrad.addColorStop(0, '#c6181f');
    dividerGrad.addColorStop(0.5, '#f59e0b');
    dividerGrad.addColorStop(1, 'rgba(245, 158, 11, 0.16)');
    ctx.fillStyle = dividerGrad;
    ctx.fillRect(contentX, cursorY, contentW, 3);
    cursorY += 26;

    // 3. Teks Deskripsi (36px Medium, lineHeight 50px)
    const maxDescBottom = cardY + cardH - innerPad;
    const fontSize = 36;
    const lineHeight = 50;
    ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const descLines = wrapTextLines(ctx, menu.description || '', contentW);

    ctx.fillStyle = '#fdebd7';
    for (let i = 0; i < descLines.length; i += 1) {
      const lineY = cursorY + i * lineHeight;
      if (lineY + lineHeight > maxDescBottom + 8) break;
      ctx.fillText(descLines[i], contentX, lineY);
    }
  }

  function createHologramStageScaffold() {
    const modelGroup = document.createElement('a-entity');
    modelGroup.className = 'hologram-model-group';
    modelGroup.setAttribute('position', '-0.22 0 0.05');

    const stageEl = document.createElement('a-entity');
    stageEl.className = 'hologram-stage';
    stageEl.setAttribute('rotation', '90 0 0');

    const glowDisc = document.createElement('a-circle');
    glowDisc.setAttribute('radius', '0.32');
    glowDisc.setAttribute('rotation', '-90 0 0');
    glowDisc.setAttribute(
      'material',
      'color: #fde68a; shader: flat; opacity: 0.22; transparent: true; side: double;'
    );
    glowDisc.setAttribute(
      'animation',
      'property: material.opacity; from: 0.16; to: 0.34; dir: alternate; dur: 1600; easing: easeInOutSine; loop: true'
    );

    const outerRing = document.createElement('a-ring');
    outerRing.setAttribute('radius-inner', '0.31');
    outerRing.setAttribute('radius-outer', '0.35');
    outerRing.setAttribute('rotation', '-90 0 0');
    outerRing.setAttribute(
      'material',
      'color: #f59e0b; shader: flat; opacity: 0.9; transparent: true; side: double;'
    );
    outerRing.setAttribute(
      'animation',
      'property: scale; from: 0.97 0.97 0.97; to: 1.04 1.04 1.04; dir: alternate; dur: 1600; easing: easeInOutSine; loop: true'
    );

    const innerRing = document.createElement('a-ring');
    innerRing.setAttribute('radius-inner', '0.22');
    innerRing.setAttribute('radius-outer', '0.24');
    innerRing.setAttribute('position', '0 0.015 0');
    innerRing.setAttribute('rotation', '-90 0 0');
    innerRing.setAttribute(
      'material',
      'color: #c6181f; shader: flat; opacity: 0.85; transparent: true; side: double;'
    );

    // Model dipusatkan di Y=0.52 agar dapat berotasi 360° penuh atas/bawah di tempat tanpa menyentuh cincin
    const floatEl = document.createElement('a-entity');
    floatEl.className = 'hologram-float';
    floatEl.setAttribute('position', '0 0.52 0');
    floatEl.setAttribute(
      'animation__float',
      'property: position; from: 0 0.50 0; to: 0 0.58 0; dir: alternate; dur: 2200; easing: easeInOutSine; loop: true'
    );

    const manualEl = document.createElement('a-entity');
    manualEl.className = 'hologram-manual';

    const spinEl = document.createElement('a-entity');
    spinEl.className = 'hologram-spin';
    spinEl.setAttribute(
      'animation__spin',
      'property: rotation; from: 0 0 0; to: 0 360 0; dur: 12000; easing: linear; loop: true'
    );

    manualEl.appendChild(spinEl);
    floatEl.appendChild(manualEl);

    stageEl.appendChild(glowDisc);
    stageEl.appendChild(outerRing);
    stageEl.appendChild(innerRing);
    stageEl.appendChild(floatEl);
    modelGroup.appendChild(stageEl);

    const connectorEl = document.createElement('a-plane');
    connectorEl.className = 'hologram-connector';
    connectorEl.setAttribute('position', '0.125 0.04 0.065');
    connectorEl.setAttribute('rotation', '0 0 0');
    connectorEl.setAttribute('width', '0.065');
    connectorEl.setAttribute('height', '0.008');
    connectorEl.setAttribute(
      'material',
      'color: #f59e0b; shader: flat; opacity: 0.85; transparent: true; side: double; depthWrite: false;'
    );

    return { modelGroup, spinEl, connectorEl };
  }

  function createMenuModelEntity(menuItem, isVisible = true, comboSlotIndex = null) {
    const modelEl = document.createElement('a-entity');
    modelEl.setAttribute('gltf-model', `#${menuItem.modelId}`);
    modelEl.setAttribute('auto-normalize', `targetSize: ${DEFAULT_MODEL_SIZE}`);
    if (comboSlotIndex !== null) {
      modelEl.className = 'combo-model';
      modelEl.setAttribute('data-combo-slot', String(comboSlotIndex));
    }
    modelEl.setAttribute('visible', String(isVisible));
    return modelEl;
  }

  function createInfoCardPlane(
    targetIndex,
    menuItem,
    isVisible = true,
    comboSlotIndex = null
  ) {
    const infoCardPlane = document.createElement('a-plane');
    infoCardPlane.className =
      comboSlotIndex !== null
        ? 'hologram-info-plane combo-card'
        : 'hologram-info-plane';
    if (comboSlotIndex !== null) {
      infoCardPlane.setAttribute('data-combo-slot', String(comboSlotIndex));
    }
    infoCardPlane.setAttribute('position', '0.56 0.08 0.08');
    infoCardPlane.setAttribute('rotation', '0 0 0');
    infoCardPlane.setAttribute('width', '0.84');
    infoCardPlane.setAttribute('height', '0.56');
    infoCardPlane.setAttribute('scale', '1 1 1');
    infoCardPlane.setAttribute('visible', String(isVisible));
    infoCardPlane.setAttribute(
      'material',
      'transparent: true; side: double; depthWrite: false;'
    );
    infoCardPlane.setAttribute(
      'hologram-info-card',
      `targetIndex: ${targetIndex}; menuId: ${menuItem.id || ''}`
    );
    return infoCardPlane;
  }

  /**
   * Membangun grup model makanan (kiri) + connector + kartu hologram 3D (kanan).
   * Mendukung target tunggal ('menu') maupun target bergantian ('combo').
   */
  function populateMenuTargetEntity(targetEl, targetConfig) {
    const isCombo = targetConfig.type === 'combo';
    const items =
      isCombo && Array.isArray(targetConfig.items)
        ? targetConfig.items
        : [targetConfig];

    const { modelGroup, spinEl, connectorEl } = createHologramStageScaffold();

    items.forEach((item, index) => {
      const isInitialVisible = index === 0;
      const slotIndex = isCombo ? index : null;
      spinEl.appendChild(createMenuModelEntity(item, isInitialVisible, slotIndex));
    });

    targetEl.appendChild(modelGroup);
    targetEl.appendChild(connectorEl);

    items.forEach((item, index) => {
      const isInitialVisible = index === 0;
      const slotIndex = isCombo ? index : null;
      targetEl.appendChild(
        createInfoCardPlane(
          targetConfig.targetIndex,
          item,
          isInitialVisible,
          slotIndex
        )
      );
    });
  }

  if (typeof AFRAME !== 'undefined') {
    /**
     * Komponen `auto-normalize`: menyeragamkan ukuran dan memusatkan model .glb
     * pada titik tengah lokalnya agar bebas diputar 360° segala arah & di-zoom.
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
          mesh.position.y -= center.y;
          mesh.position.z -= center.z;
          mesh.updateMatrixWorld(true);

          this.isNormalized = true;
        },

        remove() {
          this.el.removeEventListener('model-loaded', this.onModelLoaded);
        },
      });
    }

    /**
     * Komponen `hologram-info-card`:
     * - Menggambar kartu info ke Canvas 1024x680 (rasio ~1.5:1) -> <a-plane> 0.84x0.56
     * - Smooth camera billboard menggunakan world quaternion alignment (`slerp(..., 0.2)`)
     *   agar selalu sejajar dengan layar kamera tanpa distorsi atau gepeng.
     */
    if (!AFRAME.components['hologram-info-card']) {
      AFRAME.registerComponent('hologram-info-card', {
        schema: {
          targetIndex: { type: 'int', default: 0 },
          menuId: { type: 'string', default: '' },
        },

        init() {
          this.canvas = document.createElement('canvas');
          this.canvas.width = CARD_CANVAS_WIDTH;
          this.canvas.height = CARD_CANVAS_HEIGHT;
          this.texture = null;

          this.camQuat = new THREE.Quaternion();
          this.parentQuat = new THREE.Quaternion();
          this.targetLocalQuat = new THREE.Quaternion();
          this.targetEntity = this.el.closest('[mindar-image-target]');
          this.wasVisible = false;

          this.renderCardTexture();
          if (document.fonts?.ready) {
            document.fonts.ready.then(() => {
              this.renderCardTexture();
            });
          }
        },

        renderCardTexture() {
          if (typeof THREE === 'undefined') return;
          const menu = this.data.menuId
            ? window.getMenuById?.(this.data.menuId)
            : window.getTargetByIndex?.(this.data.targetIndex);
          if (!menu || menu.type !== 'menu') return;

          drawHologramInfoCanvas(this.canvas, menu);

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

        tick() {
          const isVisible = Boolean(
            this.targetEntity?.object3D?.visible && this.el.object3D?.visible
          );
          if (!isVisible) {
            this.wasVisible = false;
            return;
          }

          const camera = this.el.sceneEl?.camera;
          const parent = this.el.object3D?.parent;
          if (!camera || !parent) return;

          // Ambil world quaternion kamera lalu ubah ke ruang lokal parent agar kartu
          // sejajar mulus dengan layar kamera dan tidak miring terdistorsi oleh marker.
          camera.getWorldQuaternion(this.camQuat);
          parent.getWorldQuaternion(this.parentQuat);
          this.targetLocalQuat
            .copy(this.parentQuat)
            .invert()
            .multiply(this.camQuat);

          if (!this.wasVisible) {
            this.el.object3D.quaternion.copy(this.targetLocalQuat);
            this.wasVisible = true;
          } else {
            this.el.object3D.quaternion.slerp(this.targetLocalQuat, 0.2);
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
     * Komponen `nachoan-targets`: mendaftarkan seluruh target MindAR (0..6)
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

            if (
              targetConfig.type === 'menu' ||
              targetConfig.type === 'combo'
            ) {
              populateMenuTargetEntity(targetEl, targetConfig);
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
    const resetViewBtn = document.getElementById('reset-view-btn');

    const logoOrderModal = document.getElementById('logo-order-modal');
    const logoOrderTitle = document.getElementById('logo-order-title');
    const logoOrderMessage = document.getElementById('logo-order-message');
    const logoOrderCta = document.getElementById('logo-order-cta');
    const logoOrderCloseBtn = document.getElementById('logo-order-close-btn');

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const axisX = typeof THREE !== 'undefined' ? new THREE.Vector3(1, 0, 0) : null;
    const axisY = typeof THREE !== 'undefined' ? new THREE.Vector3(0, 1, 0) : null;
    const deltaQuatX = typeof THREE !== 'undefined' ? new THREE.Quaternion() : null;
    const deltaQuatY = typeof THREE !== 'undefined' ? new THREE.Quaternion() : null;

    const state = {
      activeTargetIndex: null,
      activeTargetType: null,
      zoomScale: 1,
      isAutoRotatePaused: prefersReducedMotion,

      // Combo showcase alternating state (targetIndex: 6)
      comboTargetIndex: null,
      comboActiveSlot: 0,
      comboIntervalId: null,

      // Touch state (1-finger drag & 2-finger pinch)
      touchMode: null,
      lastTouchX: 0,
      lastTouchY: 0,
      initialPinchDist: 0,
      initialPinchScale: 1,
      lastTouchEndTime: 0,

      // Mouse fallback state (desktop testing)
      isMouseDragging: false,
      lastMouseX: 0,
      lastMouseY: 0,
    };

    function isInteractive3DType(targetType) {
      return targetType === 'menu' || targetType === 'combo';
    }

    function getActiveMenuEntities() {
      if (
        state.activeTargetIndex === null ||
        !isInteractive3DType(state.activeTargetType)
      ) {
        return null;
      }
      return getTargetEntitiesByIndex(state.activeTargetIndex);
    }

    function getTargetEntitiesByIndex(targetIndex) {
      const targetEl = document.querySelector(
        `.ar-target[data-target-index="${targetIndex}"]`
      );
      if (!targetEl) return null;
      return {
        targetEl,
        manualEl: targetEl.querySelector('.hologram-manual'),
        spinEl: targetEl.querySelector('.hologram-spin'),
        floatEl: targetEl.querySelector('.hologram-float'),
      };
    }

    function setCameraStatus(isDetected, label) {
      if (!statusPill || !statusText) return;
      statusPill.classList.toggle('is-detected', isDetected);
      statusText.textContent = label;
    }

    function setAutoRotationPaused(paused, targetIndex = state.activeTargetIndex) {
      state.isAutoRotatePaused = paused || prefersReducedMotion;
      if (targetIndex === null) return;
      const entities = getTargetEntitiesByIndex(targetIndex);
      if (!entities) return;

      const spinComp = entities.spinEl?.components?.animation__spin;
      if (spinComp) {
        if (state.isAutoRotatePaused) {
          spinComp.pause();
        } else {
          spinComp.play();
        }
      }

      const floatComp = entities.floatEl?.components?.animation__float;
      if (floatComp && prefersReducedMotion) {
        floatComp.pause();
      }
    }

    function applyManualDeltaRotation(deltaX, deltaY) {
      const entities = getActiveMenuEntities();
      if (!entities?.manualEl || !axisX || !axisY) return;

      const obj = entities.manualEl.object3D;
      const radY = THREE.MathUtils.degToRad(deltaX * DRAG_SENSITIVITY);
      const radX = THREE.MathUtils.degToRad(deltaY * DRAG_SENSITIVITY);

      deltaQuatY.setFromAxisAngle(axisY, radY);
      deltaQuatX.setFromAxisAngle(axisX, radX);

      obj.quaternion.premultiply(deltaQuatY).premultiply(deltaQuatX).normalize();
    }

    function applyUniformScale(nextScale) {
      const clamped = clamp(nextScale, MIN_ZOOM, MAX_ZOOM);
      state.zoomScale = clamped;
      const entities = getActiveMenuEntities();
      if (!entities?.manualEl) return;

      entities.manualEl.object3D.scale.set(clamped, clamped, clamped);
    }

    function resetTargetTransform(targetIndex) {
      const entities = getTargetEntitiesByIndex(targetIndex);
      if (!entities) return;

      if (entities.manualEl) {
        entities.manualEl.object3D.quaternion.identity();
        entities.manualEl.object3D.scale.set(1, 1, 1);
      }
      if (entities.spinEl) {
        entities.spinEl.object3D.rotation.set(0, 0, 0);
      }
      state.zoomScale = 1;
      setAutoRotationPaused(false, targetIndex);
    }

    function syncReducedMotionAnimations() {
      if (!prefersReducedMotion) return;
      document
        .querySelectorAll('.hologram-spin, .hologram-float')
        .forEach((el) => {
          el.components?.animation__spin?.pause();
          el.components?.animation__float?.pause();
        });
    }

    function setComboSlotVisibility(targetIndex, slotIndex) {
      const targetEl = document.querySelector(
        `.ar-target[data-target-index="${targetIndex}"]`
      );
      if (!targetEl) return;

      const updateSlotElements = (selector) => {
        targetEl.querySelectorAll(selector).forEach((el) => {
          const idx = Number(el.getAttribute('data-combo-slot'));
          const isSlotActive = idx === slotIndex;
          el.setAttribute('visible', isSlotActive);
          if (el.object3D) {
            el.object3D.visible = isSlotActive;
          }
        });
      };

      updateSlotElements('.combo-model');
      updateSlotElements('.combo-card');
    }

    function clearComboInterval() {
      if (state.comboIntervalId !== null) {
        window.clearInterval(state.comboIntervalId);
        state.comboIntervalId = null;
      }
    }

    function stopComboShowcase(targetIndex = state.comboTargetIndex) {
      clearComboInterval();
      if (targetIndex !== null && targetIndex !== undefined) {
        setComboSlotVisibility(targetIndex, 0);
      }
      state.comboTargetIndex = null;
      state.comboActiveSlot = 0;
    }

    function startComboShowcase(targetIndex, targetData) {
      stopComboShowcase(targetIndex);

      const items = Array.isArray(targetData?.items) ? targetData.items : [];
      if (items.length === 0) return;

      const intervalMs = Number(targetData.intervalMs) || 5000;
      state.comboTargetIndex = targetIndex;
      state.comboActiveSlot = 0;

      // 0-5 detik pertama: Beefy Nacho tampil, Choco Nana Cheese disembunyikan (visible="false")
      setComboSlotVisibility(targetIndex, 0);
      setCameraStatus(true, `${items[0].name} Terdeteksi`);

      if (items.length <= 1) return;

      state.comboIntervalId = window.setInterval(() => {
        if (state.activeTargetIndex !== targetIndex) {
          stopComboShowcase(targetIndex);
          return;
        }

        const nextSlot = (state.comboActiveSlot + 1) % items.length;
        state.comboActiveSlot = nextSlot;
        setComboSlotVisibility(targetIndex, nextSlot);

        const activeItem = items[nextSlot];
        if (activeItem) {
          setCameraStatus(true, `${activeItem.name} Terdeteksi`);
        }
      }, intervalMs);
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

    function closeLogoOrderPopup() {
      if (!logoOrderModal || logoOrderModal.hidden) return;
      if (state.activeTargetType === 'logo') {
        state.activeTargetIndex = null;
        state.activeTargetType = null;
      }
      hideElement(logoOrderModal);
      if (state.activeTargetIndex === null) {
        showElement(reticleEl);
        setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      }
    }

    function handleTargetFound(targetIndex) {
      const targetData = window.getTargetByIndex?.(targetIndex);
      if (!targetData) return;

      // Bersihkan timer combo & transformasi target sebelumnya bila berpindah marker langsung
      if (state.comboTargetIndex !== null) {
        stopComboShowcase(state.comboTargetIndex);
      }
      if (
        state.activeTargetIndex !== null &&
        state.activeTargetIndex !== targetIndex &&
        isInteractive3DType(state.activeTargetType)
      ) {
        resetTargetTransform(state.activeTargetIndex);
      }

      state.activeTargetIndex = targetIndex;
      state.activeTargetType = targetData.type;

      if (targetData.type === 'logo') {
        hideElement(reticleEl);
        hideElement(resetViewBtn);
        renderLogoOrderPopup(targetData);
        showElement(logoOrderModal);
        setCameraStatus(true, 'Logo NACHOAN Terdeteksi');
        logoOrderCta?.focus({ preventScroll: true });
        return;
      }

      // Target menu / combo: reset posisi awal bersih, tutup popup logo jika terbuka, munculkan tombol Reset Posisi
      hideElement(logoOrderModal);
      hideElement(reticleEl);
      resetTargetTransform(targetIndex);
      if (targetData.type === 'combo') {
        startComboShowcase(targetIndex, targetData);
      } else {
        setCameraStatus(true, `${targetData.name} Terdeteksi`);
      }
      showElement(resetViewBtn);
      syncReducedMotionAnimations();
    }

    function handleTargetLost(targetIndex) {
      const targetData = window.getTargetByIndex?.(targetIndex);

      // Wajib hentikan interval & kembalikan ke state awal Beefy Nacho saat target 6 hilang
      if (
        targetData?.type === 'combo' ||
        state.comboTargetIndex === targetIndex
      ) {
        stopComboShowcase(targetIndex);
      }

      if (state.activeTargetIndex !== targetIndex) {
        if (targetData && isInteractive3DType(targetData.type)) {
          resetTargetTransform(targetIndex);
        }
        return;
      }

      // Biarkan popup order logo tetap terbuka sampai tombol Tutup ditekan
      if (
        state.activeTargetType === 'logo' &&
        logoOrderModal &&
        !logoOrderModal.hidden
      ) {
        state.activeTargetIndex = null;
        state.activeTargetType = null;
        return;
      }

      // Kembalikan rotasi & skala model ke posisi normal awal saat marker hilang
      if (isInteractive3DType(state.activeTargetType)) {
        resetTargetTransform(targetIndex);
      }

      state.activeTargetIndex = null;
      state.activeTargetType = null;
      state.touchMode = null;
      state.isMouseDragging = false;

      hideElement(resetViewBtn);
      setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      showElement(reticleEl);
    }

    targetHandlers.onFound = handleTargetFound;
    targetHandlers.onLost = handleTargetLost;

    if (sceneEl) {
      sceneEl.addEventListener('loaded', () => {
        syncReducedMotionAnimations();
        if (loadingText) {
          loadingText.textContent = 'Mengaktifkan kamera AR...';
        }
      });

      sceneEl.addEventListener('arReady', () => {
        syncReducedMotionAnimations();
        hideElement(loadingOverlay);
        setCameraStatus(false, 'Arahkan kamera ke gambar menu');
      });

      sceneEl.addEventListener('arError', () => {
        stopComboShowcase();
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
        hideElement(resetViewBtn);
        setCameraStatus(false, 'Kamera tidak tersedia');
      });
    }

    if (retryCameraBtn) {
      retryCameraBtn.addEventListener('click', () => {
        window.location.reload();
      });
    }

    // Kontrol Gesture Sentuh (HP) & Mouse (Desktop) untuk model makanan 3D
    if (gestureLayer) {
      gestureLayer.addEventListener(
        'touchstart',
        (event) => {
          if (!isInteractive3DType(state.activeTargetType)) return;
          event.preventDefault();

          if (event.touches.length === 1) {
            state.touchMode = 'rotate';
            state.lastTouchX = event.touches[0].clientX;
            state.lastTouchY = event.touches[0].clientY;
            setAutoRotationPaused(true);
          } else if (event.touches.length === 2) {
            state.touchMode = 'pinch';
            state.initialPinchDist = getTouchDistance(
              event.touches[0],
              event.touches[1]
            );
            state.initialPinchScale = state.zoomScale;
          }
        },
        { passive: false }
      );

      gestureLayer.addEventListener(
        'touchmove',
        (event) => {
          if (!isInteractive3DType(state.activeTargetType)) return;
          event.preventDefault();

          if (event.touches.length === 1 && state.touchMode === 'rotate') {
            const touch = event.touches[0];
            const deltaX = touch.clientX - state.lastTouchX;
            const deltaY = touch.clientY - state.lastTouchY;
            state.lastTouchX = touch.clientX;
            state.lastTouchY = touch.clientY;
            applyManualDeltaRotation(deltaX, deltaY);
          } else if (event.touches.length === 2) {
            if (state.touchMode !== 'pinch') {
              state.touchMode = 'pinch';
              state.initialPinchDist = getTouchDistance(
                event.touches[0],
                event.touches[1]
              );
              state.initialPinchScale = state.zoomScale;
              return;
            }
            if (state.initialPinchDist > 0) {
              const dist = getTouchDistance(event.touches[0], event.touches[1]);
              const scaleRatio = dist / state.initialPinchDist;
              applyUniformScale(state.initialPinchScale * scaleRatio);
            }
          }
        },
        { passive: false }
      );

      const handleTouchEnd = (event) => {
        state.lastTouchEndTime = Date.now();
        if (event.touches.length === 1) {
          // Transisi mulus bila salah satu jari diangkat setelah pinch
          state.touchMode = 'rotate';
          state.lastTouchX = event.touches[0].clientX;
          state.lastTouchY = event.touches[0].clientY;
        } else if (event.touches.length === 0) {
          state.touchMode = null;
        }
      };

      gestureLayer.addEventListener('touchend', handleTouchEnd, {
        passive: false,
      });
      gestureLayer.addEventListener('touchcancel', handleTouchEnd, {
        passive: false,
      });

      // Fallback Mouse Drag & Scroll Wheel untuk testing di desktop/laptop
      gestureLayer.addEventListener('mousedown', (event) => {
        if (
          event.button !== 0 ||
          !isInteractive3DType(state.activeTargetType) ||
          Date.now() - state.lastTouchEndTime < 400
        ) {
          return;
        }
        state.isMouseDragging = true;
        state.lastMouseX = event.clientX;
        state.lastMouseY = event.clientY;
        setAutoRotationPaused(true);
      });

      window.addEventListener('mousemove', (event) => {
        if (
          !state.isMouseDragging ||
          !isInteractive3DType(state.activeTargetType)
        ) {
          return;
        }
        const deltaX = event.clientX - state.lastMouseX;
        const deltaY = event.clientY - state.lastMouseY;
        state.lastMouseX = event.clientX;
        state.lastMouseY = event.clientY;
        applyManualDeltaRotation(deltaX, deltaY);
      });

      const stopMouseDrag = () => {
        state.isMouseDragging = false;
      };

      window.addEventListener('mouseup', stopMouseDrag);
      gestureLayer.addEventListener('mouseleave', stopMouseDrag);

      gestureLayer.addEventListener(
        'wheel',
        (event) => {
          if (!isInteractive3DType(state.activeTargetType)) return;
          event.preventDefault();
          const zoomDelta = -event.deltaY * 0.0012;
          applyUniformScale(state.zoomScale + zoomDelta);
        },
        { passive: false }
      );
    }

    // Tombol Reset Posisi (hanya muncul saat menu/combo aktif)
    if (resetViewBtn) {
      resetViewBtn.addEventListener('click', () => {
        if (
          state.activeTargetIndex === null ||
          !isInteractive3DType(state.activeTargetType)
        ) {
          return;
        }
        resetTargetTransform(state.activeTargetIndex);
      });
    }

    if (logoOrderCloseBtn) {
      logoOrderCloseBtn.addEventListener('click', closeLogoOrderPopup);
    }

    if (logoOrderModal) {
      let pressedBackdrop = false;
      logoOrderModal.addEventListener('pointerdown', (event) => {
        pressedBackdrop = event.target === logoOrderModal;
      });
      logoOrderModal.addEventListener('pointerup', (event) => {
        if (pressedBackdrop && event.target === logoOrderModal) {
          closeLogoOrderPopup();
        }
        pressedBackdrop = false;
      });
    }

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && logoOrderModal && !logoOrderModal.hidden) {
        closeLogoOrderPopup();
      }
    });

    window.addEventListener('pagehide', () => {
      stopComboShowcase();
    });
  });
})();
