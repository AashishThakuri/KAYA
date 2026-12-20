// Stages uploads in the browser until the product is saved.
window.KayaProductEditor = (() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const photos = window.KayaPhotos;
  const local = Boolean(window.kayaPreview);
  const rows = () => [...$('variantRows').children];
  const field = (row, key) => row.querySelector('.variant-' + key);
  const value = (row, key) => field(row,key).value.trim();
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  function button(label, cls, action) {
    const el = node('button',cls,label);
    el.type = 'button';
    el.onclick = action;
    return el;
  }
  let saved = [], pending = [], activeRow, generation = 0, busy = false, customOrder = false;
  const allPhotos = () => saved.concat(pending);
  const colourName = p => p.colourTag || p.colour_hint || '';
  const rowData = row => ({size:value(row,'size'),colour:value(row,'colour'),image_id:value(row,'photo')});
  const variantKey = v => JSON.stringify([v.size.toLowerCase(),v.colour.toLowerCase()]);

  // Use only a clear dominant colour in the centre of an unlabelled photo.
  // Avoid borders, transparent backgrounds and low-saturation highlights.
  function colourHint(image) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 36;
    const ctx = canvas.getContext('2d');
    // Sample the torso and skirt, away from the face, floor and side scenery.
    const w=image.naturalWidth, h=image.naturalHeight;
    ctx.drawImage(image, w*0.33, h*0.35, w*0.34, h*0.44, 0,0,36,36);
    const data = ctx.getImageData(0,0,36,36).data;
    const counts = new Map();
    let total = 0;
    for (let i=0; i<data.length; i+=4) {
      if (data[i+3]<180) continue;
      total++;
      const r=data[i], g=data[i+1], b=data[i+2], hi=Math.max(r,g,b), d=hi-Math.min(r,g,b);
      let tone;
      if (hi<14 || (hi<66 && d/hi<0.3)) tone='Black';
      else if (hi>176 && d/hi<0.14) tone='White';
      else if (d/hi<0.17) continue;
      else {
        const h = ((hi===r ? (g-b)/d : hi===g ? 2+(b-r)/d : 4+(r-g)/d)*60 + 360) % 360;
        if (h>=340 || h<12) tone=hi<145 ? 'Maroon' : g>100 ? 'Pink' : 'Red';
        else if (h<43) { if (d/hi<0.56 && hi>135) continue; tone=hi<150 ? 'Brown' : 'Orange'; }
        else if (h<70) tone='Yellow';
        else if (h<166) tone='Green';
        else if (h<191) tone='Teal';
        else if (h<254) tone=hi<135 ? 'Navy' : 'Blue';
        else if (h<293) tone='Purple';
        else tone='Pink';
      }
      counts.set(tone,(counts.get(tone)||0)+1);
    }
    const [first,second] = [...counts].sort((a,b)=>b[1]-a[1]);
    if (first?.[0]==='White' && first[1]<total*0.5) return '';
    return first && first[1]>total*0.25 && first[1]>1.4*(second?.[1]||0) ? first[0] : '';
  }
  function scaled(image, edge) {
    const ratio=edge/Math.max(image.naturalWidth,image.naturalHeight);
    if (ratio>=1) return null;
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.9));
  }
  async function prepare(file) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error('Use a JPG, PNG or WebP file.');
    if (file.size>10*1024*1024) throw Error('Larger than 10 MB.');
    const url=URL.createObjectURL(file);
    try {
      const img=new Image();
      img.src=url;
      await img.decode();
      const photo=photos.describe({id:crypto.randomUUID(), file, image_url:url,
        width:img.naturalWidth,height:img.naturalHeight});
      if (local) {
        photo.colour_hint=photo.colourTag ? '' : colourHint(img);
        photo.thumbnail=await scaled(img,240);
        photo.card=await scaled(img,960);
      }
      return photo;
    } catch {
      URL.revokeObjectURL(url);
      throw Error('Could not read this photo. Try a different file.');
    }
  }
  function setBusy(state) {
    busy=state;
    $('productImage').disabled=state;
    $('saveProduct').disabled=state;
    $('photoDrop').setAttribute('aria-busy',String(state));
  }
  async function alreadySelected(file) {
    // Different sizes/colours can intentionally use the same photo under different names.
    for (const p of allPhotos()) {
      if (p.name!==file.name || p.file?.size!==file.size) continue;
      const a=new Uint8Array(await file.arrayBuffer());
      const b=new Uint8Array(await p.file.arrayBuffer());
      if (a.every((byte,i)=>byte===b[i])) return true;
    }
    return false;
  }
  async function addFiles(files) {
    if (busy || !files.length) return;
    const current=generation;
    const errors=[];
    setBusy(true);
    $('photoError').textContent='';
    try {
      for (const [i,file] of files.entries()) {
        $('photoStatus').textContent='Preparing photo ' + (i+1) + ' of ' + files.length + '…';
        try {
          const duplicate=await alreadySelected(file);
          if (current!==generation) return;
          if (duplicate) {
            errors.push(file.name+' is already selected.');
            continue;
          }
          const photo=await prepare(file);
          if (current!==generation) { URL.revokeObjectURL(photo.image_url); return; }
          pending.push(photo);
        } catch (error) {
          if (current!==generation) return;
          errors.push(file.name+' — '+error.message);
        }
      }
      if (!customOrder) pending.sort(photos.autoOrder);
      $('photoError').textContent=errors.join(' ');
      drawPhotos();
    } finally {
      if (current===generation) setBusy(false);
    }
  }
  $('productImage').onchange=event=>{
    const files=Array.from(event.target.files);
    event.target.value='';
    addFiles(files);
  };
  const drop=$('photoDrop');
  drop.ondragover=event=>{ event.preventDefault(); drop.classList.add('dragging'); };
  drop.ondragleave=()=>drop.classList.remove('dragging');
  drop.ondrop=event=>{
    event.preventDefault();
    drop.classList.remove('dragging');
    addFiles(Array.from(event.dataTransfer.files));
  };
  $('sortPhotos').onclick=()=>{
    pending.sort(photos.autoOrder);
    customOrder=false;
    drawPhotos();
  };
  function move(from,to) {
    pending.splice(to,0,pending.splice(from,1)[0]);
    customOrder=true;
    drawPhotos();
  }
  function updateOptions(row,list) {
    const select=field(row,'photo');
    const chosen=select.value;
    select.replaceChildren(new Option('Auto',''));
    if (local) list.forEach((p,i)=>select.add(new Option((i+1)+' · '+(p.name || 'Photo'),p.id)));
    if (chosen && list.some(p=>p.id===chosen)) select.value=chosen;
    select.disabled=!local || !list.length;
  }
  function drawPhotos() {
    const container=$('pendingPhotos');
    container.replaceChildren();
    const hasMain=saved.some(p=>p.is_primary);
    $('sortPhotos').hidden=pending.length<2;
    pending.forEach((p,i)=>{
      p.is_primary=!hasMain && i===0;
      const tile=node('div','photo-tile');
      const photo=node('img');
      photo.src=p.image_url;
      photo.alt=p.name;
      const caption=node('div','photo-caption');
      const number=saved.length+i+1;
      const role=p.is_primary?'Main':p.view==='Main'?'Gallery':p.view;
      caption.append(node('strong','',number+' · '+role));
      if (p.colour_hint) {
        const guess=node('span','photo-hint',p.colour_hint+'?');
        guess.title='Suggested colour from the photo';
        caption.append(guess);
      }
      const name=node('span','photo-filename',p.name);
      name.title=p.name+' · '+p.width+' × '+p.height;
      const controls=node('div','photo-controls');
      if (pending.length>1) {
        const first=button(hasMain?'First':'Set main','',()=>move(i,0));
        first.disabled=i===0;
        first.setAttribute('aria-label','Move '+p.name+' to first upload');
        const left=button('←','',()=>move(i,i-1));
        const right=button('→','',()=>move(i,i+1));
        left.disabled=i===0;
        right.disabled=i===pending.length-1;
        left.setAttribute('aria-label','Move '+p.name+' earlier');
        right.setAttribute('aria-label','Move '+p.name+' later');
        controls.append(first,left,right);
      }
      const remove=button('×','photo-remove',()=>{
        URL.revokeObjectURL(p.image_url);
        pending.splice(i,1);
        drawPhotos();
      });
      remove.setAttribute('aria-label','Remove '+p.name);
      if (p.is_primary) tile.classList.add('main-photo');
      tile.append(photo,remove,caption,name,controls);
      container.append(tile);
    });
    const count=pending.length;
    $('photoStatus').textContent=count ? count+(count===1?' new photo':' new photos')+
      (hasMain?' · Current main photo kept':' · First photo is the cover')+
      (local?' · Automatic thumbnail and card sizes':'') : '';
    const list=allPhotos();
    const colours=[...new Set(list.map(colourName).filter(Boolean))];
    $('colourPresets').replaceChildren(...colours.map(c=>new Option(c,c)));
    $('usePhotoSizes').hidden=!list.some(p=>p.sizeTag || p.colourTag);
    for (const row of rows()) updateOptions(row,list);
    refresh();
  }

  function refresh() {
    const list=allPhotos();
    const current=rows();
    const entries=current.map(rowData);
    let total=0;
    current.forEach((row,i)=>{
      const select=field(row,'photo');
      const data=entries[i];
      const index=photos.match(list,data,entries);
      const preview=field(row,'preview');
      const p=list[index];
      if (p) {
        const auto=data.image_id ? photos.match(list,{...data,image_id:''},entries) : index;
        select.options[0].text='Auto · '+(auto+1);
        const src=p.thumb_url || p.image_url;
        if (preview.src!==src) preview.src=src;
        preview.alt=p.name || ('Photo '+(index+1));
        select.title=preview.alt;
      } else {
        select.options[0].text='No photo';
        preview.removeAttribute('src');
        select.title='Upload product photos to match this variant';
      }
      preview.hidden=!p;
      total+=Math.max(0,Number(value(row,'stock'))||0);
    });
    const colour=activeRow ? value(activeRow,'colour') : '';
    $('sizeContext').textContent=colour?'Add sizes in '+colour:'Add sizes';
    for (const btn of $('quickSizes').children) {
      btn.disabled=entries.some(v=>photos.words(v.size)===photos.words(btn.textContent) &&
        photos.words(v.colour)===photos.words(colour));
    }
    $('variantSummary').textContent=total+(total===1?' unit':' units')+' in stock';
  }

  function addRow(v={}) {
    const row=node('div','variant-row');
    row.innerHTML=`
      <label><span>Size</span><input class="variant-size" aria-label="Size" list="sizePresets" placeholder="Size"></label>
      <label><span>Colour</span><input class="variant-colour" aria-label="Colour" list="colourPresets" placeholder="e.g. Maroon"></label>
      <label><span>Stock</span><input class="variant-stock" aria-label="Stock quantity" type="number" min="0" step="1" placeholder="0"></label>
      <label class="photo-picker"><span>Photo</span><span class="photo-select">
        <img class="variant-preview" alt="" hidden><select class="variant-photo" aria-label="Variant photo"><option value="">No photo</option></select>
      </span></label>
    `;
    for (const key of ['size','colour','stock']) field(row,key).value=v[key] ?? (key==='stock'?0:'');
    const remove=button('','remove-variant',()=>{
      row.remove();
      activeRow=rows().at(-1) || addRow();
      refresh();
    });
    remove.setAttribute('aria-label','Remove variant');
    remove.title='Remove variant';
    remove.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg>';
    row.append(remove);
    $('variantRows').append(row);
    const picker=field(row,'photo');
    updateOptions(row,allPhotos());
    if (v.image_id && allPhotos().some(p=>v.image_id===p.id)) picker.value=v.image_id;
    activeRow=row;
    return row;
  }
  function addSize(size,colour) {
    const current=rows();
    const target=current.find(r=>photos.words(value(r,'size'))===photos.words(size) &&
      photos.words(value(r,'colour'))===photos.words(colour));
    if (target) return;
    const empty=current.find(r=>!value(r,'size') && !value(r,'colour') && !Number(value(r,'stock')) && !value(r,'photo'));
    const row=activeRow && size && !value(activeRow,'size') &&
      photos.words(value(activeRow,'colour'))===photos.words(colour) ? activeRow : empty || addRow();
    field(row,'size').value=size;
    field(row,'colour').value=colour;
    activeRow=row;
  }
  for (const size of photos.sizes) {
    $('sizePresets').append(new Option(size,size));
    const control=button(size,'size-shortcut',()=>{
      addSize(size, activeRow ? value(activeRow,'colour') : '');
      refresh();
    });
    $('quickSizes').append(control);
  }
  $('usePhotoSizes').onclick=()=>{
    const named=allPhotos().filter(p=>p.sizeTag || p.colourTag);
    for (const p of named) {
      if (!p.sizeTag && (named.some(other=>other.sizeTag && other.colourTag===p.colourTag) ||
        rows().some(row=>photos.words(value(row,'colour'))===photos.words(p.colourTag)))) continue;
      addSize(p.sizeTag,p.colourTag);
    }
    refresh();
  };
  $('addVariantRow').onclick=()=>{
    const row=addRow();
    refresh();
    field(row,'size').focus();
  };
  $('variantRows').addEventListener('focusin',event=>{
    activeRow=event.target.closest('.variant-row');
    refresh();
  });
  $('variantRows').oninput=refresh;
  $('variantRows').onchange=refresh;

  function reset(list=[],existing=[]) {
    generation++;
    setBusy(false);
    pending.forEach(p=>URL.revokeObjectURL(p.image_url));
    pending=[];
    customOrder=false;
    saved=list.map(photos.describe);
    $('photoError').textContent='';
    $('variantRows').replaceChildren();
    (existing.length ? existing : [{}]).forEach(addRow);
    drawPhotos();
  }
  function read() {
    if (busy) throw Error('Wait for your photos to finish processing.');
    const seen=new Set();
    return rows().map((row,i)=>{
      const v=rowData(row);
      const stock=value(row,'stock');
      if (!v.size && !v.colour) throw Error('Variant '+(i+1)+' needs a size or colour.');
      if (!stock || !Number.isInteger(Number(stock)) || Number(stock)<0) throw Error('Enter a whole stock quantity of 0 or more for variant '+(i+1)+'.');
      const key=variantKey(v);
      if (seen.has(key)) throw Error('Variant '+(i+1)+' has a duplicate size and colour.');
      seen.add(key);
      const data={size:v.size || null, colour:v.colour || null, stock:Number(stock)};
      if (local) data.image_id=v.image_id || null;
      return data;
    });
  }
  function uploads() {
    // Never persist the temporary blob URLs.
    return pending.map(({id,file,thumbnail,card,colour_hint,width,height,is_primary})=>
      ({id,file,thumbnail,card,colour_hint,width,height,is_primary}));
  }
  function setSaved(list) {
    saved=list.map(photos.describe);
    drawPhotos();
  }
  return {reset, read, uploads, setSaved};
})();

