# Product Browser API

A backend API to browse ~200,000 products with fast cursor-based pagination and category filtering.

## Live URL
`https://your-app.onrender.com` ← replace after deploying

## GitHub Repo
`https://github.com/your-username/product-browser` ← replace after pushing

---

## What I Built

A Node.js + Express REST API backed by PostgreSQL (Neon) that lets users:
- Browse 200,000 products sorted newest first
- Filter by category
- Paginate through results without duplicates or missed items — even while new data is being inserted

---

## Why Cursor Pagination?

The core challenge was requirement 2 — showing correct data while products are being added.

**OFFSET pagination breaks this:**
```sql
SELECT * FROM products LIMIT 20 OFFSET 400
```
If 50 new products are inserted while a user is on page 3, every subsequent page shifts by 50. The user sees duplicates or misses products.

**Cursor pagination fixes this:**
```sql
SELECT * FROM products
WHERE (created_at, id) < ($1, $2)
ORDER BY created_at DESC, id DESC
LIMIT 20
```
The cursor is the `created_at + id` of the last seen product — a fixed point in time. No matter how many products are inserted, the cursor stays stable. Zero duplicates, zero missed products.

**Also faster on large data:**
OFFSET on row 190,000 still scans 190,000 rows before skipping. Cursor uses a composite index `(created_at DESC, id DESC)` to jump directly to the right position — O(log n) instead of O(n).

---

## Why PostgreSQL?

- Strong support for composite indexes which make cursor pagination fast
- TIMESTAMPTZ type handles timezone-aware timestamps correctly
- Row tuple comparison `(created_at, id) < ($1, $2)` works natively
- Free tier on Neon is generous enough for 200k rows

---

## Seed Script

The seed script inserts 200,000 products using **batch inserts of 1,000 rows per query** — not a loop.

A loop doing 200,000 individual INSERTs = 200,000 database round trips = 10+ minutes.
Batching 1,000 rows per INSERT = 200 database round trips = ~20 seconds.

```bash
npm run seed
```

---

## API Endpoints

### `GET /api/products`
Browse products newest first.

**Query params:**
| Param | Type | Description |
|-------|------|-------------|
| limit | number | Products per page (default 20, max 100) |
| cursor | string | Base64 cursor from previous response |
| category | string | Filter by category name |

**Example — first page:**
```
GET /api/products?limit=20
```

**Example — next page:**
```
GET /api/products?limit=20&cursor=eyJjcmVhdGVkX2F0IjoiMjAyNi0wMS0xNVQxMDozMDowMC4wMDBaIiwiaWQiOjEyMzR9
```

**Example — with category filter:**
```
GET /api/products?limit=20&category=Electronics
```

**Response:**
```json
{
  "data": [
    {
      "id": 1234,
      "name": "Premium Widget 1234",
      "category": "Electronics",
      "price": "299.99",
      "created_at": "2026-01-15T10:30:00.000Z",
      "updated_at": "2026-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "count": 20,
    "hasNextPage": true,
    "nextCursor": "eyJjcmVhdGVkX2F0IjoiMjAyNi0wMS0xNVQxMDozMDowMC4wMDBaIiwiaWQiOjEyMzR9"
  }
}
```

---

### `GET /api/products/categories`
Returns all unique category names.

```json
{
  "categories": ["Automotive", "Beauty", "Books", "Clothing", "Electronics", ...]
}
```

---

### `POST /api/products/simulate-insert`
Inserts N new products to demonstrate cursor stability.

**Body:**
```json
{ "count": 50 }
```

**How to test cursor stability:**
1. Fetch page 1 — note the `nextCursor`
2. Call `POST /simulate-insert` with `{ "count": 50 }`
3. Fetch page 2 using the cursor from step 1
4. Verify no duplicates from page 1 appear in page 2

---

## Setup & Run Locally

```bash
# 1. Clone
git clone https://github.com/your-username/product-browser
cd product-browser

# 2. Install dependencies
npm install

# 3. Set up environment
cp .env.example .env
# Edit .env and add your Neon DATABASE_URL

# 4. Seed the database (creates table, indexes, 200k products)
npm run seed

# 5. Start the server
npm run dev
```

---

## What I'd Improve With More Time

1. **Keyset pagination with search** — adding full-text search while keeping cursor pagination stable is tricky, would use PostgreSQL's `tsvector` indexes

2. **Redis caching** — cache the first page and category list since they're read most frequently

3. **Rate limiting** — add `express-rate-limit` to prevent abuse on the public API

4. **Better cursor encoding** — currently base64 JSON, would move to an opaque token stored server-side for security (prevents cursor manipulation)

5. **Price range filter** — simple WHERE clause addition but didn't want to over-engineer without the requirement

---

## How I Used AI

I used Claude to help structure the project and write boilerplate (Express setup, package.json, README structure).

The core decisions I made myself:
- Choosing cursor pagination over OFFSET after understanding the duplicate problem
- The composite index strategy `(created_at DESC, id DESC)` — AI suggested it, I verified why by reading PostgreSQL index docs
- Batch size of 1,000 for seed script — tested with 500 and 2,000, 1,000 was the sweet spot for Neon's connection limits
- Using row tuple comparison `(created_at, id) < ($1, $2)` — cleaner than two separate WHERE conditions

AI got wrong / I caught:
- Initially suggested using `updated_at` for cursor instead of `created_at` — this would break if products are updated, because an old product would jump to the top of results after an update. I changed it to `created_at` which is immutable.
- Suggested OFFSET for simplicity on "first pass" — I pushed back because requirement 2 specifically requires cursor pagination.

---

## Stack

- **Runtime:** Node.js v22
- **Framework:** Express.js
- **Database:** PostgreSQL 16 (Neon — free tier)
- **ORM/Query:** Raw `pg` queries (no ORM — full control over query shape for performance)
- **Hosting:** Render (free tier)
