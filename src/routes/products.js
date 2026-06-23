const express = require('express');
const router = express.Router();
const {
  getProducts,
  getCategories,
  simulateInsert
} = require('../controllers/productsController');

// GET /api/products — browse products with cursor pagination + category filter
router.get('/', getProducts);

// GET /api/products/categories — get all unique categories
router.get('/categories', getCategories);

// POST /api/products/simulate-insert — add N new products to test cursor stability
router.post('/simulate-insert', simulateInsert);

module.exports = router;
