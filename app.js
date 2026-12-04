const STORAGE_KEYS = {
  products: "sole-studio-products",
  cart: "sole-studio-cart",
  orders: "sole-studio-orders",
  activity: "sole-studio-cart-activity",
};
const ADMIN_CREDENTIALS = { username: "Waqar", password: "Waq!@#$%^&*()" };
const ORDER_STATUSES = ["New", "Confirmed", "Shipped", "Delivered", "Cancelled"];

const initialProducts = [
  {
    id: "sunday-slide",
    name: "Sunday Slide",
    category: "Slippers",
    price: 42,
    description: "Soft steps, slow mornings.",
    image: "https://images.unsplash.com/photo-1603487742131-4160ec999306?auto=format&fit=crop&w=900&q=80",
    tag: "BESTSELLER",
  },
  {
    id: "everywhere-sandal",
    name: "Everywhere Sandal",
    category: "Shoes",
    price: 58,
    description: "A little walk, a long way.",
    image: "https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&w=900&q=80",
    tag: "EVERYDAY FAVOURITE",
  },
  {
    id: "cloud-nine",
    name: "Cloud Nine",
    category: "Slippers",
    price: 36,
    description: "The just-one-more-minute pair.",
    image: "https://images.unsplash.com/photo-1608256246200-53e635b5b65f?auto=format&fit=crop&w=900&q=80",
    tag: "SOFT & EASY",
  },
  {
    id: "weekend-walk",
    name: "Weekend Walk",
    category: "Shoes",
    price: 64,
    description: "Ready when you are.",
    image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80",
    tag: "NEW ARRIVAL",
  },
];

const readStored = (key, fallback) => {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch (error) {
    console.error(`Unable to read ${key} from local storage.`, error);
    return fallback;
  }
};

let products = readStored(STORAGE_KEYS.products, initialProducts);
let cart = readStored(STORAGE_KEYS.cart, []);
let orders = readStored(STORAGE_KEYS.orders, []);
let cartActivity = readStored(STORAGE_KEYS.activity, []);
let activeCategory = "All pairs";
let searchTerm = "";
let activeAdminTab = "overview";
let isAdminAuthenticated = sessionStorage.getItem("sole-studio-admin-auth") === "true";
let toastTimer;

const $ = (selector) => document.querySelector(selector);
const productGrid = $("#product-grid");
const cartDrawer = $("#cart-drawer");
const adminModal = $("#admin-modal");
const overlay = $("#overlay");
const money = (amount) => `$${Number(amount).toFixed(2)}`;
const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[character]));

function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Unable to save ${key} to local storage.`, error);
    showToast("Changes could not be saved in this browser.");
    return false;
  }
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function renderFilters() {
  const categories = ["All pairs", "Slippers", "Shoes"];
  $("#category-filters").innerHTML = categories.map((category) => `
    <button class="filter-button ${activeCategory === category ? "active" : ""}" data-category="${category}" type="button">${category}</button>
  `).join("");
}

function renderProducts() {
  const filtered = products.filter((product) => {
    const matchesCategory = activeCategory === "All pairs" || product.category === activeCategory;
    const matchesSearch = `${product.name} ${product.category} ${product.description || ""}`.toLowerCase().includes(searchTerm);
    return matchesCategory && matchesSearch;
  });
  if (!filtered.length) {
    productGrid.innerHTML = '<p class="empty-products">No pairs found. Try another search or add something from the back office.</p>';
    return;
  }
  productGrid.innerHTML = filtered.map((product) => `
    <article class="product-card">
      <div class="product-image-wrap">
        <img class="product-image" src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}" loading="lazy" />
        ${product.tag ? `<span class="product-tag">${escapeHTML(product.tag)}</span>` : ""}
        <button class="quick-add" data-add-to-cart="${escapeHTML(product.id)}" aria-label="Add ${escapeHTML(product.name)} to bag" type="button">+</button>
      </div>
      <div class="product-info">
        <div><h3>${escapeHTML(product.name)}</h3><p>${escapeHTML(product.description || product.category)}</p></div>
        <span class="product-price">${money(product.price)}</span>
      </div>
    </article>
  `).join("");
}

function saveCart() {
  saveToStorage(STORAGE_KEYS.cart, cart);
  renderCart();
  refreshAdminPanel();
}

function logCartActivity(action, productName, quantity) {
  cartActivity.unshift({
    action,
    productName,
    quantity,
    createdAt: new Date().toISOString(),
  });
  cartActivity = cartActivity.slice(0, 100);
  saveToStorage(STORAGE_KEYS.activity, cartActivity);
}

function addToCart(productId) {
  const product = products.find((item) => item.id === productId);
  if (!product) return;
  const existing = cart.find((item) => item.productId === productId);
  if (existing) existing.quantity += 1;
  else cart.push({ productId, quantity: 1 });
  logCartActivity("Added to bag", product.name, 1);
  saveCart();
  showToast(`${product.name} added to your bag.`);
}

function changeQuantity(productId, change) {
  const item = cart.find((entry) => entry.productId === productId);
  if (!item) return;
  const product = products.find((entry) => entry.id === productId);
  item.quantity += change;
  if (product) {
    const action = change > 0 ? "Added to bag" : item.quantity > 0 ? "Bag quantity changed" : "Removed from bag";
    logCartActivity(action, product.name, Math.max(item.quantity, 0));
  }
  cart = cart.filter((entry) => entry.quantity > 0 && products.some((product) => product.id === entry.productId));
  saveCart();
}

function renderCart() {
  cart = cart.filter((item) => products.some((product) => product.id === item.productId));
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => {
    const product = products.find((entry) => entry.id === item.productId);
    return total + (product ? product.price * item.quantity : 0);
  }, 0);
  $("#cart-count").textContent = count;
  $("#drawer-count").textContent = `(${count})`;
  $("#cart-subtotal").textContent = money(subtotal);
  $("#checkout-button").disabled = count === 0;
  $("#cart-footer").hidden = count === 0;
  $("#cart-items").innerHTML = cart.length ? cart.map((item) => {
    const product = products.find((entry) => entry.id === item.productId);
    return `
      <article class="cart-item">
        <img src="${escapeHTML(product.image)}" alt="" />
        <div><h3>${escapeHTML(product.name)}</h3><p>${money(product.price)}</p>
          <div class="quantity-control">
            <button type="button" data-quantity="${escapeHTML(product.id)}" data-change="-1" aria-label="Remove one ${escapeHTML(product.name)}">−</button>
            <span>${item.quantity}</span>
            <button type="button" data-quantity="${escapeHTML(product.id)}" data-change="1" aria-label="Add one ${escapeHTML(product.name)}">+</button>
          </div>
        </div>
        <span class="cart-line-price">${money(product.price * item.quantity)}</span>
      </article>
    `;
  }).join("") : '<p class="cart-empty">Your bag is taking a little breather.<br />Find a pair you love and pop it in.</p>';
}

function syncPanels() {
  const isOpen = cartDrawer.classList.contains("open") || adminModal.classList.contains("open");
  overlay.hidden = !isOpen;
  document.body.style.overflow = isOpen ? "hidden" : "";
  cartDrawer.setAttribute("aria-hidden", String(!cartDrawer.classList.contains("open")));
  adminModal.setAttribute("aria-hidden", String(!adminModal.classList.contains("open")));
}

function openCart() {
  adminModal.classList.remove("open");
  cartDrawer.classList.add("open");
  $("#checkout-form").hidden = true;
  $("#checkout-success").hidden = true;
  $("#cart-footer").hidden = cart.length === 0;
  syncPanels();
  $("#cart-open").setAttribute("aria-expanded", "true");
}

function openAdmin() {
  cartDrawer.classList.remove("open");
  adminModal.classList.add("open");
  renderAdminDashboard();
  syncPanels();
  $("#admin-open").setAttribute("aria-expanded", "true");
  window.setTimeout(() => {
    (isAdminAuthenticated ? $(".admin-tab.active") : $("#admin-username")).focus();
  }, 50);
}

function closePanels() {
  cartDrawer.classList.remove("open");
  adminModal.classList.remove("open");
  syncPanels();
  $("#cart-open").setAttribute("aria-expanded", "false");
  $("#admin-open").setAttribute("aria-expanded", "false");
}

function renderAdminDashboard() {
  const loginPanel = $("#admin-login-panel");
  const dashboard = $("#admin-dashboard");
  loginPanel.hidden = isAdminAuthenticated;
  dashboard.hidden = !isAdminAuthenticated;
  $("#admin-title").textContent = isAdminAuthenticated ? "Your store" : "Welcome back";
  if (isAdminAuthenticated) renderAdminPanel();
}

function renderAdminPanel() {
  if (!isAdminAuthenticated) return;
  const content = $("#admin-panel-content");
  const panels = {
    overview: renderOverviewPanel,
    orders: renderOrdersPanel,
    products: renderProductsPanel,
    activity: renderActivityPanel,
  };
  $("#order-tab-count").textContent = orders.length;
  document.querySelectorAll("[data-admin-tab]").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.adminTab === activeAdminTab);
    tab.setAttribute("aria-current", tab.dataset.adminTab === activeAdminTab ? "page" : "false");
  });
  content.innerHTML = (panels[activeAdminTab] || panels.overview)();
}

function refreshAdminPanel() {
  if (isAdminAuthenticated && !$("#admin-dashboard").hidden) renderAdminPanel();
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

function renderOverviewPanel() {
  const revenue = orders.reduce((total, order) => total + Number(order.total || 0), 0);
  const recentOrders = orders.slice(0, 4);
  return `
    <div class="admin-stats">
      <article class="admin-stat"><span>Products</span><strong>${products.length}</strong><small>Pairs in your store</small></article>
      <article class="admin-stat"><span>Orders</span><strong>${orders.length}</strong><small>${orders.filter((order) => order.status === "New").length} need your attention</small></article>
      <article class="admin-stat"><span>Order value</span><strong>${money(revenue)}</strong><small>Across all placed orders</small></article>
      <article class="admin-stat"><span>Current bag</span><strong>${cart.reduce((sum, item) => sum + item.quantity, 0)}</strong><small>Items in this browser</small></article>
    </div>
    <section class="admin-content-card">
      <div class="admin-section-heading"><div><span class="eyebrow">LATEST ACTIVITY</span><h3>Recent orders</h3></div><button class="admin-inline-link" data-admin-tab="orders" type="button">View all ↗</button></div>
      ${recentOrders.length ? `<div class="overview-order-list">${recentOrders.map((order) => `
        <div class="overview-order"><div><strong>${escapeHTML(order.customer.name)}</strong><span>${escapeHTML(order.id)} · ${formatDate(order.createdAt)}</span></div><span class="order-status status-${escapeHTML(order.status.toLowerCase())}">${escapeHTML(order.status)}</span><strong>${money(order.total)}</strong></div>
      `).join("")}</div>` : '<p class="admin-empty">No orders yet. Orders placed from the storefront will show up here.</p>'}
    </section>
  `;
}

function renderOrdersPanel() {
  if (!orders.length) return '<div class="admin-content-card"><p class="admin-empty">No orders yet. When a customer places an order, you can review their delivery details and update its status here.</p></div>';
  return `<div class="admin-order-list">${orders.map((order) => `
    <article class="admin-order-card">
      <div class="admin-order-heading">
        <div><span class="eyebrow">${escapeHTML(order.id)} · ${formatDate(order.createdAt)}</span><h3>${escapeHTML(order.customer.name)}</h3></div>
        <label class="status-control">Status<select data-order-status="${escapeHTML(order.id)}">${ORDER_STATUSES.map((status) => `<option ${order.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></label>
      </div>
      <div class="order-customer-details"><span><strong>Phone</strong>${escapeHTML(order.customer.phone)}</span><span><strong>Delivery address</strong>${escapeHTML(order.customer.address)}</span>${order.customer.note ? `<span><strong>Note</strong>${escapeHTML(order.customer.note)}</span>` : ""}</div>
      <div class="order-line-list">${order.items.map((item) => `<div><span>${escapeHTML(item.name)} × ${item.quantity}</span><strong>${money(item.price * item.quantity)}</strong></div>`).join("")}</div>
      <div class="admin-order-total"><span>${order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s) · No online payment</span><strong>Total ${money(order.total)}</strong></div>
    </article>
  `).join("")}</div>`;
}

function renderProductsPanel() {
  return `
    <div class="admin-layout">
      <section class="admin-content-card"><div class="admin-section-heading"><div><span class="eyebrow">YOUR CATALOG</span><h3>Products <span class="small-count">${products.length}</span></h3></div></div>
        <div class="admin-product-list">${products.length ? products.map((product) => `
          <article class="admin-product">
            <img src="${escapeHTML(product.image)}" alt="" />
            <div><strong>${escapeHTML(product.name)}</strong><span>${escapeHTML(product.category)} · ${money(product.price)}</span></div>
            <div class="admin-product-actions"><button type="button" data-edit-product="${escapeHTML(product.id)}">Edit</button><button type="button" class="delete-product" data-delete-product="${escapeHTML(product.id)}">Delete</button></div>
          </article>
        `).join("") : '<p class="admin-empty">No products yet. Add your first pair.</p>'}</div>
      </section>
      <form class="product-form" id="product-form">
        <h3 id="product-form-title">Add a product</h3>
        <input type="hidden" id="product-id" />
        <label>Product name<input id="product-name" required maxlength="70" placeholder="e.g. Sunday Slide" /></label>
        <div class="form-row"><label>Price<input id="product-price" type="number" min="0.01" step="0.01" required placeholder="48.00" /></label><label>Category<select id="product-category"><option>Slippers</option><option>Shoes</option></select></label></div>
        <label>Image URL<input id="product-image" type="url" required placeholder="https://..." /></label>
        <label>Description<textarea id="product-description" rows="3" maxlength="180" placeholder="What makes this pair special?"></textarea></label>
        <div class="form-actions"><button class="button button-dark" id="save-product" type="submit">Add product</button><button class="button button-light" id="cancel-edit" type="button" hidden>Cancel</button></div>
        <p class="form-message" id="admin-message" role="status"></p>
      </form>
    </div>
  `;
}

function renderActivityPanel() {
  const currentCart = cart.map((item) => {
    const product = products.find((entry) => entry.id === item.productId);
    return product ? `<div class="activity-cart-item"><span>${escapeHTML(product.name)} × ${item.quantity}</span><strong>${money(product.price * item.quantity)}</strong></div>` : "";
  }).join("");
  return `
    <section class="admin-content-card active-cart-card"><div class="admin-section-heading"><div><span class="eyebrow">RIGHT NOW</span><h3>Current shopping bag</h3></div><span class="activity-live"><i></i> This browser</span></div>
      ${currentCart ? `<div class="activity-cart-list">${currentCart}</div><div class="admin-order-total"><span>${cart.reduce((sum, item) => sum + item.quantity, 0)} item(s)</span><strong>${money(cart.reduce((sum, item) => { const product = products.find((entry) => entry.id === item.productId); return sum + (product ? product.price * item.quantity : 0); }, 0))}</strong></div>` : '<p class="admin-empty">The current bag is empty. Add a product from the store to see it here.</p>'}
    </section>
    <section class="admin-content-card"><div class="admin-section-heading"><div><span class="eyebrow">RECENT EVENTS</span><h3>Cart activity</h3></div></div>
      ${cartActivity.length ? `<div class="activity-event-list">${cartActivity.slice(0, 30).map((activity) => `<div class="activity-event"><span class="activity-event-icon">${activity.action === "Added to bag" ? "+" : "↗"}</span><div><strong>${escapeHTML(activity.action)} · ${escapeHTML(activity.productName)}</strong><span>${formatDate(activity.createdAt)}</span></div><span class="activity-quantity">${activity.quantity ? `Qty ${activity.quantity}` : ""}</span></div>`).join("")}</div>` : '<p class="admin-empty">Bag additions and changes will appear here.</p>'}
    </section>
  `;
}

function handleAdminLogin(event) {
  event.preventDefault();
  const username = $("#admin-username").value.trim();
  const password = $("#admin-password").value;
  if (username.toLowerCase() !== ADMIN_CREDENTIALS.username.toLowerCase() || password !== ADMIN_CREDENTIALS.password) {
    $("#login-message").textContent = "That username or password didn't match. Please try again.";
    $("#admin-password").value = "";
    $("#admin-password").focus();
    return;
  }
  isAdminAuthenticated = true;
  sessionStorage.setItem("sole-studio-admin-auth", "true");
  $("#admin-login-form").reset();
  $("#login-message").textContent = "";
  activeAdminTab = "overview";
  renderAdminDashboard();
  $(".admin-tab.active").focus();
}

function handleCheckout(event) {
  event.preventDefault();
  if (!cart.length) return;
  const items = cart.map((item) => {
    const product = products.find((entry) => entry.id === item.productId);
    return product ? { productId: product.id, name: product.name, price: product.price, quantity: item.quantity } : null;
  }).filter(Boolean);
  if (!items.length) return;
  const order = {
    id: `SOLE-${Date.now().toString().slice(-8)}`,
    createdAt: new Date().toISOString(),
    status: "New",
    customer: {
      name: $("#customer-name").value.trim(),
      phone: $("#customer-phone").value.trim(),
      address: $("#customer-address").value.trim(),
      note: $("#customer-note").value.trim(),
    },
    items,
    total: items.reduce((total, item) => total + item.price * item.quantity, 0),
  };
  const nextOrders = [order, ...orders];
  if (!saveToStorage(STORAGE_KEYS.orders, nextOrders)) return;
  orders = nextOrders;
  if (!saveToStorage(STORAGE_KEYS.cart, [])) {
    showToast("Your order was saved, but the bag could not be cleared. Please contact the store before ordering again.");
  }
  cart = [];
  $("#checkout-form").reset();
  $("#checkout-form").hidden = true;
  $("#checkout-success").innerHTML = `<span class="success-check">✓</span><span class="eyebrow">ORDER RECEIVED</span><h3>Thank you, ${escapeHTML(order.customer.name)}.</h3><p>Your reference is <strong>${escapeHTML(order.id)}</strong>. The store will contact you to confirm delivery and payment.</p><button class="button button-dark" data-close type="button">Back to the store</button>`;
  $("#checkout-success").hidden = false;
  renderCart();
  refreshAdminPanel();
}

function updateOrderStatus(orderId, status) {
  if (!ORDER_STATUSES.includes(status)) return;
  const nextOrders = orders.map((order) => order.id === orderId ? { ...order, status } : order);
  if (!saveToStorage(STORAGE_KEYS.orders, nextOrders)) return;
  orders = nextOrders;
  renderAdminPanel();
  showToast(`Order status updated to ${status.toLowerCase()}.`);
}

function resetProductForm() {
  $("#product-form").reset();
  $("#product-id").value = "";
  $("#product-form-title").textContent = "Add a product";
  $("#save-product").textContent = "Add product";
  $("#cancel-edit").hidden = true;
  $("#admin-message").textContent = "";
}

function editProduct(productId) {
  const product = products.find((entry) => entry.id === productId);
  if (!product) return;
  $("#product-id").value = product.id;
  $("#product-name").value = product.name;
  $("#product-price").value = product.price;
  $("#product-category").value = product.category;
  $("#product-image").value = product.image;
  $("#product-description").value = product.description || "";
  $("#product-form-title").textContent = "Edit product";
  $("#save-product").textContent = "Save changes";
  $("#cancel-edit").hidden = false;
  $("#product-name").focus();
}

function handleProductSubmit(event) {
  event.preventDefault();
  const id = $("#product-id").value;
  const existing = id ? products.find((product) => product.id === id) : null;
  const product = {
    id: id || `product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: $("#product-name").value.trim(),
    category: $("#product-category").value,
    price: Number($("#product-price").value),
    image: $("#product-image").value.trim(),
    description: $("#product-description").value.trim(),
  };
  if (!product.name || !Number.isFinite(product.price) || product.price <= 0 || !product.image) {
    $("#admin-message").textContent = "Enter a product name, valid price, and image URL.";
    return;
  }
  const nextProducts = existing
    ? products.map((item) => item.id === id ? { ...item, ...product } : item)
    : [...products, product];
  if (!saveToStorage(STORAGE_KEYS.products, nextProducts)) return;
  products = nextProducts;
  renderFilters();
  renderProducts();
  renderCart();
  activeAdminTab = "products";
  renderAdminPanel();
  resetProductForm();
  $("#admin-message").textContent = existing ? "Product updated." : "Product added.";
}

function deleteProduct(productId) {
  const product = products.find((entry) => entry.id === productId);
  if (!product || !window.confirm(`Delete "${product.name}" from the store?`)) return;
  const nextProducts = products.filter((entry) => entry.id !== productId);
  if (!saveToStorage(STORAGE_KEYS.products, nextProducts)) return;
  products = nextProducts;
  cart = cart.filter((item) => item.productId !== productId);
  saveToStorage(STORAGE_KEYS.cart, cart);
  renderFilters();
  renderProducts();
  renderCart();
  activeAdminTab = "products";
  renderAdminPanel();
  resetProductForm();
  showToast(`${product.name} removed from the store.`);
}

document.addEventListener("click", (event) => {
  if (event.target.id === "overlay") {
    closePanels();
    return;
  }
  const target = event.target.closest("button");
  if (!target) return;
  if (target.matches("[data-category]")) {
    activeCategory = target.dataset.category;
    renderFilters();
    renderProducts();
  } else if (target.matches("[data-add-to-cart]")) {
    addToCart(target.dataset.addToCart);
  } else if (target.matches("[data-quantity]")) {
    changeQuantity(target.dataset.quantity, Number(target.dataset.change));
  } else if (target.matches("[data-edit-product]")) {
    editProduct(target.dataset.editProduct);
  } else if (target.matches("[data-delete-product]")) {
    deleteProduct(target.dataset.deleteProduct);
  } else if (target.matches("[data-admin-tab]")) {
    activeAdminTab = target.dataset.adminTab;
    renderAdminPanel();
  } else if (target.id === "cart-open") {
    openCart();
  } else if (target.id === "admin-open") {
    openAdmin();
  } else if (target.id === "admin-logout") {
    isAdminAuthenticated = false;
    sessionStorage.removeItem("sole-studio-admin-auth");
    renderAdminDashboard();
    $("#admin-username").focus();
  } else if (target.matches("[data-close]") || target.id === "overlay") {
    closePanels();
  } else if (target.id === "cancel-edit") {
    resetProductForm();
  } else if (target.id === "checkout-button") {
    $("#cart-footer").hidden = true;
    $("#checkout-form").hidden = false;
    $("#checkout-success").hidden = true;
    $("#customer-name").focus();
  } else if (target.id === "checkout-back") {
    $("#checkout-form").hidden = true;
    $("#cart-footer").hidden = false;
  }
});

document.addEventListener("click", (event) => {
  const link = event.target.closest("[data-nav-category]");
  if (!link) return;
  activeCategory = link.dataset.navCategory;
  renderFilters();
  renderProducts();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closePanels();
});

$("#product-search").addEventListener("input", (event) => {
  searchTerm = event.target.value.trim().toLowerCase();
  renderProducts();
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "admin-login-form") handleAdminLogin(event);
  else if (event.target.id === "product-form") handleProductSubmit(event);
  else if (event.target.id === "checkout-form") handleCheckout(event);
});

document.addEventListener("change", (event) => {
  const statusControl = event.target.closest("[data-order-status]");
  if (statusControl) updateOrderStatus(statusControl.dataset.orderStatus, statusControl.value);
});

$("#newsletter-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $("#newsletter-message").textContent = "Thanks for stopping by! Newsletter signup isn't connected yet.";
  event.currentTarget.reset();
});

renderFilters();
renderProducts();
renderCart();
$("#year").textContent = new Date().getFullYear();
