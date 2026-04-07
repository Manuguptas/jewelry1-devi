// routes/cart.js
const express = require('express');
const db      = require('../config/database');
const { authenticate } = require('../middleware/auth');
const router  = express.Router();

// GET /api/cart
router.get('/', authenticate, async (req, res) => {
  try {
    const [items] = await db.query(
      `SELECT c.id, c.quantity, p.id AS product_id, p.name, p.price, p.metal, p.weight_grams, p.stock_qty,
              (SELECT url FROM product_images WHERE product_id=p.id AND is_primary=1 LIMIT 1) AS image
       FROM cart c JOIN products p ON c.product_id=p.id
       WHERE c.user_id=? AND p.is_active=1`,
      [req.user.id]
    );
    const subtotal = items.reduce((s,i) => s + (i.price * i.quantity), 0);
    res.json({ success: true, items, subtotal });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch cart' });
  }
});

// POST /api/cart/add
router.post('/add', authenticate, async (req, res) => {
  try {
    const { product_id, quantity = 1 } = req.body;
    const [prod] = await db.query('SELECT id, stock_qty FROM products WHERE id=? AND is_active=1', [product_id]);
    if (!prod.length) return res.status(404).json({ success: false, message: 'Product not found' });
    if (prod[0].stock_qty < 1) return res.status(400).json({ success: false, message: 'Out of stock' });

    await db.query(
      `INSERT INTO cart (user_id, product_id, quantity) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE quantity = quantity + ?`,
      [req.user.id, product_id, quantity, quantity]
    );
    res.json({ success: true, message: 'Added to cart' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add to cart' });
  }
});

// PUT /api/cart/:id
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { quantity } = req.body;
    if (quantity <= 0) {
      await db.query('DELETE FROM cart WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
    } else {
      await db.query('UPDATE cart SET quantity=? WHERE id=? AND user_id=?', [quantity, req.params.id, req.user.id]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update cart' });
  }
});

// DELETE /api/cart/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    await db.query('DELETE FROM cart WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
    res.json({ success: true, message: 'Removed from cart' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to remove item' });
  }
});

// DELETE /api/cart/clear/all
router.delete('/clear/all', authenticate, async (req, res) => {
  try {
    await db.query('DELETE FROM cart WHERE user_id=?', [req.user.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to clear cart' });
  }
});

module.exports = router;
