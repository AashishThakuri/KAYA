(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const id = query.get('id');
  const local = Boolean(window.kayaPreview);
  const realBag = local ? 'kaya-local-cart' : 'kaya-cart';
  const lookbook = window.kayaPreview?.lookbook;
  const mail = 'mailto:thesayuri201@gmail.com?subject=';
  const fields = 'id,name,description,price,compare_at_price,status,categories(name),product_images(image_url,display_order,is_primary),product_variants(id,size,colour,stock)';
  const money = price => price == null ? 'Price on request' :
    'Rs. ' + Number(price).toLocaleString(product?.isSample ? 'en-US' : 'en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function link(text, href) {
    const a = make('a', '', text);
    a.href = href;
    return a;
  }
  let product, variant, timer;
  let photoIndex = 0;

  const examples = lookbook?.items || [];
  const urlFor = item => item.isSample ? lookbook.urlFor(item) : 'product.html?id=' + encodeURIComponent(item.id);

  function safeURL(value) {
    if (!value) return '';
    if (window.kayaPreview?.ownsImage(value)) return value;
    try {
      const url = new URL(value, location.href);
      if (['http:', 'https:'].includes(url.protocol)) return url.href;
    } catch {}
    return '';
  }
  function normalise(row) {
    return {
      id: row.id, name: row.name, category: row.categories?.name || 'Collection',
      description: row.description, price: Number(row.price || 0),
      old: Number(row.compare_at_price || 0), ...KayaPhotos.catalog(row, safeURL)
    };
  }
  function photo(item, index = 0, main = false, thumbnail = false) {
    if (item.isSample) return lookbook.photo(item);
    const img = make('img', 'photo');
    img.alt = item.name + (index ? ', view ' + (index + 1) : '');
    img.decoding = 'async';
    if (main) img.fetchPriority = 'high';
    else img.loading = 'lazy';
    const placeholder = () => {
      img.onerror = null;
      img.classList.add('placeholder');
      img.alt = 'Photograph unavailable for ' + item.name;
      img.src = 'kaya-logo-preview.png';
    };
    img.onerror = placeholder;
    const src = main ? item.images[index] : (thumbnail ? item.thumbs[index] : item.cards[index]);
    if (src) img.src = src;
    else placeholder();
    return img;
  }
  function showImage(n) {
    photoIndex = n;
    const img = photo(product, n, true);
    img.id = 'mainImage';
    $('mainPhoto').replaceChildren(img);
    [...$('galleryThumbs').children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === n)));
  }
  function showPanel(title, content, zoom = false) {
    $('panelTitle').textContent = title;
    $('panelBody').replaceChildren(...content);
    $('panel').classList.toggle('zoom', zoom);
    if (!$('panel').open) $('panel').showModal();
  }
  $('panel').addEventListener('click', e => {
    if (e.target !== $('panel')) return;
    const r = e.target.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
  });
  $('mainPhoto').onclick = () => showPanel(product.name, [photo(product, photoIndex, true)], true);
  function notify(text) {
    clearTimeout(timer);
    $('toast').textContent = text;
    $('toast').classList.add('show');
    timer = setTimeout(() => $('toast').classList.remove('show'), 2600);
  }
  function guide() {
    const list = make('dl');
    for (const [part, hint] of [
      ['Bust', 'Measure around the fullest part of your chest.'],
      ['Waist', 'Wrap the tape around your natural waist, keeping it level.'],
      ['Hips', 'Measure around the widest part of your hips.']
    ]) list.append(make('dt', '', part), make('dd', '', hint));
    showPanel('Size guide', [
      make('p', '', 'Use a soft measuring tape and leave enough room to slip one finger under it.'),
      list,
      make('p', '', 'Available sizes vary by style. Send your measurements to our stylist for a fit recommendation.'),
      link('Ask about ' + product.name, $('stylist').href)
    ]);
  }

  function createChoices(key, label) {
    const options = [...new Set(product.variants.map(v => v[key]).filter(Boolean))];
    if (!options.length || (key === 'colour' && options.length === 1 && product.variants.every(v => v.colour))) return;
    const group = make('div', 'option-set');
    const head = make('div', 'option-label', label);
    if (key === 'size') {
      const button = make('button', 'guide', 'Size guide');
      button.setAttribute('aria-haspopup', 'dialog');
      button.onclick = guide;
      head.append(button);
    }
    const list = make('div', 'choice-list');
    list.setAttribute('role','group');
    list.setAttribute('aria-label', label);
    for (const value of options) {
      const button = make('button', 'choice', value);
      button.dataset.key = key;
      button.value = value;
      const matching = product.variants.filter(v => v[key] === value && Number(v.stock) > 0);
      button.disabled = !matching.length;
      const other = key === 'size' ? 'colour' : 'size';
      button.onclick = () => {
        variant = matching.find(v => v[other] === variant?.[other]) || matching[0];
        if (Number.isInteger(variant.photoIndex)) showImage(variant.photoIndex);
        updateSelection();
      };
      list.append(button);
    }
    group.append(head, list);
    $('options').append(group);
  }
  function updateSelection() {
    document.querySelectorAll('.choice').forEach(button => {
      button.setAttribute('aria-pressed', String(button.value === variant?.[button.dataset.key]));
    });
    const request = product.price == null;
    const available = Number(variant?.stock) > 0;
    $('stockMessage').textContent = !available ? 'Out of stock' :
      variant.size === 'Custom Size' ? 'Contact our stylist to confirm your measurements.' :
      product.isSample ? '' : [variant.colour, variant.stock + ' available'].filter(Boolean).join(' · ');
    for (const button of [$('addToBag'), $('buyNow')]) {
      button.disabled = !available || request;
      button.hidden = request;
    }
    $('requestPrice').hidden = !request;
    $('requestPrice').href = mail + encodeURIComponent('Price enquiry — ' + product.name + ' ' + (variant?.size || ''));
  }

  function readBag() {
    try {
      if (product?.isSample) return lookbook.readBag();
      const bag = localStorage.getItem(realBag);
      const rows = JSON.parse(bag || '[]');
      return Array.isArray(rows) ? rows.filter(v => v?.variantId && Number(v.qty) > 0) : [];
    } catch { return []; }
  }
  function countBag() {
    $('bagCount').textContent = readBag().reduce((sum, row) => sum + Number(row.qty), 0);
  }
  function saveBag(rows) {
    try {
      if (product.isSample) lookbook.saveBag(rows);
      else localStorage.setItem(realBag, JSON.stringify(rows));
      countBag();
      return true;
    } catch {
      notify('Your browser could not save the bag.');
      return false;
    }
  }
  function sampleSummary(review) {
    const rows = readBag();
    const content = [];
    let total = 0;
    for (const row of rows) {
      const item = examples.find(x => x.id === row.id);
      if (!item) continue;
      const line = make('div', 'preview-item');
      const desc = link(item.name, urlFor(item));
      desc.append(make('small','',row.size + ' · ' + money(item.price)));
      const remove = make('button','','Remove');
      remove.onclick = () => {
        if (saveBag(rows.filter(x => x.variantId !== row.variantId))) sampleSummary(false);
      };
      line.append(photo(item), desc, remove);
      content.push(line);
      total += item.price;
    }
    if (content.length) {
      const subtotal = make('p', 'preview-total', 'Subtotal');
      subtotal.append(make('span', '', money(total)));
      content.push(subtotal);
    } else content.push(make('p', '', 'Your preview bag is empty.'));
    content.push(make('p', '', 'These looks illustrate the design. Only items in the store catalog can be ordered.'));
    if (!review && rows.length) {
      const reviewButton = make('button','purchase-button','Review selection');
      reviewButton.onclick = () => sampleSummary(true);
      content.push(reviewButton);
    }
    content.push(link('Visit the store', 'index.html#bestsellers'));
    showPanel(review ? 'Preview order' : 'Preview bag', content);
  }
  function addToBag(buyNow) {
    if (!variant || variant.stock <= 0 || product.price == null) return;
    const rows = readBag();
    const existing = rows.find(x => x.id === product.id && x.variantId === variant.id);
    if (existing && Number(existing.qty) >= Number(variant.stock)) {
      if (!buyNow) return notify(product.isSample ? 'This size is already in your preview bag.' : 'Maximum available stock reached.');
    } else {
      if (existing) existing.qty = Number(existing.qty) + 1;
      else rows.push({
        id: product.id, variantId: variant.id, name: product.name, image: product.thumbs?.[variant.photoIndex] || product.images[0] || '',
        price: product.price, size: variant.size, colour: variant.colour, stock: Number(variant.stock), qty: 1
      });
      if (!saveBag(rows)) return;
    }
    if (buyNow) {
      if (product.isSample) sampleSummary(true);
      else location.assign('index.html?next=checkout');
    } else notify(product.isSample ? 'Added to your preview bag.' : 'Added to your bag.');
  }
  $('addToBag').onclick = () => addToBag(false);
  $('buyNow').onclick = () => addToBag(true);
  window.addEventListener('pageshow', countBag);
  window.addEventListener('storage', countBag);

  function recommendations(other) {
    const related = other.filter(x => x.id !== product.id);
    if (!product.isSample) related.sort((a,b) => Number(b.category === product.category) - Number(a.category === product.category));
    for (const item of related.slice(0,4)) {
      const tile = link('', urlFor(item));
      tile.className = 'related-item';
      const visual = make('span', 'item-photo');
      visual.setAttribute('aria-hidden', 'true');
      visual.append(photo(item));
      tile.append(visual, make('span', 'item-name', item.name), make('span', 'item-price', money(item.price)));
      $('relatedGrid').append(tile);
    }
    $('related').hidden = !related.length;
  }
  function render(data) {
    product = data;
    document.title = product.name + ' | KAYA';
    $('currentName').textContent = $('productTitle').textContent = product.name;
    $('collectionName').textContent = product.category;
    $('price').textContent = money(product.price);
    if (product.old > product.price) {
      $('comparePrice').textContent = money(product.old);
      $('comparePrice').hidden = false;
    }
    $('productDescription').textContent = product.description || 'Contact our stylist for more information about ' + product.name + '.';
    $('stylist').href = mail + encodeURIComponent('Fit and styling — ' + product.name);
    if (product.isSample) {
      document.querySelector('.price-note').textContent = 'Lookbook preview · Sample prices in NPR';
      $('productDeclaration').textContent = lookbook.disclosure;
      $('bagLink').onclick = e => { e.preventDefault(); sampleSummary(false); };
      $('bagLink').setAttribute('aria-label', 'Open preview bag');
    }
    if (product.images.length > 1) product.images.forEach((url, i) => {
      const thumb = make('button', 'thumb');
      thumb.setAttribute('aria-label', 'View image ' + (i + 1));
      thumb.append(photo(product, i, false, true));
      thumb.onclick = () => showImage(i);
      $('galleryThumbs').append(thumb);
    });
    variant = product.variants.find(v => v.stock > 0 && v.photoIndex === 0) ||
      product.variants.find(v => v.stock > 0) || product.variants[0];
    showImage(variant?.photoIndex ?? 0);
    createChoices('size', 'Size');
    createChoices('colour', 'Colour');
    updateSelection();
    countBag();
    const url = new URL(urlFor(product), location.href).href;
    $('shareFacebook').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url);
    $('shareWhatsApp').href = 'https://wa.me/?text=' + encodeURIComponent(product.name + ' ' + url);
    $('copyLink').onclick = async () => {
      try { await navigator.clipboard.writeText(url); notify('Product link copied.'); }
      catch { showPanel('Product link', [link(url, url)]); }
    };
    $('loadingState').hidden = true;
    $('productView').hidden = false;
  }
  function errorPage(message) {
    $('loadingState').hidden = $('productView').hidden = true;
    $('unavailable').hidden = false;
    $('loadError').textContent = message;
  }
  async function load() {
    if (lookbook) await lookbook.ready;
    const example = local && !id && examples.find(x => x.id === query.get('look'));
    if (example) { render(example); recommendations(examples); return; }
    if (!db) return errorPage('We could not connect to the store. Try refreshing this page.');
    const active = () => db.from('products').select(fields).eq('status', 'active');
    if (local) {
      const {data, error} = await active().order('created_at', {ascending:false});
      if (error) throw error;
      const items = data.map(normalise);
      if (!id && !items.length) {
        render(examples[0]);
        recommendations(examples);
        return;
      }
      const current = id ? items.find(x => x.id === id) : items[0];
      if (!current) return errorPage('Choose another item from the collection.');
      render(current);
      recommendations(items);
      return;
    }
    const request = id ? active().eq('id',id) : active().order('created_at',{ascending:false}).limit(1);
    const {data,error} = await request.maybeSingle();
    if (error) throw error;
    if (!data) return errorPage('Choose another item from the collection.');
    render(normalise(data));
    const related = await active().neq('id',data.id).order('created_at',{ascending:false}).limit(12);
    if (related.data) recommendations(related.data.map(normalise));
  }
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.querySelector('.kaya-local-links');
    if (bar) document.querySelector('.closing').append(bar);
  });
  load().catch(error => {
    if (!product) errorPage('We couldn’t load the product details. Please try again.');
    console.error('Product page', error);
  });
})();
