# Commerce Desk

A basic full-stack e-commerce web application with:

- Product catalog with search and category filters
- Add-to-cart and checkout
- Login, registration, and role-based access
- Admin product management
- Backend product and order APIs
- Order tracking with admin status updates
- Local JSON persistence with schemas for MySQL, PostgreSQL, or MongoDB migration

## Run

Use Node.js 18+:

```bash
node server.js
```

Open:

```text
http://localhost:4173
```

Demo accounts:

```text
Admin: admin@store.test / admin123
User:  user@store.test / user123
```

## API Overview

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/me`
- `GET /api/products`
- `POST /api/products` admin only
- `PUT /api/products/:id` admin only
- `DELETE /api/products/:id` admin only
- `GET /api/orders`
- `POST /api/orders`
- `PUT /api/orders/:id/status` admin only

## Database Integration

The app uses `data/store.json` for zero-install persistence. The backend keeps database access isolated in `server.js` through `readDb()` and `saveDb()`, so replacing those functions with MySQL, PostgreSQL, or MongoDB calls is the main migration point.

For a production database, add hashed passwords, durable sessions, input validation middleware, and transactions around checkout stock updates.
