const STORAGE_KEYS = {
  products: "sole-studio-products",
  cart: "sole-studio-cart",
};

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
let activeCategory = "All pairs";
let searchTerm = "";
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
}

function addToCart(productId) {
  const product = products.find((item) => item.id === productId);
  if (!product) return;
  const existing = cart.find((item) => item.productId === productId);
  if (existing) existing.quantity += 1;
  else cart.push({ productId, quantity: 1 });
  saveCart();
  showToast(`${product.name} added to your bag.`);
}

function changeQuantity(productId, change) {
  const item = cart.find((entry) => entry.productId === productId);
  if (!item) return;
  item.quantity += change;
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
  syncPanels();
  $("#cart-open").setAttribute("aria-expanded", "true");
}

function openAdmin() {
  cartDrawer.classList.remove("open");
  adminModal.classList.add("open");
  renderAdminProducts();
  syncPanels();
  $("#admin-open").setAttribute("aria-expanded", "true");
  $("#product-name").focus();
}

function closePanels() {
  cartDrawer.classList.remove("open");
  adminModal.classList.remove("open");
  syncPanels();
  $("#cart-open").setAttribute("aria-expanded", "false");
  $("#admin-open").setAttribute("aria-expanded", "false");
}

function renderAdminProducts() {
  const list = $("#admin-product-list");
  list.innerHTML = products.length ? products.map((product) => `
    <article class="admin-product">
      <img src="${escapeHTML(product.image)}" alt="" />
      <div><strong>${escapeHTML(product.name)}</strong><span>${escapeHTML(product.category)} · ${money(product.price)}</span></div>
      <div class="admin-product-actions">
        <button type="button" data-edit-product="${escapeHTML(product.id)}">Edit</button>
        <button type="button" class="delete-product" data-delete-product="${escapeHTML(product.id)}">Delete</button>
      </div>
    </article>
  `).join("") : '<p class="admin-list-empty">No products yet. Add your first pair.</p>';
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
  renderAdminProducts();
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
  renderAdminProducts();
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
  } else if (target.id === "cart-open") {
    openCart();
  } else if (target.id === "admin-open") {
    openAdmin();
  } else if (target.matches("[data-close]") || target.id === "overlay") {
    closePanels();
  } else if (target.id === "cancel-edit") {
    resetProductForm();
  } else if (target.id === "checkout-button") {
    showToast("Checkout is not enabled. Contact the store to place an order.");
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

$("#product-form").addEventListener("submit", handleProductSubmit);

$("#newsletter-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $("#newsletter-message").textContent = "Thanks for stopping by! Newsletter signup isn't connected yet.";
  event.currentTarget.reset();
});

renderFilters();
renderProducts();
renderCart();
$("#year").textContent = new Date().getFullYear();
