// Shared storefront account, search and active catalog data.
const SUPABASE_URL = "https://bysyazxksjftzolldrnr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_iLSc1qN-ANRT1KtAKw8Lvg_rgQyd7e_";
const db = window.kayaPreview || window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const cartKey = window.kayaPreview ? "kaya-local-cart" : "kaya-cart";
const wishlistKey = window.kayaPreview ? "kaya-local-wishlist" : "kaya-wishlist";

const safeImageUrl = value => {
  if (window.kayaPreview && !value) return "kaya-logo-preview.png";
  if (window.kayaPreview?.ownsImage(value)) return value;
  try { const url = new URL(String(value || ""), window.location.href); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; }
  catch { return ""; }
};
function readStore(key, fallback) {
  try { const value = JSON.parse(localStorage.getItem(key) || "null"); return value ?? fallback; }
  catch (error) { console.warn(`Could not read ${key} from local storage:`, error); return fallback; }
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2200);
}

let currentCustomer = null;
let currentCustomerRole = null;

async function refreshAccountNavigation() {
  const { data: { user }, error } = await db.auth.getUser();
  currentCustomer = (!error && user) ? user : null;
  currentCustomerRole = null;

  if (currentCustomer) {
    const { data: profile } = await db
      .from("profiles")
      .select("role")
      .eq("id", currentCustomer.id)
      .maybeSingle();
    currentCustomerRole = profile?.role || "customer";
  }
  document.getElementById("adminLink").hidden = Boolean(window.kayaPreview) || currentCustomerRole !== "admin";
  const accountLink = document.getElementById("signInLink");
  accountLink.href = currentCustomer ? "account.html" : "login.html";
  accountLink.querySelector("span").textContent = currentCustomer && !window.kayaPreview ? "My account" : "Sign in";
}

document.addEventListener("click", async event => {
  const signOutControl = event.target.closest("[data-store-signout]");
  if (!signOutControl) return;
  event.preventDefault();
  signOutControl.setAttribute("aria-disabled", "true");
  const { error } = await db.auth.signOut();
  if (error) {
    toast("Could not sign out: " + error.message);
    signOutControl.removeAttribute("aria-disabled");
    return;
  }
  currentCustomer = null;
  currentCustomerRole = null;
  await refreshAccountNavigation();
  toast("You have been signed out.");
});

// Refresh navigation after login, logout, or token refresh.
db.auth.onAuthStateChange((event) => {
  if (["SIGNED_IN", "SIGNED_OUT", "TOKEN_REFRESHED", "USER_UPDATED"].includes(event)) {
    setTimeout(() => refreshAccountNavigation(), 0);
  }
});
refreshAccountNavigation();

const searchDialog=document.getElementById("searchDrawer");
const searchInput=document.getElementById("searchInput");
function openSearch(){
 searchDialog.showModal();
 searchInput.focus({preventScroll:true});
 searchInput.select();
}
document.getElementById("searchOpen").onclick=openSearch;
document.getElementById("searchClose").onclick=()=>searchDialog.close();
searchDialog.onclick=event=>{
 if(event.target===searchDialog) searchDialog.close();
};

async function fetchActiveProducts() {
  const { data, error } = await db
    .from("products")
    .select(`
      id,
      name,
      description,
      price,
      compare_at_price,
      status,
      categories(name),
      product_images(image_url, display_order, is_primary),
      product_variants(id, size, colour, stock)
    `)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []).map(p => ({
    id: p.id,
    name: p.name,
    category: p.categories?.name?.trim() || "Other",
    unitsSold: Number(p.unitsSold || 0),
    price: Number(p.price || 0),
    old: p.compare_at_price ? Number(p.compare_at_price) : null,
    description: p.description || "",
    ...KayaPhotos.catalog(p, safeImageUrl)
  }));
}
