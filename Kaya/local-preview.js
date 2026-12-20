// Set this to false to restore the sign-in pages and live client on localhost.
(() => {
  const enabled = true;
  if (!enabled || !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;

  // Local data has no credentials or access to Supabase. The existing site's
  // forms use this small browser-only store on the loopback hosts above.
  const user = { id: "local" };
  const page = location.pathname.split("/").pop() || "index.html";
  const authPage = ["login.html", "signup.html", "reset-password.html"].includes(page);
  const style = document.createElement("style");
  style.textContent = `
    #loginScreen, #logoutButton, [data-section="security"], .page-account #security,
    .page-account label[for="email"], .page-account #email { display: none !important }
    .kaya-local-links {
      display:flex; align-items:center; justify-content:center; gap:clamp(14px,3vw,32px);
      padding:7px 10px; font:500 12px/1.5 Manrope,Arial,sans-serif;
      color:#f8e2d0; background:#33262a;
    }
    .kaya-local-links a {color:white; font:inherit; text-decoration:underline; text-underline-offset:3px}
    .kaya-local-links a:hover {color:#f8e2d0}
  `;
  document.head.append(style);
  if (authPage) {
    document.documentElement.hidden = true;
    window.kayaPreview = {redirecting: true};
    location.replace(new URLSearchParams(location.search).get("next") === "checkout"
      ? "index.html?next=checkout" : "account.html");
    return;
  }

  const emptyStore = () => ({
    profiles: [{id: user.id, role: "admin", full_name: "", phone: ""}],
    categories: ["Kurtis", "Tops", "Sets", "Bottoms"].map(name => ({
      id: name.toLowerCase(), name, slug: name.toLowerCase(), is_active: true
    })),
    products: [], product_variants: [], product_images: [],
    delivery_zones: [], orders: [], order_items: []
  });
  const database = new Promise((resolve, reject) => {
    const request = indexedDB.open("kaya-local-preview", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("store");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  // Commit related changes together, including any stock changes for a local order.
  async function run(write, action) {
    try {
      const db = await database;
      const data = await new Promise((resolve, reject) => {
        const tx = db.transaction("store", write ? "readwrite" : "readonly");
        const store = tx.objectStore("store");
        const read = store.get("catalog");
        let result;
        read.onsuccess = () => {
          try {
            const tables = read.result || emptyStore();
            result = action(tables);
            if (write) store.put(tables, "catalog");
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error || new Error("Local changes could not be saved."));
      });
      return {data, error: null};
    } catch (error) {
      return {data: null, error};
    }
  }

  const record = fields => ({id: crypto.randomUUID(), created_at: new Date().toISOString(), ...fields});
  const urls = new Map();
  function imageUrl(key, file) {
    if (!urls.has(key)) urls.set(key, URL.createObjectURL(file));
    return urls.get(key);
  }
  function picture(row) {
    if (!row.file) return row;
    const full = imageUrl(row.id, row.file);
    return {...row, image_url: full,
      thumb_url: row.thumbnail ? imageUrl(row.id + '-thumb', row.thumbnail) : full,
      card_url: row.card ? imageUrl(row.id + '-card', row.card) : full};
  }

  // A cancelled or failed write must not leave a partial size run or orphan photos.
  function saveProduct(id, fields, variants, uploads) {
    return run(true, tables => {
      const product = id ? tables.products.find(p => p.id === id) : record({});
      if (!product) throw new Error('This product no longer exists. Refresh Products.');
      Object.assign(product, fields);
      if (!id) tables.products.push(product);
      const product_id = product.id;
      const existing = tables.product_images.filter(p => p.product_id === product_id);
      const offset = existing.reduce((next, p) => Math.max(next, Number(p.display_order) + 1), 0);
      if (uploads.some(p => p.is_primary)) existing.forEach(p => p.is_primary = false);
      uploads.forEach((photo, i) => tables.product_images.push(record({
        ...photo, product_id, display_order:offset + i
      })));
      const ids = new Set([...existing, ...uploads].map(p => p.id));
      const key = v => JSON.stringify([(v.size || '').toLowerCase(), (v.colour || '').toLowerCase()]);
      const current = new Map(tables.product_variants.filter(v => v.product_id === product_id).map(v => [key(v),v]));
      tables.product_variants = tables.product_variants.filter(v => v.product_id !== product_id);
      for (const v of variants) {
        const item = current.get(key(v)) || record({product_id});
        tables.product_variants.push({...item, ...v, image_id:ids.has(v.image_id) ? v.image_id : null});
      }
      return product_id;
    });
  }
  function from(table) {
    const filters = [], sorts = [];
    let write = null, fields = "", one = false;
    const matches = row => filters.every(filter => filter(row));
    return {
      select(value) { fields = value; return this; },
      eq(key, value) { filters.push(row => row[key] === value); return this; },
      in(key, values) { filters.push(row => values.includes(row[key])); return this; },
      order(key, options = {}) { sorts.push([key, options.ascending !== false]); return this; },
      insert(value) { write = {insert: [value].flat()}; return this; },
      update(value) { write = {update: value}; return this; },
      delete() { write = {remove: true}; return this; },
      single() { one = true; return this; },
      maybeSingle() { one = true; return this; },
      then(resolve, reject) {
        return run(Boolean(write), tables => {
          const rows = tables[table];
          let selected = rows.filter(matches);
          if (write?.insert) {
            selected = write.insert.map(record);
            rows.push(...selected);
          } else if (write?.update) {
            selected.forEach(row => Object.assign(row, write.update));
          } else if (write?.remove) {
            tables[table] = rows.filter(row => !matches(row));
            if (table === 'product_images') {
              const removed = new Set(selected.map(photo => photo.id));
              for (const v of tables.product_variants) if (removed.has(v.image_id)) v.image_id = null;
            }
          }
          if (table === "product_images") selected = selected.map(picture);
          if (table === "products" && fields.includes("product_images(")) {
            // Match the dashboard's sales measure, without exposing order details.
            const paid = new Set(tables.orders.filter(o => o.payment_status === "paid"
              && !["cancelled","rejected"].includes(o.order_status)).map(o => o.id));
            const sold = new Map();
            for (const line of tables.order_items) {
              if (paid.has(line.order_id)) sold.set(line.product_id,
                (sold.get(line.product_id) || 0) + Number(line.quantity || 0));
            }
            selected = selected.map(product => ({
              ...product,
              unitsSold:sold.get(product.id) || 0,
              categories: tables.categories.find(c => c.id === product.category_id),
              product_images: tables.product_images.filter(i => i.product_id === product.id).map(picture),
              product_variants: tables.product_variants.filter(v => v.product_id === product.id)
            }));
          }
          for (const [key, ascending] of sorts.slice().reverse()) {
            selected.sort((a, b) => String(a[key] ?? "").localeCompare(String(b[key] ?? ""), "en",
              {numeric: true}) * (ascending ? 1 : -1));
          }
          return one ? selected[0] || null : selected;
        }).then(resolve, reject);
      }
    };
  }

  function rpc(name, p) {
    return run(true, tables => {
      if (name !== "create_sayuri_order" || !p.p_items?.length) throw new Error("Missing order details.");
      const norm = value => (value || "").trim().toLowerCase();
      const zones = tables.delivery_zones.filter(z => z.is_active &&
        norm(z.province) === norm(p.p_province) && norm(z.district) === norm(p.p_district));
      const zone = zones.find(z => norm(z.municipality) === norm(p.p_municipality))
        || zones.find(z => !norm(z.municipality));
      if (!zone) throw new Error("Add a local delivery zone for this address in Admin.");
      const order = record({
        user_id: user.id, customer_name: p.p_customer_name, customer_phone: p.p_customer_phone,
        shipping_city: p.p_municipality,
        shipping_address: [p.p_street_address, p.p_ward_number, p.p_district, p.p_province].join(", "),
        customer_notes: [p.p_landmark, p.p_delivery_instructions].filter(Boolean).join(" · "),
        payment_status: "unpaid", order_status: "pending", payment_method: p.p_payment_method,
        delivery_fee: zone.delivery_fee, subtotal: 0
      });
      order.order_number = "LOCAL-" + order.id.slice(0, 8).toUpperCase();
      for (const {variant_id, quantity} of p.p_items) {
        const v = tables.product_variants.find(item => item.id === variant_id);
        const product = tables.products.find(item => item.id === v?.product_id && item.status === "active");
        if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > v.stock)
          throw new Error("This selection is no longer available. Refresh the store and check your bag.");
        v.stock -= quantity;
        const line_total = product.price * quantity;
        order.subtotal += line_total;
        tables.order_items.push(record({order_id: order.id, product_id: product.id, variant_id,
          product_name: product.name, size: v.size, colour: v.colour, quantity,
          unit_price: product.price, purchase_cost: product.purchase_cost, line_total}));
      }
      order.total_amount = order.subtotal + order.delivery_fee;
      tables.orders.push(order);
      return {success: true, ...order};
    });
  }

  window.kayaPreview = {
    from, rpc, saveProduct,
    ownsImage: value => typeof value === "string" && value.startsWith("blob:") && [...urls.values()].includes(value),
    auth: {
      getUser: async () => ({data: {user}}),
      getSession: async () => ({data: {session: {user}}}),
      onAuthStateChange() {}
    }
  };
  document.addEventListener("DOMContentLoaded", () => {
    if (page === "admin.html") {
      document.querySelector(".admin-chip").textContent = "Local preview";
      document.querySelector("#logout").textContent = "View store";
      document.getElementById("loginForm").remove();
      return;
    }
    const bar = document.createElement("div");
    bar.className = "kaya-local-links";
    bar.innerHTML = '<span>Local preview</span><a href="index.html">Store</a><a href="account.html">My account</a><a href="admin.html">Admin</a>';
    document.body.prepend(bar);
    if (page === "help.html") {
      document.getElementById("accountHelp").textContent = "No sign-in is needed for this local preview. Test orders stay in this browser.";
    }
    if (page === "account.html") {
      document.querySelectorAll('#security, [data-section="security"], #logoutButton').forEach(el => el.remove());
      document.querySelector(".heading p").textContent = "Profile and orders are saved only in this browser.";
    }
    if (page === "product.html") {
      const account = document.querySelector('a[href="login.html"]');
      account.href = "account.html";
      account.setAttribute("aria-label", "My account");
    }
    if (page === "index.html") {
      document.getElementById("placeOrder").textContent = "Save test order";
      document.querySelector("#checkoutForm .checkout-step-title").textContent = "Local test only · Use sample details";
      document.querySelector("#orderConfirmation h2").textContent = "Test order saved";
      document.querySelector("#orderConfirmation p").textContent = "Only this browser can see the order. No payment or delivery was requested.";
    }
  });
})();
