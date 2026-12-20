(() => {
  'use strict';
  const ui = window.KayaCollection;
  const byId = id => document.getElementById(id);
  const grid = byId('allProductsGrid');
  const group = byId('ourProductCategories');
  const sort = byId('sortProducts');
  const clear = byId('clearFilters');
  const favorites = byId('savedOnly');
  const count = byId('productCount');
  const params = new URLSearchParams(location.search);
  let category = params.get('category') || '';
  let savedOnly = params.get('saved') === '1';
  let items = [];
  let wishlist = [];
  let loaded = false;
  let sampleMode = false;

  function refreshStorage() {
    const saved = readStore(wishlistKey, []);
    wishlist = Array.isArray(saved) ? saved : [];
    const cart = sampleMode ? window.kayaPreview.lookbook.readBag() : readStore(cartKey, []);
    byId('cartCount').textContent = Array.isArray(cart)
      ? cart.reduce((n,row) => n + (Number(row?.qty) || 0), 0) : 0;
  }

  function render() {
    ui.selectCategory(group,category);
    favorites.setAttribute('aria-pressed',String(savedOnly));
    clear.hidden = !(savedOnly || category);
    const shown = items.filter(item =>
      (!category || item.category === category) && (!savedOnly || wishlist.includes(item.id)));
    if (sort.value === 'name') shown.sort((a,b) => a.name.localeCompare(b.name));
    if (sort.value === 'asc' || sort.value === 'desc') {
      const direction = sort.value === 'asc' ? 1 : -1;
      shown.sort((a,b) => {
        if (a.price == null || b.price == null) return Number(a.price == null) - Number(b.price == null);
        return direction * (a.price - b.price);
      });
    }
    count.textContent = shown.length + (savedOnly ? ' saved' : '') + (shown.length === 1 ? ' product' : ' products');
    ui.renderCards(grid,shown,wishlist);
    if (!shown.length) {
      const empty = document.createElement('p');
      empty.className = 'grid-state';
      empty.textContent = savedOnly ? 'No saved pieces here yet.' : 'New styles are coming soon.';
      grid.append(empty);
    }
  }

  function updateFilters() {
    const url = new URL(location.href);
    for (const [key,value] of Object.entries({category, saved:savedOnly ? '1' : '', sort:sort.value === 'default' ? '' : sort.value})) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null,'',url);
    render();
  }

  group.addEventListener('click',event => {
    const button = event.target.closest('[data-our-filter]');
    if (!button) return;
    category = category === button.dataset.ourFilter ? '' : button.dataset.ourFilter;
    updateFilters();
  });
  sort.addEventListener('change',updateFilters);
  clear.addEventListener('click',() => {
    category = '';
    savedOnly = false;
    updateFilters();
    group.querySelector('button')?.focus({preventScroll:true});
  });
  favorites.addEventListener('click',() => {
    savedOnly = !savedOnly;
    category = '';
    updateFilters();
    byId('ourProducts').scrollIntoView({block:'start'});
  });
  grid.addEventListener('click',event => {
    const button = event.target.closest('[data-wish]');
    if (!button) return;
    const id = button.dataset.wish;
    const saved = wishlist.includes(id);
    const next = saved ? wishlist.filter(value => value !== id) : [...wishlist,id];
    try {
      localStorage.setItem(wishlistKey,JSON.stringify(next));
    } catch {
      toast('Unable to save in this browser.');
      return;
    }
    wishlist = next;
    if (savedOnly && saved) render();
    else {
      button.setAttribute('aria-pressed',String(!saved));
      const name = button.closest('article').querySelector('.product-name').textContent;
      button.setAttribute('aria-label',(saved ? 'Save for later · ' : 'Remove from saved pieces · ') + name);
    }
    toast(saved ? 'Removed from saved pieces' : 'Saved for later');
  });
  byId('cartOpen').addEventListener('click',() => location.assign('index.html?openBag=1#new'));
  function search() {
    const q = searchInput.value.toLowerCase().trim();
    const results = byId('searchResults');
    if (q) ui.renderSearch(results,q,items);
    else results.replaceChildren();
  }
  searchInput.addEventListener('input',search);
  window.addEventListener('pageshow',event => {
    if (event.persisted && loaded) {
      refreshStorage();
      render();
    }
  });

  async function load() {
    try {
      const active = await fetchActiveProducts();
      sampleMode = Boolean(!active.length && window.kayaPreview?.lookbook);
      if (sampleMode) {
        await window.kayaPreview.lookbook.ready;
        items = window.kayaPreview.lookbook.collection;
      } else {
        items = active.map(p => ({...p, image:p.image && safeImageUrl(p.image)}));
      }
      if (!items.some(item => item.category === category)) category = '';
      if (['name','asc','desc'].includes(params.get('sort'))) sort.value = params.get('sort');
      refreshStorage();
      ui.renderCategories(group,items,category);
      render();
      search();
      loaded = true;
    } catch (error) {
      console.error('Product loading failed',error);
      count.textContent = 'Unable to load products. Please refresh the page.';
      sort.disabled = true;
      favorites.disabled = true;
    } finally {
      grid.setAttribute('aria-busy','false');
    }
  }
  load();
})();

