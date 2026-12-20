/* Local page editor. The iframe contains a script-free copy of an actual
   template. Clicking a link, checkout button or form only selects it. */
(() => {
  'use strict';
  const api = window.KayaPages;
  const byId = id => document.getElementById('pe' + id);
  const pageSelect = byId('Page'), section = byId('Section'), element = byId('Element');
  const frame = byId('Frame'), stage = byId('Stage'), fields = byId('Fields');
  const save = byId('Save'), status = byId('Status'), note = byId('Note');
  const auth = ['login','signup','reset-password'];
  const drafts = new Map();
  let page, draft, entries, current, screen, busy = false, batch;
  let phone = window.matchMedia('(max-width:600px)').matches;
  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  };
  function tell(text, type = '') {
    status.textContent = text;
    status.dataset.type = type;
  }
  function options(control, rows, selected) {
    control.replaceChildren(...rows.map(([value,title]) => new Option(title,value)));
    if (selected != null) control.value = selected;
  }
  const same = (a,b) => Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => a[k] === b[k]);
  const dirty = d => !!d && !same(d.changes,d.saved);
  const editable = ['localhost','127.0.0.1'].includes(location.hostname) && !!window.kayaPreview;
  function invalid() {
    for (const [key,values] of Object.entries(draft.changes)) {
      for (const [field,value] of Object.entries(values)) {
        if (!api.valid(field,value)) return {key,field};
      }
    }
  }
  function controls() {
    const hasEdits = dirty(draft);
    save.disabled = busy || !hasEdits || !editable;
    byId('Undo').disabled = busy || !draft?.undo.length;
    byId('Redo').disabled = busy || !draft?.redo.length;
    byId('Reset').disabled = busy || !draft?.changes[current?.key];
    byId('ResetPage').disabled = busy || !Object.keys(draft?.changes || {}).length;
    pageSelect.disabled = busy;
    section.disabled = element.disabled = busy || !current;
    fields.inert = busy;
    frame.inert = busy;
    for (const option of pageSelect.options) {
      option.textContent = api.pages[option.value] + (dirty(drafts.get(option.value)) ? ' •' : '');
    }
    if (!draft || busy) return;
    const issue = invalid();
    if (issue) {
      const label = entries.get(issue.key)?.name || 'the selected element';
      tell('Check the ' + ({href:'link',src:'image URL',email:'email',fontSize:'font size'}[issue.field] || 'value') + ' for “' + label + '”.','error');
    } else if (!editable) tell('Open this editor on localhost to save changes.');
    else if (hasEdits) tell('Unsaved changes to ' + api.pages[page] + '.');
    else tell('Changes save to the local KAYA folder.');
  }
  function resize() {
    const available = stage.clientWidth;
    if (!available) return;
    const width = phone ? 390 : Math.max(1024,available);
    const scale = Math.min(1,available / width);
    frame.style.width = width + 'px';
    frame.style.height = Math.ceil(stage.clientHeight / scale) + 'px';
    frame.style.transform = 'translateX(-50%) scale(' + scale + ')';
  }
  new ResizeObserver(resize).observe(stage);
  function device(isPhone) {
    phone = isPhone;
    byId('Phone').setAttribute('aria-pressed',String(phone));
    byId('Desktop').setAttribute('aria-pressed',String(!phone));
    resize();
    if (current) focusElement(current);
  }
  byId('Phone').onclick = () => device(true);
  byId('Desktop').onclick = () => device(false);
  device(phone);

  async function template(name) {
    const response = await fetch(name + '.html',{cache:'no-store'});
    if (!response.ok) throw new Error('The page template could not be loaded.');
    const doc = new DOMParser().parseFromString(await response.text(),'text/html');
    doc.querySelectorAll('script,iframe,object,embed,base,meta[http-equiv],link[rel="preload"]').forEach(n => n.remove());
    for (const node of doc.querySelectorAll('*')) {
      for (const attr of node.getAttributeNames()) {
        if (/^on/i.test(attr) || attr === 'autofocus') node.removeAttribute(attr);
      }
    }
    doc.querySelectorAll('form,input,textarea').forEach(n => n.setAttribute('autocomplete','off'));
    const style = doc.createElement('style');
    style.textContent = [
      'html,body,* {scroll-behavior:auto!important; animation:none!important; transition:none!important}',
      '[data-pe] {cursor:pointer!important; scroll-margin-block:76px}',
      '[data-pe-hover] {outline:2px dashed #c5804d!important;outline-offset:-2px}',
      '[data-pe-active] {outline:3px solid #bd6742!important; outline-offset:2px!important; box-shadow:0 0 0 2px #fffcf5!important}',
      'img[data-pe-active],section[data-pe-active] {outline-offset:-4px!important}',
      '.page-home .hero-stage:after,.page-home .hero-inner:after,.page-home .hero-content {pointer-events:none!important}',
      '.page-home .hero-content > * {pointer-events:auto!important}',
      'button:disabled {pointer-events:auto!important}',
      '[data-catalog], [data-catalog] * {cursor:pointer!important}',
      '[data-pe-reveal] {display:block!important; visibility:visible!important; opacity:1!important}',
      'body {overflow-x:hidden}'
    ].join('\n');
    doc.head.append(style);
    doc.body.dataset.editorPage = name;
    return '<!doctype html>' + doc.documentElement.outerHTML;
  }

  function filterPreview(doc, category) {
    window.KayaCollection.selectCategory(doc.getElementById('ourProductCategories'),category);
    const cards = doc.querySelectorAll('#allProductsGrid [data-preview-category]');
    let visible = 0;
    for (const card of cards) {
      const match = !category || card.dataset.previewCategory === category;
      card.hidden = !match || (page === 'index' && visible >= 4);
      if (!card.hidden) visible++;
    }
    if (page === 'products') {
      doc.getElementById('productCount').textContent = visible + (visible === 1 ? ' product' : ' products');
      doc.getElementById('clearFilters').hidden = !category;
    }
  }

  // Use available products for context, never include their data in a page save.
  async function populate(doc) {
    const get = id => doc.getElementById(id);
    const looks = window.kayaPreview?.lookbook;
    const items = products.filter(p => p.status === 'active');
    let sample = items[0] || looks?.items[0];
    const photo = item => {
      if (item.isSample) return looks.photo(item);
      const img = doc.createElement('img');
      img.src = productImage(item.id) || 'kaya-logo-preview.png';
      img.alt = item.name;
      return img;
    };
    const price = item => item.price == null ? 'Price on request' : 'Rs. ' + Number(item.price).toLocaleString('en-US');
    if (page === 'index' || page === 'products') {
      const home = page === 'index';
      const samples = !items.length && looks;
      const collection = get('allProductsGrid');
      let catalog = samples ? looks.collection : items.map(item => ({...item, image:productImage(item.id),
        category:categories.find(c => c.id === item.category_id)?.name?.trim() || 'Other'}));
      if (!samples) collection.dataset.catalog = 'true';
      if (home) {
        const grid = get('productGrid');
        if (samples) {
          window.KayaCollection.renderCards(grid,looks.items.slice(0,5));
          get('lookBuilder').hidden = true;
        } else {
          grid.dataset.catalog = 'true';
          const leaders = [...getBestSellingProductIds()];
          const rank = p => leaders.includes(p.id) ? leaders.indexOf(p.id) : leaders.length;
          window.KayaCollection.renderCards(grid,catalog.slice().sort((a,b) => rank(a)-rank(b)).slice(0,5));
        }
      } else if (samples) {
        const edits = drafts.get('index') || await api.read('index');
        catalog = catalog.map(item => looks.edited(item,edits.changes['look-' + item.id]));
      }
      window.KayaCollection.renderCategories(get('ourProductCategories'),catalog);
      window.KayaCollection.renderCards(collection,catalog);
      catalog.forEach((item,i) => {
        const card = collection.children[i];
        card.dataset.previewCategory = item.category;
        if (!home && samples) card.dataset.sampleKey = 'look-' + item.id;
      });
      filterPreview(doc,home ? catalog[0]?.category || '' : '');
      get('adminLink').hidden = true;
      get('signInLink').href = 'account.html';
      if (editable && home) {
        get('placeOrder').textContent = 'Save test order';
        doc.querySelector('#checkoutForm .checkout-step-title').textContent = 'Local test only · Use sample details';
        doc.querySelector('#orderConfirmation h2').textContent = 'Test order saved';
        doc.querySelector('#orderConfirmation p').textContent = 'Only this browser can see the order. No payment or delivery was requested.';
      }
    }
    if (page === 'product') {
      get('productView').hidden = false;
      get('loadingState').hidden = true;
      get('related').hidden = false;
      if (sample) {
        if (sample.isSample) {
          const home = await api.read('index');
          sample = looks.edited(sample,home.changes['look-' + sample.id]);
          get('mainPhoto').dataset.sampleKey = 'look-' + sample.id;
        } else {
          byId('View').href = 'product.html?id=' + encodeURIComponent(sample.id);
        }
        get('mainPhoto').append(photo(sample));
        get('currentName').textContent = get('productTitle').textContent = sample.name;
        get('price').textContent = price(sample);
        get('productDescription').textContent = sample.description || '';
        get('collectionName').textContent = sample.category || 'Collection';
        if (sample.isSample) {
          doc.querySelector('.price-note').textContent = 'Lookbook preview · Sample prices in NPR';
          get('productDeclaration').textContent = looks.disclosure;
        }
      }
      for (const id of ['productTitle','price','mainPhoto','productDescription','currentName','galleryThumbs']) {
        get(id).dataset.catalog = 'true';
      }
      doc.querySelectorAll('.purchase button').forEach(btn => btn.disabled = false);
    }
    if (editable && page === 'help') {
      get('accountHelp').textContent = 'No sign-in is needed for this local preview. Test orders stay in this browser.';
    }
    if (page === 'account') {
      get('ordersList').replaceChildren();
      get('emptyOrders').hidden = false;
      if (editable) get('accountScope').textContent = 'Profile and orders are saved only in this browser.';
    }
  }
  function addSampleFields(doc) {
    const looks = window.kayaPreview?.lookbook;
    if (page !== 'index' || !looks) return;
    for (const look of looks.items) {
      const cards = doc.querySelectorAll(':is(#productGrid,#allProductsGrid) [data-look="' + look.id + '"]');
      if (!cards.length) continue;
      const key = 'look-' + look.id;
      for (const card of cards) card.dataset.pe = key;
      entries.set(key,{
        el:cards[0], key, kind:'Look', name:look.name, group:'Sample looks',
        base:{src:look.src,alt:look.name,text:look.name,description:look.description},
        paint(values) {
          const item = looks.edited(look,values);
          for (const card of cards) {
            card.querySelector('.product-name').textContent = item.name;
            card.querySelector('.product-photo').replaceChildren(looks.photo(item));
          }
        }
      });
    }
  }
  function pageNote() {
    note.replaceChildren();
    if (['index','products','product'].includes(page)) {
      if (page === 'index' && entries.has('look-espresso')) note.append('Select a sample photo to edit its look. ');
      const link = make('button','Products');
      link.type = 'button';
      link.onclick = () => navigateToPage('products');
      note.append('Manage product photos, descriptions, prices and stock in ',link,'.');
    } else if (auth.includes(page) || page === 'account') {
      note.textContent = 'Sign-in is turned off for this local preview. You can still edit the account templates here.';
    }
  }
  function bindPreview(doc) {
    for (const item of entries.values()) {
      if (item.key === 'page') continue;
      if (!item.el.dataset.pe) item.el.dataset.pe = item.key;
    }
    let hovering;
    const find = target => target.closest('[data-pe]');
    doc.addEventListener('pointerover',event => {
      hovering?.removeAttribute('data-pe-hover');
      hovering = find(event.target);
      hovering?.setAttribute('data-pe-hover','');
    });
    doc.addEventListener('pointerout',() => hovering?.removeAttribute('data-pe-hover'));
    doc.addEventListener('submit',e => e.preventDefault(),true);
    doc.addEventListener('mousedown',e => e.preventDefault(),true);
    doc.addEventListener('auxclick',e => e.preventDefault(),true);
    doc.addEventListener('click',e => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const filter = e.target.closest('[data-our-filter]');
      if (filter) {
        const reset = page === 'products' && filter.getAttribute('aria-pressed') === 'true';
        filterPreview(doc,reset ? '' : filter.dataset.ourFilter);
        return;
      }
      if (e.target.closest('#clearFilters')) filterPreview(doc,'');
      const sample = e.target.closest('[data-sample-key]');
      if (sample) {
        load('index',sample.dataset.sampleKey);
        return;
      }
      if (e.target.closest('[data-catalog]')) {
        tell('Product photos, prices and details are edited in Products.');
        note.scrollIntoView({block:'nearest'});
        return;
      }
      const found = find(e.target);
      if (found?.dataset.look && entries.has(found.dataset.pe)) {
        entries.get(found.dataset.pe).el.removeAttribute('data-pe-active');
        entries.get(found.dataset.pe).el = found;
      }
      if (found) selectItem(found.dataset.pe,false);
    },true);
    doc.querySelectorAll('input,textarea').forEach(el => el.readOnly = true);
  }

  async function load(name,selection) {
    if (busy || !Object.hasOwn(api.pages,name)) return;
    busy = true;
    controls();
    tell('Loading ' + api.pages[name] + '…');
    try {
      const held = drafts.get(name);
      const [html,data] = await Promise.all([template(name),dirty(held) ? held : api.read(name)]);
      page = name;
      draft = dirty(held) ? held : {saved:data.changes,changes:data.changes,revision:data.revision,undo:[],redo:[]};
      drafts.set(name,draft);
      pageSelect.value = name;
      byId('View').href = name + '.html' + (name === 'product' ? '?look=espresso' : '');
      byId('View').hidden = auth.includes(name) && editable;
      current = null;
      fields.replaceChildren();
      frame.style.visibility = 'hidden';
      resize();
      frame.srcdoc = html;
      // Images and web fonts may continue loading after the template is ready.
      await new Promise((resolve,reject) => {
        const end = Date.now() + 15000;
        const check = () => {
          const doc = frame.contentDocument;
          if (doc?.body?.dataset.editorPage === name && doc.readyState !== 'loading') resolve();
          else if (Date.now() > end) reject(new Error('Preview timed out. Reopen Pages to try again.'));
          else setTimeout(check,25);
        };
        setTimeout(check,20);
      });
      screen = frame.contentDocument;
      await populate(screen);
      entries = api.scan(screen);
      addSampleFields(screen);
      for (const [key,values] of Object.entries(draft.changes)) {
        if (entries.has(key)) api.apply(entries.get(key),values,true);
      }
      bindPreview(screen);
      const groups = [...new Set(Array.from(entries.values(),i => i.group))];
      options(section,groups.map(g => [g,g]));
      const initial = entries.get(selection) || entries.get(draft.selection) ||
        Array.from(entries.values()).find(i => i.el.matches(page === 'product' ? '.price-note' : 'h1'));
      selectItem(initial?.key || 'page',!!(selection || draft.selection));
      pageNote();
      frame.style.visibility = '';
      busy = false;
      controls();
    } catch (e) {
      busy = false;
      controls();
      pageSelect.value = page || name;
      tell(e.message,'error');
    }
  }

  function reveal(item) {
    const {el} = item;
    screen.querySelectorAll('[data-pe-reveal]').forEach(n => n.removeAttribute('data-pe-reveal'));
    const inside = selector => !!el.closest(selector);
    if (page === 'index' || page === 'products') {
      if (el.hidden && el.dataset.previewCategory) filterPreview(screen,el.dataset.previewCategory);
      const search = screen.getElementById('searchDrawer');
      if (inside('#searchDrawer')) {
        if (!search.open) search.showModal();
      } else if (search.open) search.close();
    }
    if (page === 'index') {
      for (const id of ['cartDrawer','checkoutModal','productModal']) {
        screen.getElementById(id).classList.toggle('open',inside('#' + id));
      }
      screen.getElementById('orderConfirmation').hidden = !inside('#orderConfirmation');
      screen.getElementById('checkoutForm').hidden = inside('#orderConfirmation');
      screen.getElementById('socialLinksPanel').hidden = !inside('#socialLinksPanel');
      if (inside('#lookBuilder,#ourProducts')) el.closest('section').hidden = false;
    }
    if (page === 'product') {
      screen.getElementById('unavailable').hidden = !inside('#unavailable');
      screen.getElementById('productView').hidden = inside('#unavailable');
    }
    if (page === 'account') {
      const target = el.closest('.section')?.id || el.closest('[data-section]')?.dataset.section;
      if (target) {
        for (const tab of screen.querySelectorAll('[data-section]')) {
          const active = tab.dataset.section === target;
          tab.classList.toggle('active',active);
          tab.setAttribute('aria-selected',String(active));
          screen.getElementById(tab.dataset.section).classList.toggle('active',active);
        }
      }
    }
    if (el.closest('details')) el.closest('details').open = true;
    if (item.key !== 'page' && !el.getClientRects().length && !draft.changes[item.key]?.hidden) {
      for (let n = el; n && n !== screen.body; n = n.parentElement) {
        if (screen.defaultView.getComputedStyle(n).display === 'none' && !n.style.getPropertyValue('display')) {
          n.setAttribute('data-pe-reveal','');
        }
      }
    }
  }
  function focusElement(item) {
    if (item.key === 'page') return;
    item.el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  }
  function itemTitle(item) {
    const title = draft.changes[item.key]?.text || item.name;
    return item.kind + ' · ' + title.replace(/\s+/g,' ').slice(0,78);
  }
  function selectItem(key,scroll = true) {
    const item = entries.get(key);
    if (!item) return;
    batch = null;
    current?.el.removeAttribute('data-pe-active');
    current = item;
    draft.selection = key;
    section.value = item.group;
    const items = Array.from(entries.values()).filter(i => i.group === item.group);
    options(element,items.map(i => [i.key,itemTitle(i)]),key);
    reveal(item);
    if (key !== 'page') item.el.setAttribute('data-pe-active','');
    if (scroll) focusElement(item);
    inspector();
    controls();
  }
  section.onchange = () => {
    const items = Array.from(entries.values()).filter(i => i.group === section.value);
    const preferred = items.find(i => i.key === 'page') || items.find(i => i.kind === 'Heading') || items.find(i => i.kind !== 'Section') || items[0];
    selectItem(preferred.key);
  };
  element.onchange = () => selectItem(element.value);

  // Drafts use structural sharing so undo never copies image data.
  function record(key,changes,field) {
    const id = field && key + '.' + field;
    if (!id || id !== batch) {
      draft.undo.push({key,changes:draft.changes});
      if (draft.undo.length > 60) draft.undo.shift();
    }
    batch = id;
    draft.redo = [];
    draft.changes = changes;
  }
  function change(field,value) {
    if (busy) return;
    const key = current.key;
    const values = {...draft.changes[key]};
    if (value == null || value === current.base[field] || (field === 'hidden' && value !== 'yes')) delete values[field];
    else values[field] = value;
    if (same(values,draft.changes[key] || {})) return;
    const changes = {...draft.changes};
    if (!Object.keys(values).length) delete changes[key];
    else changes[key] = same(values,draft.saved[key] || {}) ? draft.saved[key] : values;
    record(key,changes,field);
    api.apply(current,values,true);
    if (field === 'text') element.selectedOptions[0].textContent = itemTitle(current);
    controls();
  }
  function restore(changes,key) {
    const previous = draft.changes;
    draft.changes = changes;
    for (const k of new Set([...Object.keys(previous),...Object.keys(changes)])) {
      if (previous[k] !== changes[k] && entries.has(k)) api.apply(entries.get(k),changes[k] || {},true);
    }
    selectItem(key);
  }
  function move(from,to) {
    if (busy || !draft[from].length) return;
    const step = draft[from].pop();
    draft[to].push({key:step.key,changes:draft.changes});
    restore(step.changes,step.key);
  }
  byId('Undo').onclick = () => move('undo','redo');
  byId('Redo').onclick = () => move('redo','undo');
  function reset(all) {
    const key = current.key;
    const changes = all ? {} : {...draft.changes};
    delete changes[key];
    record(key,draft.changes,null);
    restore(changes,key);
    tell((all ? 'Page' : 'Element') + ' reset in this draft. Undo or save changes.');
  }
  byId('Reset').onclick = () => reset(false);
  byId('ResetPage').onclick = () => reset(true);
  fields.addEventListener('focusout',() => {batch = null;});
  const valueOf = field => draft.changes[current.key]?.[field] ?? current.base[field] ?? '';
  const colorHex = str => {
    const channels = str.match(/\d+/g);
    return !channels || channels[3] === '0' ? '#ffffff' :
      '#' + channels.slice(0,3).map(c => (+c).toString(16).padStart(2,'0')).join('');
  };
  function field(parent,title,key,type = 'text',setup = {}) {
    const label = make('label',title);
    const input = make(type === 'textarea' ? 'textarea' : type === 'select' ? 'select' : 'input');
    input.dataset.field = key;
    label.htmlFor = input.id = 'pe-field-' + key;
    if (input.tagName === 'INPUT') input.type = type;
    const val = valueOf(key);
    if (type === 'select') options(input,setup.options,val);
    else if (type === 'checkbox') {
      label.className = 'pe-check';
      input.checked = val === (setup.yes || 'yes');
    } else if (type === 'number') {
      input.min = setup.min ?? 0;
      input.max = setup.max ?? 200;
      input.placeholder = setup.placeholder || 'Auto';
      if (val) input.value = parseInt(val,10);
    } else if (type === 'color') {
      input.value = val || colorHex(screen.defaultView.getComputedStyle(current.el)[key]);
    } else {
      input.value = key === 'src' && val.startsWith('data:') ? '' : val;
      if (type === 'textarea') input.rows = Math.max(2,Math.min(8,Math.ceil(val.length / 42)));
      input.placeholder = setup.placeholder || '';
      input.maxLength = 24000;
    }
    input.oninput = () => {
      let value = input.value;
      if (type === 'checkbox') value = input.checked ? (setup.yes || 'yes') : (setup.no || null);
      if (type === 'number' && value) value += 'px';
      if (type === 'number' || type === 'select') value ||= null;
      if (key === 'href' || key === 'src') value = value.trim() || null;
      if (key === 'email') value = value.trim();
      change(key,value);
    };
    if (type === 'checkbox') label.prepend(input);
    else if (type === 'color') {
      const wrap = make('div');
      wrap.className = 'pe-color';
      const clear = make('button','Clear');
      clear.type = 'button';
      clear.onclick = e => {
        e.preventDefault();
        change(key,null);
        input.value = colorHex(screen.defaultView.getComputedStyle(current.el)[key]);
      };
      wrap.append(input,clear);
      label.append(wrap);
    } else label.append(input);
    parent.append(label);
    return input;
  }
  function upload() {
    const label = make('label','Replace image');
    label.className = 'pe-upload';
    const input = make('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/gif';
    const hint = make('small',valueOf('src').startsWith('data:') ? 'New photo selected' : 'JPG, PNG, WebP or GIF up to 8 MB');
    label.append(input,hint);
    fields.append(label);
    input.onchange = async () => {
      const file = input.files[0], selected = current;
      if (!file) return;
      if (file.size > 8*1024*1024 || !input.accept.split(',').includes(file.type)) {
        hint.textContent = 'Use a JPG, PNG, WebP or GIF up to 8 MB.';
        input.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => hint.textContent = 'The image could not be opened.';
      reader.onload = async () => {
        try {
          const photo = new Image();
          photo.src = reader.result;
          await photo.decode();
          if (selected !== current || busy) return;
          change('src',reader.result);
          document.getElementById('pe-field-src').value = '';
          hint.textContent = 'New photo selected';
        } catch { hint.textContent = 'Choose a valid image file.'; }
      };
      reader.readAsDataURL(file);
    };
  }
  function styleTools() {
    const more = make('details'), container = make('div');
    container.className = 'pe-properties';
    more.append(make('summary','Appearance'),container);
    const row = () => {
      const div = make('div');
      div.className = 'pe-row';
      container.append(div);
      return div;
    };
    const colors = row();
    field(colors,'Text color','color','color');
    field(colors,'Background','backgroundColor','color');
    if (current.kind !== 'Image') {
      const fonts = row();
      field(fonts,'Size (px)','fontSize','number',{min:8,max:160});
      field(fonts,'Weight','fontWeight','select',{options:[['','Default'],['300','Light'],['400','Regular'],['500','Medium'],['600','Semibold'],['700','Bold'],['800','Extra bold']]});
      field(container,'Alignment','textAlign','select',{options:[['','Default'],['left','Left'],['center','Center'],['right','Right']]});
    }
    const padding = row();
    field(padding,'Top & bottom (px)','paddingBlock','number');
    field(padding,'Sides (px)','paddingInline','number');
    field(container,'Corner radius (px)','borderRadius','number');
    fields.append(more);
  }
  function inspector() {
    fields.replaceChildren();
    const {base,kind} = current;
    if (current.key === 'page') {
      field(fields,'Page title','title');
      field(fields,'Search description','description','textarea');
      return;
    }
    if (kind === 'Look') {
      fields.append(make('small','This sample appears on Home and its product page.'));
      field(fields,'Look name','text');
    } else if ('text' in base) {
      const label = kind === 'Button' ? 'Button text' : kind === 'Link' ? 'Link text' : 'Text';
      field(fields,label,'text',kind === 'Button' || kind === 'Link' ? 'text' : 'textarea');
    }
    if ('src' in base) {
      upload();
      field(fields,'Image URL or file in KAYA','src','text',{placeholder:'https://… or a local filename'});
      field(fields,'Alt text','alt');
      field(fields,'Image fit','objectFit','select',{options:[['','Default'],['cover','Fill and crop'],['contain','Fit entire image']]});
      field(fields,'Image position','objectPosition','select',{options:[
        ['','Default'],['center top','Top'],['left center','Left'],['center center','Center'],
        ['right center','Right'],['center bottom','Bottom']
      ]});
    }
    if (kind === 'Look') {
      field(fields,'Description','description','textarea');
      return;
    }
    if ('href' in base) {
      field(fields,'Destination','href','text',{placeholder:'Page, #section, URL, mailto: or tel:'});
      field(fields,'Open in a new tab','target','checkbox',{yes:'_blank',no:'_self'});
    }
    if ('email' in base) field(fields,'Send feedback to','email','email');
    if ('placeholder' in base) field(fields,'Placeholder','placeholder');
    if ('label' in base) field(fields,'Accessible label','label');
    if (kind === 'Button' && !('href' in base)) fields.append(make('small','This button keeps its built-in action.'));
    styleTools();
    field(fields,'Hide on this page','hidden','checkbox');
  }

  async function checkPhotos() {
    for (const [key,values] of Object.entries(draft.changes)) {
      const {src} = values;
      if (!src || src.startsWith('data:') || src === draft.saved[key]?.src) continue;
      const img = new Image();
      const ok = await new Promise(resolve => {
        const timer = setTimeout(() => resolve(false),10000);
        img.onload = img.onerror = () => { clearTimeout(timer); resolve(img.naturalWidth > 0); };
        img.src = src;
      });
      if (!ok) {
        selectItem(key);
        throw new Error('This image could not be loaded. Check the URL or upload a photo.');
      }
    }
  }
  save.onclick = async () => {
    if (busy || !editable) return;
    const issue = invalid();
    if (issue) {
      selectItem(issue.key);
      document.getElementById('pe-field-' + issue.field)?.focus();
      return;
    }
    busy = true;
    controls();
    tell('Saving changes…');
    try {
      await checkPhotos();
      const response = await fetch('_kaya/pages',{
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({page,changes:draft.changes,revision:draft.revision})
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Start the local server with Start Kaya.cmd to save pages.');
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save this page.');
      draft.saved = draft.changes = data.changes;
      draft.revision = data.revision;
      for (const [key,values] of Object.entries(data.changes)) {
        if (values.src && entries.has(key)) api.apply(entries.get(key),values,true);
      }
      busy = false;
      batch = null;
      inspector();
      controls();
      tell(api.pages[page] + ' saved. Refresh any open store tabs to see the changes.','saved');
    } catch (error) {
      busy = false;
      controls();
      tell(error.message,'error');
    }
  };
  options(pageSelect,Object.entries(api.pages));
  pageSelect.onchange = () => load(pageSelect.value);
  window.addEventListener('beforeunload',e => {
    if (!Array.from(drafts.values()).some(dirty)) return;
    e.preventDefault();
    e.returnValue = '';
  });
  window.KayaEditor = {open() {
    if (!current) load(pageSelect.value || 'index');
    else resize();
  }};
  if (!document.getElementById('pagesPage').classList.contains('hidden')) window.KayaEditor.open();
})();

