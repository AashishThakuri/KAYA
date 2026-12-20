// Shared rules for the product editor, catalogue, product details and bag.
window.KayaPhotos = (() => {
  'use strict';
  const sizes = ['XS','S','M','L','XL','XXL','3XL','Free size'];
  const sizeOrder = ['XXS', ...sizes.slice(0,-1), '4XL','5XL','6XL','Free size','Custom size'];
  const colours = ['navy blue','sky blue','royal blue','off white','rose gold','bottle green','dusty rose',
    ...('black white cream ivory beige champagne grey silver gold yellow mustard orange peach rust ' +
    'red coral crimson ruby maroon wine burgundy brown chocolate pink blush rose mauve magenta purple ' +
    'lavender lilac violet blue navy indigo teal turquoise green mint emerald olive sage').split(' ')];
  const words = value => String(value || '').normalize('NFKC')
    .replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    .replace(/\bgray\b/g,'grey').replace(/\b2xl\b/g,'xxl').replace(/\bxxxl\b/g,'3xl')
    .replace(/\b(one size|freesize)\b/g,'free size');
  const has = (name, token) => Boolean(token) && (' ' + name + ' ').includes(' ' + token + ' ');
  const title = s => s.replace(/\b[a-z]/g, c => c.toUpperCase());
  const views = [
    ['Main', /\b(main|cover|hero|primary)\b/],
    ['Front', /\bfront\b/],
    ['Side', /\b(side|profile)\b/],
    ['Back', /\b(back|rear)\b/],
    ['Detail', /\b(close ?up|macro|zoom|fabric|detail[s]?|embroidery|swatch)\b/],
    ['Front', /\b(full|model)\b/]
  ];
  function describe(image) {
    let name = image.file?.name;
    if (!name && image.image_url) {
      try {
        name = decodeURIComponent(new URL(image.image_url).pathname.split('/').pop())
          .replace(/^[\da-f-]{36}-/i,'');
      } catch {}
    }
    const tokens = words((name || '').replace(/\.[^.]+$/, ''));
    const view = views.find(([,pattern]) => pattern.test(tokens))?.[0] || 'Gallery';
    const size = sizeOrder.find(s => has(tokens,words(s))) || tokens.match(/\bsize (\d{1,3})\b/)?.[1] || '';
    const colour = colours.find(c => has(tokens,c));
    return {...image, name, tokens, view, sizeTag:size, colourTag:colour ? title(colour) : ''};
  }
  function rank(image) {
    // Prefer a labelled cover, then a full outfit. Use framing for unlabelled shots.
    if (image.view === 'Gallery') {
      const ratio = (image.width || 2) / (image.height || 3);
      return 2 + Math.min(Math.abs(ratio - 2/3), 0.99);
    }
    return {Main:0, Front:1, Side:3, Back:4, Detail:5}[image.view];
  }
  function autoOrder(a,b) {
    return rank(a)-rank(b) || (a.name || '').localeCompare(b.name || '', 'en', {numeric:true});
  }
  const primary = images => Math.max(0,images.findIndex(image => image.is_primary));
  function match(images, variant, all) {
    if (variant.image_id) {
      const manual = images.findIndex(image => image.id === variant.image_id);
      if (manual >= 0) return manual;
    }
    const size = words(variant.size);
    const colour = words(variant.colour);
    const knownColours = [...new Set(all.map(v => words(v.colour)).filter(Boolean))].sort((a,b) => b.length-a.length);
    let best = primary(images), score = 0;
    images.forEach((image,index) => {
      const named = knownColours.find(c => has(image.tokens,c)) || words(image.colourTag);
      const exact = colour && named === colour;
      if (named && colour && !exact) return;
      const byColour = exact || (!named && colour && colour === words(image.colour_hint));
      const bySize = size && has(image.tokens,size);
      if (!byColour && !bySize) return;
      // Keep the correct colour across a size run, preferring an exact size, then an untagged view.
      const otherSize = size && image.sizeTag && !bySize;
      const points = (exact ? 80 : byColour ? 55 : 0) + (bySize ? 25 : otherSize ? -18 : 0)
        + (image.is_primary ? 10 : 0) + 6 - rank(image);
      if (points > score) { score = points; best = index; }
    });
    return best;
  }
  function catalog(row, safe) {
    const photos = (row.product_images || []).map(describe).filter(p => p.image_url && safe(p.image_url))
      .sort((a,b) => Number(!!b.is_primary)-Number(!!a.is_primary) || a.display_order-b.display_order);
    const images = photos.map(p => safe(p.image_url));
    const thumbs = photos.map((p,i) => p.thumb_url && safe(p.thumb_url) || images[i]);
    const cards = photos.map((p,i) => p.card_url && safe(p.card_url) || images[i]);
    const rows = row.product_variants || [];
    const order = v => {
      const i = sizeOrder.findIndex(s => words(s) === words(v.size));
      return i < 0 ? sizeOrder.length : i;
    };
    const variants = rows.map(v => ({
      ...v, size:v.size || '', colour:v.colour || '', photoIndex:match(photos,v,rows)
    })).sort((a,b) => order(a)-order(b));
    return {images, thumbs, cards, variants, image:images[0] || '', primaryImageIndex:0};
  }
  return {sizes, words, describe, autoOrder, match, catalog};
})();

