const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "store.json");

const sessions = new Map();

const initialDb = {
  users: [
    {
      id: "usr_admin",
      name: "Admin",
      email: "admin@store.test",
      password: "admin123",
      role: "admin"
    },
    {
      id: "usr_customer",
      name: "Demo Customer",
      email: "user@store.test",
      password: "user123",
      role: "user"
    }
  ],
  products: [
    {
      id: "prd_headphones",
      name: "Aurora Wireless Headphones",
      category: "Audio",
      price: 129.99,
      stock: 18,
      image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
      description: "Comfortable over-ear headphones with warm sound and 30-hour battery life."
    },
    {
      id: "prd_keyboard",
      name: "Meadow Mechanical Keyboard",
      category: "Workspace",
      price: 89.5,
      stock: 32,
      image: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80",
      description: "Compact mechanical keyboard with tactile switches and soft white backlight."
    },
    {
      id: "prd_bag",
      name: "Trail Laptop Daypack",
      category: "Travel",
      price: 74,
      stock: 11,
      image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
      description: "Water-resistant everyday backpack with padded laptop storage."
    },
    {
      id: "prd_watch",
      name: "Pulse Fitness Watch",
      category: "Wearables",
      price: 149,
      stock: 24,
      image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
      description: "Lightweight fitness watch with heart-rate tracking and sleep insights."
    }
  ],
  orders: []
};

async function ensureDb() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DB_FILE);
  } catch {
    await saveDb(initialDb);
  }
}

async function readDb() {
  await ensureDb();
  return JSON.parse(await fs.readFile(DB_FILE, "utf8"));
}

async function saveDb(db) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function publicUser(user) {
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function getToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function getCurrentUser(req, db) {
  const session = sessions.get(getToken(req));
  return session ? db.users.find((user) => user.id === session.userId) : null;
}

function requireUser(req, res, db) {
  const user = getCurrentUser(req, db);
  if (!user) sendError(res, 401, "Please log in first.");
  return user;
}

function requireAdmin(req, res, db) {
  const user = requireUser(req, res, db);
  if (!user) return null;
  if (user.role !== "admin") {
    sendError(res, 403, "Admin access required.");
    return null;
  }
  return user;
}

function normalizeProduct(input, existing = {}) {
  const price = Number(input.price);
  const stock = Number(input.stock);
  if (!input.name || !input.category || !Number.isFinite(price) || price < 0) {
    throw new Error("Product name, category, and non-negative price are required.");
  }
  if (!Number.isInteger(stock) || stock < 0) {
    throw new Error("Stock must be a non-negative whole number.");
  }
  return {
    ...existing,
    name: String(input.name).trim(),
    category: String(input.category).trim(),
    price,
    stock,
    image: String(input.image || existing.image || "").trim(),
    description: String(input.description || existing.description || "").trim()
  };
}

async function handleApi(req, res, url) {
  const db = await readDb();

  if (req.method === "POST" && url.pathname === "/api/auth/login") {
    const body = await readBody(req);
    const user = db.users.find(
      (candidate) => candidate.email.toLowerCase() === String(body.email || "").toLowerCase()
    );
    if (!user || user.password !== body.password) {
      return sendError(res, 401, "Invalid email or password.");
    }
    const token = crypto.randomBytes(24).toString("hex");
    sessions.set(token, { userId: user.id, createdAt: Date.now() });
    return sendJson(res, 200, { token, user: publicUser(user) });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/register") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    if (!body.name || !email || !body.password) {
      return sendError(res, 400, "Name, email, and password are required.");
    }
    if (db.users.some((user) => user.email.toLowerCase() === email)) {
      return sendError(res, 409, "A user with that email already exists.");
    }
    const user = {
      id: makeId("usr"),
      name: String(body.name).trim(),
      email,
      password: String(body.password),
      role: "user"
    };
    db.users.push(user);
    await saveDb(db);
    return sendJson(res, 201, { user: publicUser(user) });
  }

  if (req.method === "GET" && url.pathname === "/api/me") {
    return sendJson(res, 200, { user: publicUser(getCurrentUser(req, db)) });
  }

  if (req.method === "GET" && url.pathname === "/api/products") {
    const query = String(url.searchParams.get("q") || "").toLowerCase();
    const category = String(url.searchParams.get("category") || "");
    const products = db.products.filter((product) => {
      const matchesQuery = [product.name, product.category, product.description]
        .join(" ")
        .toLowerCase()
        .includes(query);
      const matchesCategory = !category || product.category === category;
      return matchesQuery && matchesCategory;
    });
    return sendJson(res, 200, { products });
  }

  if (req.method === "POST" && url.pathname === "/api/products") {
    if (!requireAdmin(req, res, db)) return;
    try {
      const product = { id: makeId("prd"), ...normalizeProduct(await readBody(req)) };
      db.products.push(product);
      await saveDb(db);
      return sendJson(res, 201, { product });
    } catch (error) {
      return sendError(res, 400, error.message);
    }
  }

  const productMatch = url.pathname.match(/^\/api\/products\/([^/]+)$/);
  if (productMatch && req.method === "PUT") {
    if (!requireAdmin(req, res, db)) return;
    const product = db.products.find((candidate) => candidate.id === productMatch[1]);
    if (!product) return sendError(res, 404, "Product not found.");
    try {
      Object.assign(product, normalizeProduct(await readBody(req), product));
      await saveDb(db);
      return sendJson(res, 200, { product });
    } catch (error) {
      return sendError(res, 400, error.message);
    }
  }

  if (productMatch && req.method === "DELETE") {
    if (!requireAdmin(req, res, db)) return;
    const index = db.products.findIndex((candidate) => candidate.id === productMatch[1]);
    if (index === -1) return sendError(res, 404, "Product not found.");
    db.products.splice(index, 1);
    await saveDb(db);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && url.pathname === "/api/orders") {
    const user = requireUser(req, res, db);
    if (!user) return;
    const orders = user.role === "admin" ? db.orders : db.orders.filter((order) => order.userId === user.id);
    return sendJson(res, 200, { orders: orders.slice().reverse() });
  }

  if (req.method === "POST" && url.pathname === "/api/orders") {
    const user = requireUser(req, res, db);
    if (!user) return;
    const body = await readBody(req);
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return sendError(res, 400, "Cart is empty.");
    }

    const items = [];
    for (const item of body.items) {
      const product = db.products.find((candidate) => candidate.id === item.productId);
      const quantity = Number(item.quantity);
      if (!product || !Number.isInteger(quantity) || quantity < 1) {
        return sendError(res, 400, "Cart contains an invalid item.");
      }
      if (product.stock < quantity) {
        return sendError(res, 409, `${product.name} only has ${product.stock} in stock.`);
      }
      items.push({
        productId: product.id,
        name: product.name,
        unitPrice: product.price,
        quantity,
        lineTotal: Number((product.price * quantity).toFixed(2))
      });
    }

    for (const item of items) {
      const product = db.products.find((candidate) => candidate.id === item.productId);
      product.stock -= item.quantity;
    }

    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    const order = {
      id: makeId("ord"),
      userId: user.id,
      customer: publicUser(user),
      items,
      status: "Processing",
      subtotal: Number(subtotal.toFixed(2)),
      createdAt: new Date().toISOString(),
      shipping: {
        name: String(body.shipping?.name || user.name).trim(),
        address: String(body.shipping?.address || "").trim()
      }
    };
    db.orders.push(order);
    await saveDb(db);
    return sendJson(res, 201, { order });
  }

  const orderStatusMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
  if (orderStatusMatch && req.method === "PUT") {
    if (!requireAdmin(req, res, db)) return;
    const body = await readBody(req);
    const order = db.orders.find((candidate) => candidate.id === orderStatusMatch[1]);
    if (!order) return sendError(res, 404, "Order not found.");
    const allowed = ["Processing", "Packed", "Shipped", "Delivered", "Cancelled"];
    if (!allowed.includes(body.status)) return sendError(res, 400, "Unsupported order status.");
    order.status = body.status;
    await saveDb(db);
    return sendJson(res, 200, { order });
  }

  sendError(res, 404, "API route not found.");
}

async function serveStatic(req, res, url) {
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  try {
    const data = await fs.readFile(filePath);
    const type = {
      ".html": "text/html",
      ".css": "text/css",
      ".js": "application/javascript",
      ".json": "application/json",
      ".svg": "image/svg+xml"
    }[path.extname(filePath)] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    res.end(data);
  } catch {
    const data = await fs.readFile(path.join(PUBLIC_DIR, "index.html"));
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(data);
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
    } else {
      await serveStatic(req, res, url);
    }
  } catch (error) {
    console.error(error);
    sendError(res, 500, "Unexpected server error.");
  }
});

ensureDb().then(() => {
  server.listen(PORT, () => {
    console.log(`Online store running at http://localhost:${PORT}`);
  });
});
