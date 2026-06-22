# MongoDB Collections

`users`

```json
{
  "_id": "usr_admin",
  "name": "Admin",
  "email": "admin@store.test",
  "passwordHash": "...",
  "role": "admin"
}
```

`products`

```json
{
  "_id": "prd_headphones",
  "name": "Aurora Wireless Headphones",
  "category": "Audio",
  "price": 129.99,
  "stock": 18,
  "image": "https://...",
  "description": "Comfortable over-ear headphones..."
}
```

`orders`

```json
{
  "_id": "ord_abc123",
  "userId": "usr_customer",
  "customer": { "name": "Demo Customer", "email": "user@store.test" },
  "items": [
    {
      "productId": "prd_headphones",
      "name": "Aurora Wireless Headphones",
      "unitPrice": 129.99,
      "quantity": 1,
      "lineTotal": 129.99
    }
  ],
  "status": "Processing",
  "subtotal": 129.99,
  "shipping": { "name": "Demo Customer", "address": "..." },
  "createdAt": "2026-06-22T00:00:00.000Z"
}
```
