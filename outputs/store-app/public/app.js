const state = {
  token: localStorage.getItem("storeToken") || "",
  user: null,
  products: [],
  cart: JSON.parse(localStorage.getItem("storeCart") || "[]")
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const money = (value) => `$${Number(value).toFixed(2)}`;

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...options.headers
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.add("hidden"), 3200);
}

function saveCart() {
  localStorage.setItem("storeCart", JSON.stringify(state.cart));
}

function updateSessionUi() {
  $("#currentUser").textContent = state.user ? `${state.user.name} (${state.user.role})` : "Guest";
  $("#logoutBtn").classList.toggle("hidden", !state.user);
  $("#authPanel").classList.toggle("hidden", Boolean(state.user));
  $$("[data-admin-only]").forEach((node) => {
    node.classList.toggle("hidden", state.user?.role !== "admin");
  });
}

function renderProducts() {
  const grid = $("#productGrid");
  const categories = [...new Set(state.products.map((product) => product.category))].sort();
  const currentCategory = $("#categoryFilter").value;
  $("#categoryFilter").innerHTML = `<option value="">All categories</option>${categories
    .map((category) => `<option value="${category}">${category}</option>`)
    .join("")}`;
  $("#categoryFilter").value = categories.includes(currentCategory) ? currentCategory : "";

  if (state.products.length === 0) {
    grid.innerHTML = `<p class="empty">No products match your search.</p>`;
    return;
  }

  grid.innerHTML = state.products
    .map(
      (product) => `
      <article class="product-card">
        <img src="${product.image || "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=80"}" alt="${product.name}" />
        <div class="product-body">
          <div>
            <p class="product-meta">${product.category} • ${product.stock} in stock</p>
            <h3 class="product-title">${product.name}</h3>
          </div>
          <p class="product-desc">${product.description || ""}</p>
          <div class="price-row">
            <span class="price">${money(product.price)}</span>
            <button data-add="${product.id}" ${product.stock < 1 ? "disabled" : ""}>Add</button>
          </div>
          ${
            state.user?.role === "admin"
              ? `<div class="price-row">
                  <button class="ghost" data-edit="${product.id}">Edit</button>
                  <button class="ghost" data-delete="${product.id}">Delete</button>
                </div>`
              : ""
          }
        </div>
      </article>`
    )
    .join("");
}

function renderCart() {
  const cart = $("#cartItems");
  if (state.cart.length === 0) {
    cart.classList.add("empty");
    cart.textContent = "Your cart is empty.";
  } else {
    cart.classList.remove("empty");
    cart.innerHTML = state.cart
      .map((item) => {
        const product = state.products.find((candidate) => candidate.id === item.productId);
        return `
          <div class="cart-line">
            <div>
              <strong>${product?.name || "Removed product"}</strong>
              <div class="product-meta">${money(product?.price || 0)} each</div>
            </div>
            <div class="qty-controls">
              <button type="button" data-dec="${item.productId}">-</button>
              <strong>${item.quantity}</strong>
              <button type="button" data-inc="${item.productId}">+</button>
            </div>
          </div>`;
      })
      .join("");
  }
  const total = state.cart.reduce((sum, item) => {
    const product = state.products.find((candidate) => candidate.id === item.productId);
    return sum + (product?.price || 0) * item.quantity;
  }, 0);
  $("#cartTotal").textContent = money(total);
  saveCart();
}

async function loadProducts() {
  const query = encodeURIComponent($("#searchInput").value.trim());
  const category = encodeURIComponent($("#categoryFilter").value);
  const data = await api(`/api/products?q=${query}&category=${category}`);
  state.products = data.products;
  renderProducts();
  renderCart();
}

async function loadMe() {
  const data = await api("/api/me");
  state.user = data.user;
  updateSessionUi();
}

async function loadOrders() {
  const list = $("#ordersList");
  if (!state.user) {
    list.className = "orders-list empty";
    list.textContent = "Log in to view orders.";
    return;
  }
  const data = await api("/api/orders");
  if (data.orders.length === 0) {
    list.className = "orders-list empty";
    list.textContent = "No orders yet.";
    return;
  }
  list.className = "orders-list";
  list.innerHTML = data.orders
    .map(
      (order) => `
      <article class="order-card">
        <div class="order-top">
          <div>
            <strong>${order.id}</strong>
            <div class="order-meta">${new Date(order.createdAt).toLocaleString()} • ${order.customer.name}</div>
          </div>
          <span class="status">${order.status}</span>
        </div>
        <ul class="order-items">
          ${order.items.map((item) => `<li>${item.quantity} x ${item.name} — ${money(item.lineTotal)}</li>`).join("")}
        </ul>
        <div class="price-row">
          <strong>Total ${money(order.subtotal)}</strong>
          ${
            state.user.role === "admin"
              ? `<select data-status="${order.id}">
                  ${["Processing", "Packed", "Shipped", "Delivered", "Cancelled"]
                    .map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`)
                    .join("")}
                </select>`
              : ""
          }
        </div>
      </article>`
    )
    .join("");
}

function addToCart(productId) {
  const product = state.products.find((candidate) => candidate.id === productId);
  if (!product || product.stock < 1) return;
  const line = state.cart.find((item) => item.productId === productId);
  if (line) {
    if (line.quantity >= product.stock) return toast("No more stock available for that product.");
    line.quantity += 1;
  } else {
    state.cart.push({ productId, quantity: 1 });
  }
  renderCart();
}

function changeQty(productId, delta) {
  const line = state.cart.find((item) => item.productId === productId);
  if (!line) return;
  const product = state.products.find((candidate) => candidate.id === productId);
  line.quantity += delta;
  if (product && line.quantity > product.stock) line.quantity = product.stock;
  if (line.quantity < 1) state.cart = state.cart.filter((item) => item.productId !== productId);
  renderCart();
}

function fillProductForm(product) {
  const form = $("#productForm");
  for (const key of ["id", "name", "category", "price", "stock", "image", "description"]) {
    form.elements[key].value = product?.[key] ?? "";
  }
  location.hash = "#admin";
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.dataset.authTab) {
    $$(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    $("#loginForm").classList.toggle("hidden", button.dataset.authTab !== "login");
    $("#registerForm").classList.toggle("hidden", button.dataset.authTab !== "register");
  }
  if (button.dataset.add) addToCart(button.dataset.add);
  if (button.dataset.inc) changeQty(button.dataset.inc, 1);
  if (button.dataset.dec) changeQty(button.dataset.dec, -1);
  if (button.dataset.edit) fillProductForm(state.products.find((product) => product.id === button.dataset.edit));
  if (button.dataset.delete && confirm("Delete this product?")) {
    await api(`/api/products/${button.dataset.delete}`, { method: "DELETE" });
    toast("Product deleted.");
    await loadProducts();
  }
});

$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(event.currentTarget));
  const data = await api("/api/auth/login", { method: "POST", body: JSON.stringify(body) });
  state.token = data.token;
  state.user = data.user;
  localStorage.setItem("storeToken", state.token);
  updateSessionUi();
  toast("Logged in.");
  await Promise.all([loadProducts(), loadOrders()]);
});

$("#registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(event.currentTarget));
  await api("/api/auth/register", { method: "POST", body: JSON.stringify(body) });
  toast("Account created. You can log in now.");
  event.currentTarget.reset();
});

$("#logoutBtn").addEventListener("click", async () => {
  state.token = "";
  state.user = null;
  localStorage.removeItem("storeToken");
  updateSessionUi();
  await loadOrders();
});

$("#searchInput").addEventListener("input", () => loadProducts().catch((error) => toast(error.message)));
$("#categoryFilter").addEventListener("change", () => loadProducts().catch((error) => toast(error.message)));
$("#refreshOrdersBtn").addEventListener("click", () => loadOrders().catch((error) => toast(error.message)));
$("#clearCartBtn").addEventListener("click", () => {
  state.cart = [];
  renderCart();
});

$("#checkoutForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.user) return toast("Please log in before checkout.");
  const shipping = Object.fromEntries(new FormData(event.currentTarget));
  const data = await api("/api/orders", {
    method: "POST",
    body: JSON.stringify({ items: state.cart, shipping })
  });
  state.cart = [];
  event.currentTarget.reset();
  toast(`Order ${data.order.id} placed.`);
  await Promise.all([loadProducts(), loadOrders()]);
});

$("#productForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(event.currentTarget));
  const id = body.id;
  delete body.id;
  await api(id ? `/api/products/${id}` : "/api/products", {
    method: id ? "PUT" : "POST",
    body: JSON.stringify(body)
  });
  fillProductForm(null);
  toast("Product saved.");
  await loadProducts();
});

$("#resetProductFormBtn").addEventListener("click", () => fillProductForm(null));

document.addEventListener("change", async (event) => {
  if (!event.target.matches("[data-status]")) return;
  await api(`/api/orders/${event.target.dataset.status}/status`, {
    method: "PUT",
    body: JSON.stringify({ status: event.target.value })
  });
  toast("Order status updated.");
  await loadOrders();
});

async function init() {
  try {
    if (state.token) await loadMe();
  } catch {
    state.token = "";
    localStorage.removeItem("storeToken");
  }
  updateSessionUi();
  await Promise.all([loadProducts(), loadOrders()]);
}

init().catch((error) => toast(error.message));
