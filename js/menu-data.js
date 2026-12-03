/**
 * Konfigurasi Data Menu WebAR Hologram
 * -----------------------------------
 * File ini memetakan `targetIndex` dari `assets/targets/targets.mind`
 * ke masing-masing model 3D (.glb) dan detail informasi menu.
 * Edit array `MENU_ITEMS` di bawah untuk mengubah atau menambah menu.
 */

(function attachMenuData(global) {
  'use strict';

  const MENU_ITEMS = [
    {
      targetIndex: 0,
      modelPath: 'assets/models/BeefyNacho.glb',
      name: 'Beefy Nacho',
      category: 'Savory Cone',
      calories: '420 kcal',
      ingredients: [
        'Tortilla cone renyah',
        'Daging sapi cincang bumbu nacho',
        'Saus keju cheddar leleh',
        'Potongan jalapeno',
        'Taburan keju parut',
      ],
      description:
        'Perpaduan gurih daging sapi berbumbu dan saus keju melimpah dalam balutan cone renyah.',
    },
    {
      targetIndex: 1,
      modelPath: 'assets/models/CheezyCorn.glb',
      name: 'Cheezy Corn',
      category: 'Creamy & Savory',
      calories: '360 kcal',
      ingredients: [
        'Cone renyah panggang',
        'Jagung manis pipil panggang mentega',
        'Saus keju mozzarella & cheddar',
        'Parsley kering',
        'Lada hitam',
      ],
      description:
        'Jagung manis hangat berpadu lelehan keju creamy yang gurih di setiap gigitan.',
    },
    {
      targetIndex: 2,
      modelPath: 'assets/models/ChocoNanaCheese.glb',
      name: 'Choco Nana Cheese',
      category: 'Sweet Dessert Cone',
      calories: '450 kcal',
      ingredients: [
        'Cone renyah',
        'Potongan pisang manis caramelized',
        'Lelehan cokelat premium',
        'Parutan keju cheddar melimpah',
        'Saus susu kental manis',
      ],
      description:
        'Kombinasi klasik pisang manis, cokelat lumer, dan taburan keju gurih dalam satu cone.',
    },
  ];

  const MENU_BY_TARGET = new Map(
    MENU_ITEMS.map((item) => [item.targetIndex, item])
  );

  /**
   * Mengambil data menu berdasarkan targetIndex MindAR.
   * @param {number|string} targetIndex
   * @returns {object|null}
   */
  function getMenuByTargetIndex(targetIndex) {
    const parsedIndex = Number(targetIndex);
    return MENU_BY_TARGET.get(parsedIndex) ?? null;
  }

  global.MENU_ITEMS = MENU_ITEMS;
  global.getMenuByTargetIndex = getMenuByTargetIndex;
})(window);
