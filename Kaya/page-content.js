/* Shared by the storefront and the Pages inspector. Saved values are data, never HTML. */
(() => {
  'use strict';
  const pages = {
    index: 'Home', products: 'Products', product: 'Product details', help: 'Help & FAQ', policies: 'Policies',
    account: 'My account', login: 'Sign in', signup: 'Sign up', 'reset-password': 'Reset password'
  };
  const sections = {
    new: 'Hero', lookBuilder: 'Build your look', bestsellers: 'Featured products',
    ourProducts: 'All products', about: 'About us', testimonials: 'Testimonials',
    contact: 'Contact', feedbackForm: 'Feedback', cartDrawer: 'Shopping bag',
    searchDrawer: 'Search', productModal: 'Quick view', checkoutModal: 'Checkout',
    orderConfirmation: 'Order confirmation', productView: 'Product details',
    unavailable: 'Unavailable product', related: 'Related products',
    profile: 'Profile', orders: 'Orders', security: 'Account security'
  };
  const imageNames = {
    heroImage: 'Main hero image', heroLayerBack: 'Back image', heroLayerMid: 'Middle image',
    storyImage: 'About image'
  };
  // These nodes are populated by the catalog, order or sign-in code. Never save
  // customer data, quantities, prices or form values as part of a page template.
  const dynamic = [
    'script','style','svg','noscript','template','option','.kaya-local-links',
    '#productGrid','#allProductsGrid','#ourProductCategories','#heroProductRail',
    '#lookBuilderProducts','#lookBuilderBoard','#lookBuilderTotal','#lookBuilderCount',
    '#cartItems','#cartCount','#subtotal','#searchResults','#modalImage','#galleryThumbnails',
    '#sizeOptions','#colorOptions','#modalName','#modalPrice','#modalDescription',
    '#checkoutSubtotal','#checkoutShipping','#checkoutTotal','#confirmedOrderNumber','#confirmedOrderTotal',
    '#ordersList','#adminLink','#mainPhoto','#galleryThumbs','#productTitle','#currentName',
    '#price','#comparePrice','#productDescription','#options','#relatedGrid','#bagCount',
    '#collectionName','#loadingState','#panel','[role=status]','.message','[data-cookie-settings]',
    '.cookie-banner','.cookie-settings','.cookie-panel','[data-catalog]'
  ].join(',');
  const styles = {
    color: /^#[\da-f]{6}$/i, backgroundColor: /^#[\da-f]{6}$/i,
    fontSize: /^(?:[89]|[1-9]\d|1[0-5]\d|160)px$/, fontWeight: /^[1-9]00$/,
    textAlign: /^(?:left|center|right)$/, paddingBlock: /^\d{1,3}px$/,
    paddingInline: /^\d{1,3}px$/, borderRadius: /^\d{1,3}px$/,
    objectFit: /^(?:contain|cover|fill)$/, objectPosition: /^(?:left|center|right) (?:top|center|bottom)$/
  };
  const cssName = field => field.replace(/[A-Z]/g, match => '-' + match.toLowerCase());
  const compact = s => s.trim().replace(/\s+/g, ' ');
  function valid(field, value) {
    if (typeof value !== 'string') return false;
    if (Object.hasOwn(styles, field)) return styles[field].test(value);
    if (field === 'hidden') return value === 'yes';
    if (field === 'target') return value === '_blank' || value === '_self';
    if (field === 'email') return /^[^\s?&#@]+@[^\s?&#@]+\.[^\s?&#@]+$/.test(value);
    if (field === 'href' || field === 'src') {
      if (field === 'src' && /^data:image\/(png|jpeg|webp|gif);base64,[\w+/]+=*$/.test(value)) return true;
      if (!value.trim() || /[\u0000-\u001F]/.test(value)) return false;
      try {
        const url = new URL(value, location.href);
        return ['http:', 'https:'].includes(url.protocol) ||
          (field === 'href' && ['mailto:', 'tel:'].includes(url.protocol));
      } catch { return false; }
    }
    return ['text','alt','label','placeholder','title','description'].includes(field) && value.length <= 24000;
  }

  // Keys are relative to the nearest permanent ID. Changing wording or hiding
  // another block does not change an element's identity.
  function keyFor(node) {
    if (node.id) return '#' + node.id;
    if (node.localName === 'body') return 'body';
    let n = 1;
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
      if (s.localName === node.localName && !s.matches('.kaya-local-links')) n++;
    }
    return keyFor(node.parentElement) + '/' + node.localName + n;
  }
  function groupFor(el) {
    const block = el.closest('header,footer,section,dialog,.help-foot,.help-top,.help-nav,.social-links-widget,#feedbackForm,#cartDrawer,#productModal,#checkoutModal,#orderConfirmation,#productView,.disclosures');
    if (!block) return 'Page';
    if (block.matches('footer,.help-foot')) return 'Footer';
    if (block.matches('.help-top,.help-nav')) return 'Navigation';
    if (block.matches('.social-links-widget')) return 'Social links';
    if (block.matches('.disclosures')) return 'Product information';
    if (block.matches('header')) return block.classList.contains('help-intro') ? 'Introduction' : 'Header';
    if (block.matches('.policy-section,.help-section')) return block.querySelector('h2')?.textContent || 'Information';
    return sections[block.id] || block.querySelector('h2,h1')?.textContent || 'Page';
  }
  function contentParts(el) {
    // A button can contain an SVG icon, a counter or a text span. Edit only
    // the label so those children and the existing event handlers survive.
    const nodes = Array.from(el.childNodes);
    if (nodes.some(n => n.nodeName === 'BR') && nodes.every(n => n.nodeType === 3 || n.nodeName === 'BR')) {
      const read = () => Array.from(el.childNodes, n => n.nodeName === 'BR' ? '\n' : n.textContent).join('');
      return [{value:read().trim(), set(value) {
        if (read() === value) return;
        const lines = value.split('\n');
        el.replaceChildren(...lines.flatMap((line,i) => i ? [el.ownerDocument.createElement('br'),line] : [line]));
      }}];
    }
    if (!el.children.length && compact(el.textContent)) {
      return [{value:el.textContent.trim(), set(value) {
        if (el.textContent !== value) el.textContent = value;
      }}];
    }
    return nodes.filter(node => node.nodeType === 3 && /[\p{L}\p{N}×]/u.test(node.data)).map(node => {
      const start = node.data.match(/^\s*/)[0], end = node.data.match(/\s*$/)[0];
      return {value:node.data.trim(), set(value) {
        const next = start + value + end;
        if (node.data !== next) node.data = next;
      }};
    });
  }

  function scan(doc) {
    const entries = new Map();
    const description = doc.querySelector('meta[name="description"]');
    entries.set('page', {key:'page', kind:'Page', group:'Page', name:'Title and description',
      el:doc.documentElement, base:{title:doc.title,description:description?.content || ''}});
    const labels = new Set();
    for (const el of doc.body.querySelectorAll('*')) {
      if (labels.has(el) || el.closest(dynamic)) continue;
      const group = groupFor(el), key = keyFor(el);
      const img = el.matches('img'), button = el.matches('button,a.btn,a.sign-in,.purchase-button');
      const link = el.matches('a'), input = el.matches('input:not([type=hidden],[type=radio],[type=checkbox]),textarea');
      const region = el.matches('section,header,footer,.story,.story-copy,.contact-edit-copy,.testimonial-sample,.hero-content,.feedback-form,.help-wrap,.card,.panel,.help-foot');
      const heading = el.matches('h1,h2,h3,h4,h5,summary');
      const kind = img ? 'Image' : button ? 'Button' : link ? 'Link' : input ? 'Field'
        : heading ? 'Heading' : region ? 'Section' : 'Text';
      const props = {};
      if (img) {
        props.src = el.getAttribute('src') || '';
        props.alt = el.alt;
      }
      if (link) {
        props.href = el.getAttribute('href') || '';
        props.target = el.target === '_blank' ? '_blank' : '_self';
      }
      if (input) props.placeholder = el.placeholder;
      if (el.hasAttribute('aria-label') && (button || link || input)) props.label = el.getAttribute('aria-label');
      if (el.id === 'feedbackForm') props.email = el.dataset.recipient;
      let textEl = el;
      if (button || link) {
        const span = el.querySelector(':scope > span:not(.count,.social-toggle-mark,#bagCount)');
        if (span && !span.children.length && span.textContent.trim()) {
          textEl = span;
          labels.add(span);
        }
      }
      const parts = input || img ? [] : contentParts(textEl);
      if (!parts.length && !(img || button || link || input || region)) continue;
      if (!parts.length) parts.push(null);
      parts.forEach((part,i) => {
        const base = i ? {} : {...props};
        if (part) base.text = part.value;
        const id = key + (i ? ':' + i : '');
        const area = region && (el.id === 'feedbackForm' ? 'Feedback form' :
          el.matches('.hero-content') ? 'Hero text area' : el.matches('.story-copy') ? 'About text area' :
          el.matches('.story') ? 'Photo and text' : group);
        const name = imageNames[el.id] || (img && el.closest('.kaya-wordmark,.wordmark') ? 'Logo' : '') ||
          base.text || base.label || base.alt || base.placeholder || el.labels?.[0]?.innerText ||
          area || el.id || kind;
        entries.set(id, {key:id, kind, group, el, base, part, name:compact(name).slice(0,78),
          initialStyle:el.getAttribute('style')});
      });
    }
    return entries;
  }

  function apply(item, values, preview = false) {
    if (item.paint) return item.paint(values);
    const {el, base, part} = item;
    const doc = el.ownerDocument;
    const get = field => Object.hasOwn(values,field) && valid(field,values[field]) ? values[field] : base[field];
    const changed = field => preview || Object.hasOwn(values,field);
    if (item.key === 'page') {
      if (changed('title') && doc.querySelector('title')?.textContent !== get('title')) doc.title = get('title');
      if (changed('description')) {
        let meta = doc.querySelector('meta[name="description"]');
        if (!meta) {
          meta = doc.createElement('meta');
          meta.name = 'description';
          doc.head.append(meta);
        }
        meta.content = get('description');
      }
      return;
    }
    if (preview) {
      if (item.initialStyle == null) el.removeAttribute('style');
      else el.setAttribute('style',item.initialStyle);
    }
    if (part && changed('text')) {
      part.set(get('text'));
      if (get('text').includes('\n') && !el.querySelector('br')) el.style.whiteSpace = 'pre-line';
    }
    for (const [key,attr] of Object.entries({href:'href',src:'src',alt:'alt',placeholder:'placeholder',label:'aria-label',email:'data-recipient',target:'target'})) {
      if (!Object.hasOwn(base,key) || !changed(key)) continue;
      const value = get(key);
      if (el.getAttribute(attr) !== value) el.setAttribute(attr,value);
      if (key === 'target' && value === '_blank') el.rel = 'noopener noreferrer';
    }
    if (item.kind === 'Image' && get('src') !== base.src && el.closest('.kaya-wordmark,.wordmark')) {
      el.style.cssText += ';position:static;max-width:100%;width:100%;height:100%;object-fit:contain;transform:none;filter:none';
    }
    for (const field of Object.keys(styles)) {
      if (Object.hasOwn(values,field) && valid(field,values[field])) {
        el.style.setProperty(cssName(field),values[field],'important');
      }
    }
    if (values.hidden === 'yes') el.style.setProperty('display','none','important');
  }
  async function content() {
    const result = await fetch('page-content.json', {cache:'no-store'});
    if (!result.ok) throw new Error('Could not load saved page content.');
    return result.json();
  }
  async function read(page) {
    const data = await content();
    return data[page] || {revision:0,changes:{}};
  }
  window.KayaPages = {pages,scan,apply,read,valid};
  const page = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/,'');
  if (!Object.hasOwn(pages,page) || window.kayaPreview?.redirecting) return;

  // Keep only edited template values in sync when the shop refreshes a label
  // or illustration asynchronously. Product data and checkout values stay live.
  const pending = content().catch(() => ({}));
  window.KayaPages.initial = pending;
  document.addEventListener('DOMContentLoaded',async () => {
    const saved = (await pending)[page];
    if (!saved || !Object.keys(saved.changes).length) return;
    const entries = scan(document);
    for (const [key,values] of Object.entries(saved.changes)) {
      const item = entries.get(key);
      if (!item) continue;
      const paint = () => apply(item,values);
      paint();
      const subject = key === 'page' ? document.querySelector('title') : item.el;
      if (subject && ['text','href','src','alt','title','placeholder','label'].some(k => k in values)) {
        new MutationObserver(paint).observe(subject,{subtree:true, childList:true, characterData:true,
          attributes:true, attributeFilter:['src','href','alt','placeholder','aria-label']});
      }
    }
  },{once:true});
})();

