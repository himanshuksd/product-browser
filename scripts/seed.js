/**
 * Seed Script — generates 200,000 products using bulk INSERT
 *
 * Why bulk insert and not a loop?
 * A loop does 200,000 separate INSERT statements = 200,000 DB round trips = very slow (10+ mins)
 * Bulk insert sends 1,000 rows per query = 200 DB round trips = fast (under 30 seconds)
 */

require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const CATEGORIES = [
  'Electronics',
  'Clothing',
  'Books',
  'Home & Kitchen',
  'Sports',
  'Beauty',
  'Toys',
  'Automotive',
  'Garden',
  'Food'
];

const ADJECTIVES = [
  'Premium', 'Classic', 'Modern', 'Vintage', 'Deluxe',
  'Pro', 'Ultra', 'Smart', 'Eco', 'Compact',
  'Heavy Duty', 'Lightweight', 'Portable', 'Wireless', 'Advanced'
];

const NOUNS = [
  'Widget', 'Gadget', 'Device', 'Tool', 'Kit',
  'Set', 'Pack', 'Bundle', 'System', 'Unit',
  'Module', 'Component', 'Accessory', 'Edition', 'Series'
];

// Generate a random product name
function randomName(index) {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${adj} ${noun} ${index}`;
}

// Generate a random price between 9.99 and 9999.99
function randomPrice() {
  return (Math.random() * 9990 + 9.99).toFixed(2);
}

// Generate a random date within the last 2 years
function randomDate() {
  const now = Date.now();
  const twoYearsAgo = now - 2 * 365 * 24 * 60 * 60 * 1000;
  return new Date(twoYearsAgo + Math.random() * (now - twoYearsAgo));
}

async function seed() {
  const TOTAL = 200000;
  const BATCH_SIZE = 1000; // insert 1000 rows per query
  const totalBatches = TOTAL / BATCH_SIZE;

  console.log(`Starting seed: ${TOTAL} products in ${totalBatches} batches of ${BATCH_SIZE}...`);
  const startTime = Date.now();

  const client = await pool.connect();

  try {
    // Create table and indexes first
    await client.query(`
      CREATE TABLE IF NOT EXISTS products (
        id          BIGSERIAL PRIMARY KEY,
        name        TEXT NOT NULL,
        category    TEXT NOT NULL,
        price       NUMERIC(10, 2) NOT NULL,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_products_cursor
        ON products (created_at DESC, id DESC);

      CREATE INDEX IF NOT EXISTS idx_products_category
        ON products (category);

      CREATE INDEX IF NOT EXISTS idx_products_category_cursor
        ON products (category, created_at DESC, id DESC);
    `);

    console.log('Table and indexes created.');

    // Check if already seeded
    const countResult = await client.query('SELECT COUNT(*) FROM products');
    const existingCount = parseInt(countResult.rows[0].count);
    if (existingCount >= TOTAL) {
      console.log(`Already have ${existingCount} products. Skipping seed.`);
      return;
    }

    // Bulk insert in batches
    for (let batch = 0; batch < totalBatches; batch++) {
      // Build VALUES string: ($1,$2,$3,$4,$5), ($6,$7,$8,$9,$10), ...
      const values = [];
      const params = [];
      let paramIndex = 1;

      for (let i = 0; i < BATCH_SIZE; i++) {
        const globalIndex = batch * BATCH_SIZE + i + 1;
        const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
        const createdAt = randomDate();

        values.push(`($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4})`);
        params.push(
          randomName(globalIndex),
          category,
          randomPrice(),
          createdAt,
          createdAt // updated_at same as created_at initially
        );
        paramIndex += 5;
      }

      const query = `
        INSERT INTO products (name, category, price, created_at, updated_at)
        VALUES ${values.join(', ')}
      `;

      await client.query(query, params);

      // Progress log every 10 batches
      if ((batch + 1) % 10 === 0) {
        const progress = (((batch + 1) / totalBatches) * 100).toFixed(1);
        console.log(`Progress: ${progress}% (${(batch + 1) * BATCH_SIZE} / ${TOTAL} products)`);
      }
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`\nSeed complete! ${TOTAL} products inserted in ${elapsed}s`);

  } catch (err) {
    console.error('Seed failed:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch(err => {
  console.error(err);
  process.exit(1);
});
