const express = require('express');
const cors = require('cors');
require('dotenv').config();

const productsRouter = require('./routes/products');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Health check — Render uses this to know server is alive
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Product Browser API is running',
    endpoints: {
      products:       'GET /api/products?limit=20&cursor=xxx&category=Electronics',
      categories:     'GET /api/products/categories',
      simulateInsert: 'POST /api/products/simulate-insert { count: 50 }'
    }
  });
});

// Routes
app.use('/api/products', productsRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
