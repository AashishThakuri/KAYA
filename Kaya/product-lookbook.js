(() => {
  'use strict';
  // Local preview only. See photo-credits.md for the original photographs.
  const categoryOrder = ['Lehengas', 'Suit sets', 'Kurtas', 'Bridal wear'];
  const examples = [
    ['espresso', 'Espresso Embroidered Set', 'Suit sets', 195000, 'look-espresso-20702642.jpg',
      'A warm brown tunic with sheer sleeves, matching trousers and a softly draped dupatta.'],
    ['velvet', 'Midnight Embroidered Suit', 'Suit sets', 110000, 'look-midnight-20791993.jpg',
      'Pale embroidery frames the cuffs and hem of this dark tunic. A patterned dupatta falls to the floor.'],
    ['bloom', 'Coral Bloom Kurta Set', 'Kurtas', 165000, 'look-coral-20407208.jpg',
      'A coral kurta with a finely detailed neckline, straight trousers and a sheer dupatta with a floral border.'],
    ['amber', 'Mulberry Suit Set', 'Suit sets', null, 'look-mulberry-34933702.jpg',
      'A deep mulberry tunic with pale embroidery, slim trousers and a sheer, scalloped dupatta.'],
    ['ruby', 'Bridal Red Sharara', 'Bridal wear', null, 'look-ruby-19956041.jpg',
      'A ruby red bridal tunic with wide flared trousers. Gold embroidery edges the matching veil.'],
    ['ivory', 'Ivory Paisley Lehenga', 'Lehengas', null, 'look-ivory-8881954.jpg',
      'Embroidered paisleys sweep around the skirt of this ivory lehenga. A sheer dupatta picks up the detail along its border.'],
    ['veil', 'Coral Veil Lehenga', 'Lehengas', null, 'look-veil-36965763.jpg',
      'A flowing coral dupatta falls across a pale embroidered skirt with a wide gold border. The matching blouse ties at the back.'],
    ['indigo', 'Indigo Bloom Lehenga', 'Lehengas', null, 'look-indigo-28867966.jpg',
      'Rows of pale floral motifs follow the flare of the deep blue skirt. A soft blue dupatta pairs with the short embroidered blouse.'],
    ['mauve', 'Dusty Mauve Lehenga', 'Lehengas', null, 'look-mauve-35441229.jpg',
      'Fine embroidery covers the fitted wrap blouse and full mauve skirt. A sheer drape in a warm peach shade completes the set.'],
    ['periwinkle', 'Periwinkle Suit Set', 'Suit sets', null, 'look-periwinkle-20792010.jpg',
      'A periwinkle tunic and matching trousers with a long, sheer embroidered dupatta.'],
    ['ink', 'Ink Floral Kurta', 'Kurtas', null, 'look-ink-20629002.jpg',
      'A dark floral kurta paired with patterned trousers and a contrasting white dupatta.'],
    ['pearl', 'Pearl Embroidered Kurta', 'Kurtas', null, 'look-pearl-25184951.jpg',
      'A light ivory kurta with a delicately embroidered front and a patterned border along the hem.'],
    ['rose', 'Rosewater Kurta', 'Kurtas', null, 'look-rose-20614161.jpg',
      'A soft rose kurta with a tonal embroidered hem, straight trousers and a sheer drape.'],
    ['blush', 'Blush Bridal Ensemble', 'Bridal wear', null, 'look-blush-15978609.jpg',
      'Intricate embroidery runs the length of this blush bridal outfit and along the edge of its sweeping veil.'],
    ['champagne', 'Champagne Bridal Set', 'Bridal wear', null, 'look-champagne-28210864.jpg',
      'Gold motifs dot the ivory skirt of this bridal set. A matching blouse and a fine sheer dupatta complete the look.'],
    ['crimson', 'Crimson Bridal Set', 'Bridal wear', null, 'look-crimson-29336848.jpg',
      'A crimson bridal skirt with gold floral panels, a short embroidered blouse and a bright matching dupatta.']
  ].map(([key, name, category, price, src, description]) => ({
    id: key, isSample: true, name, category, price, src, description, images: [],
    variants: ['S', 'M', 'L', 'Custom Size'].map(size => ({
      id: key + '-' + size, size, colour: '', stock: 1
    }))
  }));

  // The examples share one set of edits across Home, search and the
  // product page. These entries never become sellable catalog records.
  function edited(item, values = {}) {
    const get = (key, fallback) => window.KayaPages.valid(key,values[key]) ? values[key] : fallback;
    const name = get('text',item.name);
    return {...item, name, description:get('description',item.description),
      src:get('src',item.src), alt:get('alt',name), fit:get('objectFit','cover'),
      position:get('objectPosition','center center')};
  }
  const ready = window.KayaPages?.initial?.then(data => {
    const changes = data.index?.changes || {};
    examples.forEach((item,i) => {
      if (changes['look-' + item.id]) examples[i] = edited(item,changes['look-' + item.id]);
    });
  });

  function photo(item) {
    const picture = document.createElement('img');
    picture.className = 'photo';
    picture.alt = item.alt ?? item.name;
    picture.style.objectPosition = item.position || 'center';
    picture.style.objectFit = item.fit || 'cover';
    picture.src = item.src || item.cards?.[0] || item.image || 'kaya-logo-preview.png';
    return picture;
  }

  const urlFor = item => 'product.html?' + (item.isSample ? 'look=' : 'id=') + encodeURIComponent(item.id);
  const bagKey = 'kaya-product-examples';
  function readBag() {
    try {
      const rows = JSON.parse(sessionStorage.getItem(bagKey) || '[]');
      return rows.filter(row => examples.some(item => item.id === row?.id && item.price != null &&
        item.variants.some(v => v.id === row.variantId)) && row.qty === 1);
    } catch { return []; }
  }
  const saveBag = rows => sessionStorage.setItem(bagKey, JSON.stringify(rows));
  const price = item => item.price == null ? 'Price on request' :
    'Rs. ' + item.price.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});

  function card(item, compact = false, saved = []) {
    const link = document.createElement('a');
    link.className = compact ? 'look-result' : 'piece-link';
    link.href = urlFor(item);
    const frame = document.createElement('div');
    frame.className = 'product-photo';
    frame.setAttribute('aria-hidden', 'true');
    const image = photo(item);
    if (compact && item.thumbs?.[0]) image.src = item.thumbs[0];
    image.loading = 'lazy';
    image.decoding = 'async';
    frame.append(image);
    const info = document.createElement('div');
    info.className = 'product-info';
    const name = document.createElement('div');
    name.className = 'product-name';
    name.textContent = item.name;
    const cost = document.createElement('span');
    cost.className = 'price';
    cost.textContent = compact ? price(item) : price(item).replace(/\.00$/,'');
    info.append(name);
    link.append(frame, info);
    if (compact) {
      info.append(cost);
      return link;
    }
    const tile = document.createElement('article');
    tile.className = 'product';
    if (item.isSample) tile.dataset.look = item.id;
    const meta = document.createElement('div');
    meta.className = 'piece-meta';
    const favorite = document.createElement('button');
    const selected = saved.includes(item.id);
    favorite.type = 'button';
    favorite.className = 'piece-save';
    favorite.dataset.wish = item.id;
    favorite.setAttribute('aria-pressed',String(selected));
    favorite.setAttribute('aria-label', (selected ? 'Remove from saved pieces · ' : 'Save for later · ') + item.name);
    favorite.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 4.1 13C-2.3 6.1 6.3-.5 12 6.5 17.7-.5 26.3 6.1 19.9 13Z"/></svg>';
    meta.append(cost, favorite);
    tile.append(link, meta);
    return tile;
  }

  function renderCards(grid, items, saved = []) {
    const left = grid.scrollLeft;
    grid.classList.add('piece-grid');
    grid.replaceChildren(...items.map(item => card(item,false,saved)));
    grid.scrollLeft = left;
  }

  function renderCategories(group, items, active = '') {
    const categories = new Set(items.map(item => item.category.trim()).filter(Boolean));
    group.replaceChildren(...Array.from(categories,category => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = category === active ? 'filter active' : 'filter';
      button.setAttribute('aria-pressed', String(category === active));
      button.setAttribute('aria-controls', 'allProductsGrid');
      button.dataset.ourFilter = category;
      button.textContent = category;
      return button;
    }));
  }

  function selectCategory(group, active) {
    for (const button of group.querySelectorAll('[data-our-filter]')) {
      const selected = button.dataset.ourFilter === active;
      button.classList.toggle('active',selected);
      button.setAttribute('aria-pressed',String(selected));
    }
  }

  function previewItems(items, category) {
    return items.filter(item => item.category.trim() === category).slice(0,4);
  }

  function renderSearch(results, q, items = examples) {
    const matches = items.filter(item => (item.name + ' ' + item.category).toLowerCase().includes(q));
    results.replaceChildren(...matches.map(item => card(item, true)));
    if (!matches.length) results.textContent = 'No matching looks found.';
  }

  function renderBag() {
    const drawer = document.getElementById('cartDrawer');
    const items = document.getElementById('cartItems');
    const rows = readBag();
    drawer.querySelector('h2').textContent = 'Your preview bag';
    drawer.querySelector('p').textContent = 'These looks are for preview only. Orders are available for catalog items.';
    document.getElementById('checkout').hidden = true;
    document.getElementById('cartCount').textContent = rows.length;
    items.replaceChildren();
    let total = 0;
    for (const row of rows) {
      const item = examples.find(x => x.id === row.id);
      total += item.price;
      const line = document.createElement('div');
      line.className = 'look-row';
      const link = card(item, true);
      link.querySelector('.price').textContent = row.size + ' · ' + price(item);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + item.name);
      remove.onclick = () => {
        saveBag(rows.filter(r => r.variantId !== row.variantId));
        renderBag();
      };
      line.append(link, remove);
      items.append(line);
    }
    if (!rows.length) items.textContent = 'Your preview bag is empty.';
    document.getElementById('subtotal').textContent = price({price: total});
  }

  window.KayaCollection = {renderCards,renderCategories,selectCategory,previewItems,renderSearch};
  if (window.kayaPreview) window.kayaPreview.lookbook = {
    items:examples, ready, edited, photo, urlFor, readBag, saveBag, renderSearch, renderBag,
    get collection() { return categoryOrder.flatMap(category => examples.filter(item => item.category === category)); },
    disclosure: 'This sample look and price are for preview only. The outfit shown is separate from the KAYA catalog.'
  };
})();
