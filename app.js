const cfg = window.SUPABASE_CONFIG || {};
if (!cfg.url || !cfg.anonKey) {
  console.error("Missing SUPABASE_CONFIG in config.js");
}
const sb = (cfg.url && cfg.anonKey)
  ? window.supabase.createClient(cfg.url, cfg.anonKey)
  : null;

const BUCKET = cfg.bucket || "product-media";
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const CART_KEY = "cloudstep_cart_v1";
const ADMIN_EMAIL = "waqarahme530@gmail.com";
const ADMIN_GATE = { username: "waqar", password: "Waq03158" };

const state = {
  user: null,
  isAdmin: false,
  adminUnlocked: false,
  authMode: "signin",
  categories: [],
  products: [],
  activeCategory: "all",
  search: "",
  sort: "featured",
  cart: loadCart(),
  activeProduct: null,
  selectedSize: "EU 42",
  adminOrders: [],
  mobileZoomed: false,
  emailNoticeDismissed: false,
};

const $ = (id) => document.getElementById(id);

function isAuthorizedAdminEmail(user) {
  return (user?.email || "").trim().toLowerCase() === ADMIN_EMAIL;
}

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
  renderCart();
}

function toast(msg, isError = false) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.className = `toast ${isError ? "toast-error" : ""}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add("hidden"), 3400);
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(val) {
  return `$${Number(val || 0).toFixed(2)}`;
}

// --- Auth, Side Email Confirmation & Session ---
function renderEmailSideNotice() {
  const box = $("email-confirm-side");
  const title = $("email-status-title");
  const text = $("email-status-text");
  const resendBtn = $("resend-confirm-btn");
  if (!box) return;

  if (!state.user || state.emailNoticeDismissed) {
    box.classList.add("hidden");
    return;
  }

  const verified = Boolean(state.user.email_confirmed_at);
  box.classList.remove("hidden");
  box.classList.toggle("is-verified", verified);
  box.classList.toggle("is-pending", !verified);

  if (verified) {
    title.textContent = "Email Confirmed";
    text.textContent = `${state.user.email} is verified.`;
    resendBtn.classList.add("hidden");
  } else {
    title.textContent = "Confirm Your Email";
    text.textContent = `Verification pending for ${state.user.email}.`;
    resendBtn.classList.remove("hidden");
  }
}

async function refreshSession() {
  const { data: { session } } = await sb.auth.getSession();
  state.user = session?.user ?? null;
  state.isAdmin = false;

  if (state.user && isAuthorizedAdminEmail(state.user)) {
    const { data: profile } = await sb
      .from("profiles")
      .select("role")
      .eq("id", state.user.id)
      .maybeSingle();
    state.isAdmin = profile?.role === "admin";
  } else {
    state.adminUnlocked = false;
  }

  renderAuthUI();
  renderEmailSideNotice();
}

function renderAuthUI() {
  const accBtn = $("account-open");
  const adminBtn = $("admin-open");

  if (state.user) {
    accBtn.textContent = "My orders";
    $("auth-panel").classList.add("hidden");
    $("orders-panel").classList.remove("hidden");
    $("account-email").textContent = state.user.email;
    loadMyOrders();
  } else {
    accBtn.textContent = "Sign in";
    $("auth-panel").classList.remove("hidden");
    $("orders-panel").classList.add("hidden");
    $("my-orders-list").innerHTML = "";
  }

  const showAdmin = Boolean(state.user && state.isAdmin && isAuthorizedAdminEmail(state.user));
  adminBtn.classList.toggle("hidden", !showAdmin);
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;

  const res = state.authMode === "signup"
    ? await sb.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin },
    })
    : await sb.auth.signInWithPassword({ email, password });

  if (res.error) {
    toast(res.error.message, true);
    return;
  }

  state.emailNoticeDismissed = false;
  toast(state.authMode === "signup" ? "Account created. Check your side notice for confirmation." : "Signed in.");
  $("auth-form").reset();
  await refreshSession();
  if (state.user) $("account-modal").close();
}

async function handleResendConfirmation() {
  if (!state.user?.email) return;
  const { error } = await sb.auth.resend({
    type: "signup",
    email: state.user.email,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) return toast(error.message, true);
  toast("Confirmation email resent.");
}

// --- Catalog ---
async function loadCategories() {
  const { data, error } = await sb
    .from("categories")
    .select("id, name, slug, sort_order")
    .order("sort_order", { ascending: true });

  if (error) {
    toast(error.message, true);
    return;
  }
  state.categories = data || [];
  renderCategoryPills();
  renderAdminCategoryOptions();
}

async function loadProducts() {
  const { data, error } = await sb
    .from("products")
    .select(`
      id, name, price, description, tag, avg_rating, review_count, category_id, created_at,
      categories(name, slug),
      product_images(id, image_url, sort_order)
    `)
    .order("created_at", { ascending: false });

  if (error) {
    toast(error.message, true);
    return;
  }

  state.products = (data || []).map((p) => ({
    ...p,
    images: (p.product_images || [])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((img) => img.image_url),
  }));

  renderProducts();
}

function renderCategoryPills() {
  const wrap = $("category-pills");
  const pills = [
    `<button class="pill ${state.activeCategory === "all" ? "active" : ""}" data-cat="all" type="button">All</button>`,
    ...state.categories.map(
      (c) => `<button class="pill ${state.activeCategory === c.id ? "active" : ""}" data-cat="${c.id}" type="button">${escapeHtml(c.name)}</button>`
    ),
  ];
  wrap.innerHTML = pills.join("");
  wrap.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeCategory = btn.dataset.cat;
      renderCategoryPills();
      renderProducts();
    });
  });
}

function getFilteredProducts() {
  let list = state.products.slice();
  if (state.activeCategory !== "all") {
    list = list.filter((p) => p.category_id === state.activeCategory);
  }
  if (state.search.trim()) {
    const q = state.search.toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.categories?.name || "").toLowerCase().includes(q)
    );
  }

  if (state.sort === "price-asc") list.sort((a, b) => a.price - b.price);
  else if (state.sort === "price-desc") list.sort((a, b) => b.price - a.price);
  else if (state.sort === "rating-desc") list.sort((a, b) => (b.avg_rating || 0) - (a.avg_rating || 0));

  return list;
}

function renderProducts() {
  const grid = $("product-grid");
  const items = getFilteredProducts();

  if (!items.length) {
    grid.innerHTML = `<p class="muted">No products match your filter.</p>`;
    return;
  }

  grid.innerHTML = items
    .map((p) => {
      const cover = p.images[0] || "";
      return `
        <article class="card" data-open-product="${p.id}">
          <div class="card-media">
            ${cover ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(p.name)}" loading="lazy" />` : `<div class="placeholder">No image</div>`}
            ${p.tag ? `<span class="tag">${escapeHtml(p.tag)}</span>` : ""}
          </div>
          <div class="card-body">
            <div class="row-between">
              <span class="muted small">${escapeHtml(p.categories?.name || "Footwear")}</span>
              <span class="small">★ ${Number(p.avg_rating || 0).toFixed(1)} (${p.review_count || 0})</span>
            </div>
            <h3>${escapeHtml(p.name)}</h3>
            <div class="row-between">
              <strong>${money(p.price)}</strong>
              <button class="btn btn-sm btn-primary" data-quick-add="${p.id}" type="button">Add</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  grid.querySelectorAll("[data-open-product]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("[data-quick-add]")) return;
      openProductDetail(card.dataset.openProduct);
    });
  });

  grid.querySelectorAll("[data-quick-add]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const prod = state.products.find((x) => x.id === btn.dataset.quickAdd);
      if (prod) addToCart(prod, state.selectedSize || "EU 42");
    });
  });
}

// --- Detail Modal, Cursor/Tap Zoom & Reviews ---
async function openProductDetail(productId) {
  const prod = state.products.find((x) => x.id === productId);
  if (!prod) return;
  state.activeProduct = prod;
  state.mobileZoomed = false;
  resetZoomStage();

  $("detail-title").textContent = prod.name;
  $("detail-price").textContent = money(prod.price);
  $("detail-desc").textContent = prod.description;
  $("detail-rating").textContent = `★ ${Number(prod.avg_rating || 0).toFixed(2)} (${prod.review_count || 0} reviews)`;

  const imgs = prod.images.length ? prod.images : [""];
  setDetailImage(imgs[0]);

  const thumbs = $("detail-thumbs");
  thumbs.innerHTML = imgs
    .map(
      (url, i) =>
        `<button type="button" class="thumb ${i === 0 ? "active" : ""}" data-src="${escapeHtml(url)}">
          ${url ? `<img src="${escapeHtml(url)}" alt="Thumbnail ${i + 1}" />` : ""}
        </button>`
    )
    .join("");

  thumbs.querySelectorAll(".thumb").forEach((t) => {
    t.addEventListener("click", () => {
      thumbs.querySelectorAll(".thumb").forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
      state.mobileZoomed = false;
      resetZoomStage();
      setDetailImage(t.dataset.src);
    });
  });

  await loadReviews(prod.id);
  $("product-modal").showModal();
}

function setDetailImage(url) {
  const img = $("detail-main-img");
  img.src = url || "";
  img.alt = state.activeProduct?.name || "Product";
}

function resetZoomStage() {
  const stage = $("zoom-stage");
  if (!stage) return;
  stage.style.setProperty("--zoom", "1");
  stage.style.setProperty("--zx", "50%");
  stage.style.setProperty("--zy", "50%");
}

function initZoomStage() {
  const stage = $("zoom-stage");
  if (!stage) return;

  stage.addEventListener("mousemove", (e) => {
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const rect = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    stage.style.setProperty("--zx", `${x}%`);
    stage.style.setProperty("--zy", `${y}%`);
    stage.style.setProperty("--zoom", "2.2");
  });

  stage.addEventListener("mouseleave", () => {
    if (!state.mobileZoomed) resetZoomStage();
  });

  stage.addEventListener("click", (e) => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    state.mobileZoomed = !state.mobileZoomed;
    if (!state.mobileZoomed) {
      resetZoomStage();
      return;
    }
    const rect = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    stage.style.setProperty("--zx", `${x}%`);
    stage.style.setProperty("--zy", `${y}%`);
    stage.style.setProperty("--zoom", "2.2");
  });
}

async function loadReviews(productId) {
  const { data, error } = await sb
    .from("reviews")
    .select("id, rating, comment, created_at, user_id")
    .eq("product_id", productId)
    .order("created_at", { ascending: false });

  if (error) {
    $("reviews-list").innerHTML = `<p class="muted small">${escapeHtml(error.message)}</p>`;
    return;
  }

  if (!data?.length) {
    $("reviews-list").innerHTML = `<p class="muted small">No reviews yet. Be the first to review.</p>`;
    return;
  }

  $("reviews-list").innerHTML = data
    .map(
      (r) => `
        <div class="review-item">
          <div class="row-between">
            <strong>${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</strong>
            <span class="muted small">${new Date(r.created_at).toLocaleDateString()}</span>
          </div>
          <p class="small">${escapeHtml(r.comment)}</p>
        </div>
      `
    )
    .join("");
}

async function handleReviewSubmit(e) {
  e.preventDefault();
  if (!state.user) {
    toast("Please sign in to submit a review.", true);
    $("account-modal").showModal();
    return;
  }
  if (!state.activeProduct) return;

  const rating = Number($("review-rating").value);
  const comment = $("review-comment").value.trim();

  const { error } = await sb.from("reviews").upsert(
    {
      product_id: state.activeProduct.id,
      user_id: state.user.id,
      rating,
      comment,
    },
    { onConflict: "product_id,user_id" }
  );

  if (error) {
    toast(error.message, true);
    return;
  }

  $("review-form").reset();
  toast("Review saved.");
  await loadProducts();
  const updated = state.products.find((p) => p.id === state.activeProduct.id);
  if (updated) {
    state.activeProduct = updated;
    $("detail-rating").textContent = `★ ${Number(updated.avg_rating || 0).toFixed(2)} (${updated.review_count || 0} reviews)`;
  }
  await loadReviews(state.activeProduct.id);
}

// --- Cart & Orders ---
function addToCart(product, size) {
  const existing = state.cart.find((i) => i.id === product.id && i.size === size);
  if (existing) existing.qty += 1;
  else {
    state.cart.push({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      image: product.images?.[0] || "",
      size,
      qty: 1,
    });
  }
  saveCart();
  toast(`Added ${product.name} (${size})`);
}

function renderCart() {
  const count = state.cart.reduce((s, i) => s + i.qty, 0);
  const subtotal = state.cart.reduce((s, i) => s + i.price * i.qty, 0);

  $("cart-count").textContent = String(count);
  $("cart-subtotal").textContent = money(subtotal);

  if (!state.cart.length) {
    $("cart-items").innerHTML = `<p class="muted">Your bag is empty.</p>`;
    return;
  }

  $("cart-items").innerHTML = state.cart
    .map(
      (item, idx) => `
        <div class="cart-row">
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <div class="muted small">${escapeHtml(item.size)} · ${money(item.price)}</div>
          </div>
          <div class="row-gap">
            <button class="icon-btn" data-qty="${idx}:-1" type="button">−</button>
            <span>${item.qty}</span>
            <button class="icon-btn" data-qty="${idx}:1" type="button">+</button>
          </div>
        </div>
      `
    )
    .join("");

  $("cart-items").querySelectorAll("[data-qty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [idxStr, deltaStr] = btn.dataset.qty.split(":");
      const idx = Number(idxStr);
      const nextQty = (state.cart[idx]?.qty || 0) + Number(deltaStr);
      if (nextQty <= 0) state.cart.splice(idx, 1);
      else state.cart[idx].qty = nextQty;
      saveCart();
    });
  });
}

async function handleCheckout(e) {
  e.preventDefault();
  if (!state.user) {
    toast("Sign in first so your order links to your account.", true);
    $("account-modal").showModal();
    return;
  }
  if (!state.cart.length) {
    toast("Your bag is empty.", true);
    return;
  }

  const total = state.cart.reduce((s, i) => s + i.price * i.qty, 0);
  const { error } = await sb.from("orders").insert({
    user_id: state.user.id,
    customer_name: $("checkout-name").value.trim(),
    phone: $("checkout-phone").value.trim(),
    address: $("checkout-address").value.trim(),
    note: $("checkout-note").value.trim(),
    status: "New",
    items: state.cart,
    total,
  });

  if (error) {
    toast(error.message, true);
    return;
  }

  state.cart = [];
  saveCart();
  $("checkout-form").reset();
  $("cart-drawer").classList.add("hidden");
  toast("Order placed!");
  await loadMyOrders();
}

async function loadMyOrders() {
  if (!state.user) return;
  const { data, error } = await sb
    .from("orders")
    .select("id, status, items, total, created_at")
    .eq("user_id", state.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    $("my-orders-list").innerHTML = `<p class="muted small">${escapeHtml(error.message)}</p>`;
    return;
  }

  if (!data?.length) {
    $("my-orders-list").innerHTML = `<p class="muted small">No orders yet.</p>`;
    return;
  }

  $("my-orders-list").innerHTML = data
    .map(
      (o) => `
        <div class="order-card">
          <div class="row-between">
            <strong>#${o.id.slice(0, 8)}</strong>
            <span class="badge">${escapeHtml(o.status)}</span>
          </div>
          <div class="muted small">${new Date(o.created_at).toLocaleString()} · ${money(o.total)}</div>
        </div>
      `
    )
    .join("");
}

// --- Admin ---
async function openAdminModal() {
  if (!state.user || !state.isAdmin || !isAuthorizedAdminEmail(state.user)) {
    toast("Admin access is restricted to waqarahme530@gmail.com.", true);
    return;
  }

  if (!state.adminUnlocked) {
    const username = (window.prompt("Admin username:") || "").trim();
    const password = window.prompt("Admin password:") || "";
    if (username !== ADMIN_GATE.username || password !== ADMIN_GATE.password) {
      toast("Invalid admin gate credentials.", true);
      return;
    }
    state.adminUnlocked = true;
  }

  $("admin-modal").showModal();
  await Promise.all([loadAdminKPIs(), renderAdminProducts(), renderAdminCategories(), loadAdminOrders()]);
}

async function loadAdminKPIs() {
  const { data, error } = await sb.rpc("get_admin_revenue_summary");
  if (error) {
    $("admin-kpis").innerHTML = `<p class="muted small">${escapeHtml(error.message)}</p>`;
    return;
  }
  const row = data?.[0] || { total_orders: 0, new_orders: 0, gross_revenue: 0 };
  $("admin-kpis").innerHTML = `
    <div class="kpi"><span>Total Orders</span><strong>${row.total_orders}</strong></div>
    <div class="kpi"><span>New Orders</span><strong>${row.new_orders}</strong></div>
    <div class="kpi"><span>Gross Revenue</span><strong>${money(row.gross_revenue)}</strong></div>
  `;
}

function renderAdminCategoryOptions() {
  const sel = $("prod-category");
  sel.innerHTML =
    `<option value="">Select category</option>` +
    state.categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
}

async function uploadProductImages(productId, fileList) {
  const files = Array.from(fileList || []);
  const uploadedUrls = [];

  for (const file of files) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error(`Unsupported file type: ${file.name}`);
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new Error(`File exceeds 5MB limit: ${file.name}`);
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${productId}/${crypto.randomUUID()}.${ext}`;

    const { error } = await sb.storage.from(BUCKET).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw error;

    const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
    uploadedUrls.push(data.publicUrl);
  }

  if (uploadedUrls.length) {
    const { data: existing } = await sb
      .from("product_images")
      .select("sort_order")
      .eq("product_id", productId);
    const startIdx = (existing || []).length;

    const rows = uploadedUrls.map((image_url, i) => ({
      product_id: productId,
      image_url,
      sort_order: startIdx + i,
    }));

    const { error } = await sb.from("product_images").insert(rows);
    if (error) throw error;
  }
}

async function handleProductSave(e) {
  e.preventDefault();
  if (!state.isAdmin || !state.adminUnlocked || !isAuthorizedAdminEmail(state.user)) return;

  const existingId = $("prod-id").value.trim();
  const payload = {
    name: $("prod-name").value.trim(),
    price: Number($("prod-price").value),
    category_id: $("prod-category").value || null,
    tag: $("prod-tag").value.trim() || null,
    description: $("prod-desc").value.trim(),
  };

  try {
    let productId = existingId;
    if (existingId) {
      const { error } = await sb.from("products").update(payload).eq("id", existingId);
      if (error) throw error;
    } else {
      const { data, error } = await sb.from("products").insert(payload).select("id").single();
      if (error) throw error;
      productId = data.id;
    }

    await uploadProductImages(productId, $("prod-files").files);
    toast(existingId ? "Product updated." : "Product created.");
    resetProductForm();
    await loadProducts();
    await renderAdminProducts();
  } catch (err) {
    toast(err.message || "Save failed.", true);
  }
}

function resetProductForm() {
  $("product-form").reset();
  $("prod-id").value = "";
  $("product-form-title").textContent = "Add New Product";
}

async function renderAdminProducts() {
  $("admin-products-list").innerHTML = state.products
    .map(
      (p) => `
        <div class="admin-row">
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <div class="muted small">${money(p.price)} · ${p.images.length} photo(s)</div>
          </div>
          <div class="row-gap">
            <button class="btn btn-sm btn-ghost" data-edit-prod="${p.id}" type="button">Edit</button>
            <button class="btn btn-sm btn-ghost" data-del-prod="${p.id}" type="button">Delete</button>
          </div>
        </div>
      `
    )
    .join("");

  $("admin-products-list").querySelectorAll("[data-edit-prod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = state.products.find((x) => x.id === btn.dataset.editProd);
      if (!p) return;
      $("prod-id").value = p.id;
      $("prod-name").value = p.name;
      $("prod-price").value = p.price;
      $("prod-category").value = p.category_id || "";
      $("prod-tag").value = p.tag || "";
      $("prod-desc").value = p.description || "";
      $("product-form-title").textContent = "Edit Product";
    });
  });

  $("admin-products-list").querySelectorAll("[data-del-prod]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const { error } = await sb.from("products").delete().eq("id", btn.dataset.delProd);
      if (error) return toast(error.message, true);
      toast("Product deleted.");
      await loadProducts();
      await renderAdminProducts();
    });
  });
}

async function handleCategorySave(e) {
  e.preventDefault();
  if (!state.isAdmin || !state.adminUnlocked || !isAuthorizedAdminEmail(state.user)) return;
  const name = $("cat-name").value.trim();
  const sort_order = Number($("cat-sort").value || 0);

  const { error } = await sb.from("categories").insert({ name, slug: slugify(name), sort_order });
  if (error) return toast(error.message, true);
  $("category-form").reset();
  toast("Category added.");
  await loadCategories();
  renderAdminCategories();
}

function renderAdminCategories() {
  $("admin-categories-list").innerHTML = state.categories
    .map(
      (c) => `
        <div class="admin-row">
          <span><strong>${escapeHtml(c.name)}</strong> <span class="muted small">(${escapeHtml(c.slug)})</span></span>
          <button class="btn btn-sm btn-ghost" data-del-cat="${c.id}" type="button">Delete</button>
        </div>
      `
    )
    .join("");

  $("admin-categories-list").querySelectorAll("[data-del-cat]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const { error } = await sb.from("categories").delete().eq("id", btn.dataset.delCat);
      if (error) return toast(error.message, true);
      toast("Category deleted.");
      await loadCategories();
      renderAdminCategories();
    });
  });
}

async function loadAdminOrders() {
  const { data, error } = await sb
    .from("orders")
    .select("id, customer_name, phone, status, total, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    $("admin-orders-list").innerHTML = `<p class="muted small">${escapeHtml(error.message)}</p>`;
    return;
  }

  state.adminOrders = data || [];
  const statuses = ["New", "Confirmed", "Shipped", "Delivered", "Cancelled"];

  $("admin-orders-list").innerHTML = state.adminOrders
    .map(
      (o) => `
        <div class="admin-row">
          <div>
            <strong>#${o.id.slice(0, 8)} — ${escapeHtml(o.customer_name)}</strong>
            <div class="muted small">${escapeHtml(o.phone)} · ${money(o.total)}</div>
          </div>
          <select data-order-status="${o.id}">
            ${statuses.map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
      `
    )
    .join("");

  $("admin-orders-list").querySelectorAll("[data-order-status]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const { error: upErr } = await sb
        .from("orders")
        .update({ status: sel.value })
        .eq("id", sel.dataset.orderStatus);
      if (upErr) return toast(upErr.message, true);
      toast("Order status updated.");
      await loadAdminKPIs();
    });
  });
}

// --- Wiring ---
function bindEvents() {
  $("search-input").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderProducts();
  });
  $("sort-select").addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderProducts();
  });

  $("email-side-close").addEventListener("click", () => {
    state.emailNoticeDismissed = true;
    renderEmailSideNotice();
  });
  $("resend-confirm-btn").addEventListener("click", handleResendConfirmation);

  $("cart-open").addEventListener("click", () => $("cart-drawer").classList.remove("hidden"));
  $("cart-close").addEventListener("click", () => $("cart-drawer").classList.add("hidden"));
  $("checkout-form").addEventListener("submit", handleCheckout);

  $("account-open").addEventListener("click", () => $("account-modal").showModal());
  $("account-close").addEventListener("click", () => $("account-modal").close());
  $("tab-signin").addEventListener("click", () => {
    state.authMode = "signin";
    $("tab-signin").classList.add("active");
    $("tab-signup").classList.remove("active");
    $("auth-submit").textContent = "Sign In";
  });
  $("tab-signup").addEventListener("click", () => {
    state.authMode = "signup";
    $("tab-signup").classList.add("active");
    $("tab-signin").classList.remove("active");
    $("auth-submit").textContent = "Create Account";
  });
  $("auth-form").addEventListener("submit", handleAuthSubmit);
  $("sign-out-btn").addEventListener("click", async () => {
    await sb.auth.signOut();
    state.adminUnlocked = false;
    state.emailNoticeDismissed = false;
    await refreshSession();
    toast("Signed out.");
  });

  $("detail-close").addEventListener("click", () => $("product-modal").close());
  $("size-options").querySelectorAll("[data-size]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("size-options").querySelectorAll("[data-size]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.selectedSize = btn.dataset.size;
    });
  });
  $("detail-add-cart").addEventListener("click", () => {
    if (state.activeProduct) addToCart(state.activeProduct, state.selectedSize);
  });
  $("review-form").addEventListener("submit", handleReviewSubmit);

  $("admin-open").addEventListener("click", openAdminModal);
  $("admin-close").addEventListener("click", () => $("admin-modal").close());
  $("product-form").addEventListener("submit", handleProductSave);
  $("prod-reset").addEventListener("click", resetProductForm);
  $("category-form").addEventListener("submit", handleCategorySave);

  document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-admin-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.adminTab;
      $("admin-tab-products").classList.toggle("hidden", tab !== "products");
      $("admin-tab-categories").classList.toggle("hidden", tab !== "categories");
      $("admin-tab-orders").classList.toggle("hidden", tab !== "orders");
    });
  });
  $("search-toggle").addEventListener("click", () => {
    const drawer = $("search-drawer");
    drawer.classList.toggle("hidden");
    if (!drawer.classList.contains("hidden")) $("search-input").focus();
  });

  $("menu-open").addEventListener("click", () => $("mobile-nav-drawer").classList.remove("hidden"));
  $("menu-close").addEventListener("click", () => $("mobile-nav-drawer").classList.add("hidden"));
  $("mobile-story-link").addEventListener("click", () => $("mobile-nav-drawer").classList.add("hidden"));

  document.querySelectorAll("[data-nav-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.dataset.navCat;
      if (slug === "all") {
        state.activeCategory = "all";
      } else {
        const matched = state.categories.find((c) => slugify(c.slug || c.name) === slug);
        state.activeCategory = matched ? matched.id : "all";
      }
      document.querySelectorAll(".nav-link[data-nav-cat]").forEach((el) => {
        el.classList.toggle("active", el.dataset.navCat === slug);
      });
      renderCategoryPills();
      renderProducts();
      $("mobile-nav-drawer").classList.add("hidden");
      $("catalog").scrollIntoView({ behavior: "smooth" });
    });
  });

  sb.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "USER_UPDATED") {
      state.emailNoticeDismissed = false;
    }
    refreshSession();
  });

  initZoomStage();
}

(async function init() {
  bindEvents();
  renderCart();
  if (!cfg.url || !cfg.anonKey) {
    toast("Missing SUPABASE_CONFIG in config.js", true);
    return;
  }
  await refreshSession();
  await Promise.all([loadCategories(), loadProducts()]);
})();
