/**
 * Konfigurasi Data Target WebAR NACHOAN (Final Targets)
 * ----------------------------------------------------
 * Memetakan `targetIndex` (0 - 6) dari `assets/targets/finaltargets.mind` ke aksi AR:
 * - type: 'menu'  -> Menampilkan model 3D (.glb) + Kartu Hologram 3D Spasial di samping model
 * - type: 'logo'  -> Tanpa model 3D; menampilkan popup ajakan order ke website Nachoan
 * - type: 'combo' -> Bergantian setiap 5 detik menampilkan beberapa menu 3D + kartu hologram
 */

(function attachMenuData(global) {
  'use strict';

  const ORDER_WEBSITE_URL = 'https://nachoan.vercel.app/';

  const MENU_DEFINITIONS = {
    cheezyCorn: {
      id: 'cheezyCorn',
      type: 'menu',
      modelId: 'model-cheezy-corn',
      modelPath: 'assets/models/CheezyCorn.glb',
      name: 'Cheezy Corn',
      description:
        'Tortila cone dengan isian jagung manis, saus keju creamy, dan lelehan keju yang memberikan perpaduan rasa gurih dan creamy.',
    },
    chocoNanaCheese: {
      id: 'chocoNanaCheese',
      type: 'menu',
      modelId: 'model-choco-nana',
      modelPath: 'assets/models/ChocoNanaCheese.glb',
      name: 'Choco Nana Cheese',
      description:
        'Tortila cone berisi potongan pisang manis, saus cokelat yang lezat, dan perpaduan keju yang menciptakan sensasi manis dan gurih.',
    },
    chickyMentai: {
      id: 'chickyMentai',
      type: 'menu',
      modelId: 'model-chiky-mentai',
      modelPath: 'assets/models/ChikyMentai.glb',
      name: 'Chicky Mentai',
      description:
        'Tortila cone dengan isian daging ayam berbumbu yang gurih, dipadukan dengan saus mentai creamy untuk menambah kelezatan di setiap gigitan.',
    },
    blueBloom: {
      id: 'blueBloom',
      type: 'menu',
      modelId: 'model-blue-bloom',
      modelPath: 'assets/models/BlueBoom.glb',
      name: 'Blue Bloom 🦋',
      description:
        'Minuman segar berbahan dasar air bunga telang yang memberikan warna biru alami, dipadukan dengan soda dan perasan lemon segar untuk menghasilkan perpaduan rasa manis, asam, dan menyegarkan di setiap tegukan.',
    },
    beefyNacho: {
      id: 'beefyNacho',
      type: 'menu',
      modelId: 'model-beefy-nacho',
      modelPath: 'assets/models/BeefyNacho_v2.glb',
      name: 'Beefy Nacho',
      description:
        'Tortila cone dengan isian daging sapi berbumbu saus bolognese yang gurih, dilengkapi keju yang menggugah selera.',
    },
    nachoanLogo: {
      id: 'nachoanLogo',
      type: 'logo',
      title: 'Lapar? Pesan NACHOAN Sekarang!',
      message:
        'Nikmati semua varian Pizza Cone Tortilla dan Blue Bloom langsung dari website resmi NACHOAN. Praktis, renyah, dan anti-ribet!',
      ctaLabel: 'Order Sekarang di Website Nachoan',
      orderUrl: ORDER_WEBSITE_URL,
    },
  };

  /**
   * Daftar pemetaan 7 target MindAR (`finaltargets.mind`, targetIndex 0..6).
   */
  const AR_TARGETS = [
    // Image 1 -> targetIndex 0: Cheezy Corn
    {
      targetIndex: 0,
      targetName: 'CheezyCorn',
      ...MENU_DEFINITIONS.cheezyCorn,
    },
    // Image 2 -> targetIndex 1: Choco Nana Cheese
    {
      targetIndex: 1,
      targetName: 'ChocoNanaCheese',
      ...MENU_DEFINITIONS.chocoNanaCheese,
    },
    // Image 3 -> targetIndex 2: Chicky Mentai
    {
      targetIndex: 2,
      targetName: 'ChickyMentai',
      ...MENU_DEFINITIONS.chickyMentai,
    },
    // Image 4 -> targetIndex 3: Blue Bloom 🦋
    {
      targetIndex: 3,
      targetName: 'BlueBloom',
      ...MENU_DEFINITIONS.blueBloom,
    },
    // Image 5 -> targetIndex 4: Beefy Nacho
    {
      targetIndex: 4,
      targetName: 'BeefyNacho',
      ...MENU_DEFINITIONS.beefyNacho,
    },
    // Image 6 -> targetIndex 5: Logo Nachoan (Tanpa AR 3D -> Popup Order Web)
    {
      targetIndex: 5,
      targetName: 'LogoNachoan',
      ...MENU_DEFINITIONS.nachoanLogo,
    },
    // Image 7 -> targetIndex 6: Combo Showcase (Beefy Nacho ↔ Choco Nana Cheese per 5 detik)
    {
      targetIndex: 6,
      targetName: 'ComboShowcase',
      type: 'combo',
      name: 'Combo Showcase (Beefy Nacho ↔ Choco Nana Cheese)',
      intervalMs: 5000,
      items: [
        MENU_DEFINITIONS.beefyNacho,
        MENU_DEFINITIONS.chocoNanaCheese,
      ],
    },
  ];

  const TARGET_BY_INDEX = new Map(
    AR_TARGETS.map((item) => [item.targetIndex, item])
  );

  const MENU_BY_ID = new Map(
    Object.values(MENU_DEFINITIONS)
      .filter((item) => item.type === 'menu' && item.id)
      .map((item) => [item.id, item])
  );

  /**
   * Mengambil konfigurasi target (menu, combo, atau logo) berdasarkan targetIndex MindAR.
   * @param {number|string} targetIndex
   * @returns {object|null}
   */
  function getTargetByIndex(targetIndex) {
    const parsedIndex = Number(targetIndex);
    return TARGET_BY_INDEX.get(parsedIndex) ?? null;
  }

  /**
   * Mengambil definisi item menu berdasarkan id unik menu.
   * @param {string} menuId
   * @returns {object|null}
   */
  function getMenuById(menuId) {
    return MENU_BY_ID.get(menuId) ?? null;
  }

  global.AR_TARGETS = AR_TARGETS;
  global.MENU_ITEMS = AR_TARGETS.filter(
    (item) => item.type === 'menu' || item.type === 'combo'
  );
  global.getTargetByIndex = getTargetByIndex;
  global.getMenuByTargetIndex = getTargetByIndex;
  global.getMenuById = getMenuById;
})(window);
