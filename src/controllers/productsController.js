const pool = require('../db/pool');

/**
 * GET /api/products
 *
 * Query params:
 *   limit    — how many products per page (default 20, max 100)
 *   cursor   — base64 encoded {created_at, id} of last seen product
 *   category — filter by category name (optional)
 *
 * Why cursor pagination and not OFFSET?
 *
 * OFFSET problem: SELECT * FROM products LIMIT 20 OFFSET 1000
 * PostgreSQL still reads and discards 1000 rows before returning 20.
 * On 200,000 rows this gets slower the deeper you go.
 * Worse — if new products are inserted while browsing, every page shifts.
 * User sees duplicates or misses products entirely.
 *
 * Cursor solution: instead of "skip N rows", we say
 * "give me products OLDER than this specific product."
 * The cursor is a fixed point in time — inserts never affect it.
 * Fast because our index on (created_at DESC, id DESC) lets
 * PostgreSQL jump directly to the right rows without scanning.
 */

const getProducts = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const category = req.query.category || null;
    const cursorParam = req.query.cursor || null;

    let cursorCreatedAt = null;
    let cursorId = null;

    // Decode cursor if provided
    // Cursor is base64 encoded JSON: { created_at: "...", id: 123 }
    if (cursorParam) {
      try {
        const decoded = JSON.parse(
          Buffer.from(cursorParam, 'base64').toString('utf8')
        );
        cursorCreatedAt = decoded.created_at;
        cursorId = decoded.id;
      } catch {
        return res.status(400).json({ error: 'Invalid cursor' });
      }
    }

    // Build query dynamically based on whether cursor and category exist
    // We fetch limit + 1 to know if there's a next page
    let query;
    let params;

    if (!cursorCreatedAt && !category) {
      // First page, no filter
      query = `
        SELECT id, name, category, price, created_at, updated_at
        FROM products
        ORDER BY created_at DESC, id DESC
        LIMIT $1
      `;
      params = [limit + 1];

    } else if (!cursorCreatedAt && category) {
      // First page, with category filter
      query = `
        SELECT id, name, category, price, created_at, updated_at
        FROM products
        WHERE category = $1
        ORDER BY created_at DESC, id DESC
        LIMIT $2
      `;
      params = [category, limit + 1];

    } else if (cursorCreatedAt && !category) {
      // Paginated, no filter
      // The WHERE clause is the key to cursor pagination:
      // "give me products where (created_at, id) comes after the cursor"
      // We use (created_at, id) together to handle ties in timestamp
      query = `
        SELECT id, name, category, price, created_at, updated_at
        FROM products
        WHERE (created_at, id) < ($1, $2)
        ORDER BY created_at DESC, id DESC
        LIMIT $3
      `;
      params = [cursorCreatedAt, cursorId, limit + 1];

    } else {
      // Paginated, with category filter
      query = `
        SELECT id, name, category, price, created_at, updated_at
        FROM products
        WHERE category = $1
          AND (created_at, id) < ($2, $3)
        ORDER BY created_at DESC, id DESC
        LIMIT $4
      `;
      params = [category, cursorCreatedAt, cursorId, limit + 1];
    }

    const result = await pool.query(query, params);
    const rows = result.rows;

    // If we got limit+1 rows, there IS a next page
    const hasNextPage = rows.length > limit;
    const products = hasNextPage ? rows.slice(0, limit) : rows;

    // Build next cursor from the last product in current page
    let nextCursor = null;
    if (hasNextPage) {
      const lastProduct = products[products.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({
          created_at: lastProduct.created_at,
          id: lastProduct.id
        })
      ).toString('base64');
    }

    res.json({
      data: products,
      pagination: {
        count: products.length,
        hasNextPage,
        nextCursor, // pass this as ?cursor= in the next request
      }
    });

  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * GET /api/products/categories
 * Returns list of all unique categories
 */
const getCategories = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT DISTINCT category FROM products ORDER BY category ASC'
    );
    res.json({ categories: result.rows.map(r => r.category) });
  } catch (err) {
    console.error('Error fetching categories:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * POST /api/products/simulate-insert
 * Simulates 50 new products being added — to test cursor stability
 */
const simulateInsert = async (req, res) => {
  try {
    const count = parseInt(req.body.count) || 50;
    const CATEGORIES = ['Electronics','Clothing','Books','Home & Kitchen','Sports'];

    const values = [];
    const params = [];
    let idx = 1;

    for (let i = 0; i < count; i++) {
      values.push(`($${idx}, $${idx+1}, $${idx+2})`);
      params.push(
        `New Product ${Date.now()}-${i}`,
        CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)],
        (Math.random() * 1000 + 9.99).toFixed(2)
      );
      idx += 3;
    }

    await pool.query(
      `INSERT INTO products (name, category, price) VALUES ${values.join(',')}`,
      params
    );

    res.json({ message: `${count} new products inserted successfully` });
  } catch (err) {
    console.error('Error simulating insert:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = { getProducts, getCategories, simulateInsert };
