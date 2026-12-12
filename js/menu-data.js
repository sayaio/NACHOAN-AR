/**
 * Konfigurasi Data Target WebAR NACHOAN (v2)
 * -----------------------------------------
 * Memetakan `targetIndex` (0 - 10) dari `assets/targets/targetsv2.mind` ke aksi AR:
 * - type: 'menu' -> Menampilkan model 3D (.glb) + Kartu Hologram 3D Spasial di samping model
 * - type: 'logo' -> Tanpa model 3D; menampilkan popup ajakan order ke website Nachoan
 *
 * CATATAN PENUKARAN INDEKS:
 * Jika urutan target di dalam `targetsv2.mind` berubah (misalnya tersortir alfabetis
 * saat compile di MindAR Studio / Windows Explorer), cukup ubah angka `targetIndex`
 * di bawah ini sesuai urutan target pada file `.mind` Anda, lalu muat ulang halaman.
 */

(function attachMenuData(global) {
  'use strict';

  const ORDER_WEBSITE_URL = 'https://nachoan.vercel.app/';

  const MENU_DEFINITIONS = {
    beefyNacho: {
      type: 'menu',
      modelId: 'model-beefy-nacho',
      modelPath: 'assets/models/BeefyNacho_v2.glb',
      name: 'Beefy Nacho',
      description:
        'Tortila cone dengan isian daging sapi berbumbu saus bolognese yang gurih, dilengkapi keju yang menggugah selera.',
    },
    cheezyCorn: {
      type: 'menu',
      modelId: 'model-cheezy-corn',
      modelPath: 'assets/models/CheezyCorn.glb',
      name: 'Cheezy Corn',
      description:
        'Tortila cone dengan isian jagung manis, saus keju creamy, dan lelehan keju yang memberikan perpaduan rasa gurih dan creamy.',
    },
    chocoNanaCheese: {
      type: 'menu',
      modelId: 'model-choco-nana',
      modelPath: 'assets/models/ChocoNanaCheese.glb',
      name: 'Choco Nana Cheese',
      description:
        'Tortila cone berisi potongan pisang manis, saus cokelat yang lezat, dan perpaduan keju yang menciptakan sensasi manis dan gurih.',
    },
    chickyMentai: {
      type: 'menu',
      modelId: 'model-chiky-mentai',
      modelPath: 'assets/models/ChikyMentai.glb',
      name: 'Chicky Mentai',
      description:
        'Tortila cone dengan isian daging ayam berbumbu yang gurih, dipadukan dengan saus mentai creamy untuk menambah kelezatan di setiap gigitan.',
    },
    blueBloom: {
      type: 'menu',
      modelId: 'model-blue-bloom',
      modelPath: 'assets/models/BlueBoom.glb',
      name: 'Blue Bloom 🦋',
      description:
        'Minuman segar berbahan dasar air bunga telang yang memberikan warna biru alami, dipadukan dengan soda dan perasan lemon segar untuk menghasilkan perpaduan rasa manis, asam, dan menyegarkan di setiap tegukan.',
    },
    nachoanLogo: {
      type: 'logo',
      title: 'Lapar? Pesan NACHOAN Sekarang!',
      message:
        'Nikmati semua varian Pizza Cone Tortilla dan Blue Bloom langsung dari website resmi NACHOAN. Praktis, renyah, dan anti-ribet!',
      ctaLabel: 'Order Sekarang di Website Nachoan',
      orderUrl: ORDER_WEBSITE_URL,
    },
  };

  /**
   * Daftar pemetaan 11 target MindAR (targetIndex 0..10).
   * Ubah nilai `targetIndex` di masing-masing objek bila urutan compile `.mind` berbeda.
   */
  const AR_TARGETS = [
    // targetIndex 0 -> Nama target di .mind: BeefyNacho1
    {
      targetIndex: 0,
      targetName: 'BeefyNacho1',
      ...MENU_DEFINITIONS.beefyNacho,
    },
    // targetIndex 1 -> Nama target di .mind: BeefyNacho2
    {
      targetIndex: 1,
      targetName: 'BeefyNacho2',
      ...MENU_DEFINITIONS.beefyNacho,
    },
    // targetIndex 2 -> Nama target di .mind: CheezyCorn1
    {
      targetIndex: 2,
      targetName: 'CheezyCorn1',
      ...MENU_DEFINITIONS.cheezyCorn,
    },
    // targetIndex 3 -> Nama target di .mind: CheezyCorn2
    {
      targetIndex: 3,
      targetName: 'CheezyCorn2',
      ...MENU_DEFINITIONS.cheezyCorn,
    },
    // targetIndex 4 -> Nama target di .mind: ChocoNanaCheese1
    {
      targetIndex: 4,
      targetName: 'ChocoNanaCheese1',
      ...MENU_DEFINITIONS.chocoNanaCheese,
    },
    // targetIndex 5 -> Nama target di .mind: ChocoNanaCheese2
    {
      targetIndex: 5,
      targetName: 'ChocoNanaCheese2',
      ...MENU_DEFINITIONS.chocoNanaCheese,
    },
    // targetIndex 6 -> Nama target di .mind: ChikyMentai1
    {
      targetIndex: 6,
      targetName: 'ChikyMentai1',
      ...MENU_DEFINITIONS.chickyMentai,
    },
    // targetIndex 7 -> Nama target di .mind: ChickyMentai2
    {
      targetIndex: 7,
      targetName: 'ChickyMentai2',
      ...MENU_DEFINITIONS.chickyMentai,
    },
    // targetIndex 8 -> Nama target di .mind: BlueBoom1
    {
      targetIndex: 8,
      targetName: 'BlueBoom1',
      ...MENU_DEFINITIONS.blueBloom,
    },
    // targetIndex 9 -> Nama target di .mind: LogoNachoan1 (Tanpa AR 3D -> Notif Order Web)
    {
      targetIndex: 9,
      targetName: 'LogoNachoan1',
      ...MENU_DEFINITIONS.nachoanLogo,
    },
    // targetIndex 10 -> Nama target di .mind: LogoNachoan2 (Tanpa AR 3D -> Notif Order Web)
    {
      targetIndex: 10,
      targetName: 'LogoNachoan2',
      ...MENU_DEFINITIONS.nachoanLogo,
    },
  ];

  const TARGET_BY_INDEX = new Map(
    AR_TARGETS.map((item) => [item.targetIndex, item])
  );

  /**
   * Mengambil konfigurasi target (menu atau logo) berdasarkan targetIndex MindAR.
   * @param {number|string} targetIndex
   * @returns {object|null}
   */
  function getTargetByIndex(targetIndex) {
    const parsedIndex = Number(targetIndex);
    return TARGET_BY_INDEX.get(parsedIndex) ?? null;
  }

  global.AR_TARGETS = AR_TARGETS;
  global.MENU_ITEMS = AR_TARGETS.filter((item) => item.type === 'menu');
  global.getTargetByIndex = getTargetByIndex;
  global.getMenuByTargetIndex = getTargetByIndex;
})(window);
