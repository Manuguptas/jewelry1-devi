// routes/orders.js
const express = require('express');
const db      = require('../config/database');
const { authenticate, requireAdmin } = require('../middleware/auth');
const router  = express.Router();

function generateOrderNumber() {
  const d = new Date();
  const yy = d.getFullYear().toString().slice(-2);
  const mm = String(d.getMonth()+1).padStart(2,'0');
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `ORD-${yy}${mm}-${rand}`;
}

// ─── POST /api/orders/checkout ────────────────
router.post('/checkout', authenticate, async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { payment_method, payment_ref, shipping_name, shipping_phone,
            shipping_address, shipping_city, shipping_state, shipping_pincode, notes } = req.body;

    // Fetch cart
    const [cartItems] = await conn.query(
      `SELECT c.quantity, p.id AS product_id, p.name, p.price, p.stock_qty
       FROM cart c JOIN products p ON c.product_id=p.id
       WHERE c.user_id=? AND p.is_active=1`,
      [req.user.id]
    );

    if (!cartItems.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Cart is empty' });
    }

    // Validate stock
    for (const item of cartItems) {
      if (item.stock_qty < item.quantity) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: `Insufficient stock for "${item.name}"` });
      }
    }

    const subtotal  = cartItems.reduce((s,i) => s + (i.price * i.quantity), 0);
    const shipping  = subtotal >= 10000 ? 0 : 299;
    const tax       = parseFloat((subtotal * 0.03).toFixed(2));
    const total     = subtotal + shipping + tax;

    const orderNumber = generateOrderNumber();

    const [orderResult] = await conn.query(
      `INSERT INTO orders (order_number,user_id,subtotal,shipping_charge,tax_amount,total_amount,
                           payment_method,payment_ref,order_status,payment_status,
                           shipping_name,shipping_phone,shipping_address,shipping_city,shipping_state,shipping_pincode,notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [orderNumber, req.user.id, subtotal, shipping, tax, total,
       payment_method, payment_ref||null,
       payment_method === 'cod' ? 'confirmed' : 'confirmed',
       payment_method === 'cod' ? 'pending'   : 'paid',
       shipping_name, shipping_phone, shipping_address, shipping_city, shipping_state, shipping_pincode, notes||null]
    );

    const orderId = orderResult.insertId;

    // Insert order items & reduce stock
    for (const item of cartItems) {
      await conn.query(
        'INSERT INTO order_items (order_id,product_id,product_name,quantity,unit_price,total_price) VALUES (?,?,?,?,?,?)',
        [orderId, item.product_id, item.name, item.quantity, item.price, item.price * item.quantity]
      );
      await conn.query(
        'UPDATE products SET stock_qty = stock_qty - ? WHERE id=?',
        [item.quantity, item.product_id]
      );
    }

    // Log status
    await conn.query(
      'INSERT INTO order_status_log (order_id, new_status, changed_by, note) VALUES (?,?,?,?)',
      [orderId, 'confirmed', req.user.id, 'Order placed']
    );

    // Clear cart
    await conn.query('DELETE FROM cart WHERE user_id=?', [req.user.id]);

    await conn.commit();

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order_number: orderNumber,
      order_id:     orderId,
      total,
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Checkout failed. Please try again.' });
  } finally {
    conn.release();
  }
});

// ─── GET /api/orders/my ───────────────────────
router.get('/my', authenticate, async (req, res) => {
  try {
    const [orders] = await db.query(
      'SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC',
      [req.user.id]
    );
    for (const o of orders) {
      const [items] = await db.query('SELECT * FROM order_items WHERE order_id=?', [o.id]);
      o.items = items;
    }
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch orders' });
  }
});

// ─── GET /api/orders/:id ──────────────────────
router.get('/:id', authenticate, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT o.*, CONCAT(u.first_name,' ',u.last_name) AS customer_name, u.email AS customer_email
       FROM orders o JOIN users u ON o.user_id=u.id WHERE o.id=?`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Order not found' });

    // Only owner or admin can view
    const order = rows[0];
    if (order.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const [items] = await db.query('SELECT * FROM order_items WHERE order_id=?', [order.id]);
    const [log]   = await db.query('SELECT * FROM order_status_log WHERE order_id=? ORDER BY changed_at', [order.id]);
    order.items = items;
    order.log   = log;
    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch order' });
  }
});

// ─── ADMIN: GET /api/orders/admin/all ─────────
router.get('/admin/all', authenticate, requireAdmin, async (req, res) => {
  try {
    const { status, page = 1, limit = 25 } = req.query;
    let where = '';
    let params = [];
    if (status) { where = 'WHERE o.order_status=?'; params.push(status); }
    const offset = (parseInt(page)-1)*parseInt(limit);

    const [orders] = await db.query(
      `SELECT o.*, CONCAT(u.first_name,' ',u.last_name) AS customer_name, u.email AS customer_email
       FROM orders o JOIN users u ON o.user_id=u.id
       ${where} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );
    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM orders o ${where}`, params
    );

    for (const o of orders) {
      const [items] = await db.query('SELECT * FROM order_items WHERE order_id=?', [o.id]);
      o.items = items;
    }

    res.json({ success: true, orders, total });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch orders' });
  }
});

// ─── ADMIN: PUT /api/orders/admin/:id/status ──
router.put('/admin/:id/status', authenticate, requireAdmin, async (req, res) => {
  try {
    const { order_status, payment_status, note } = req.body;
    const [old] = await db.query('SELECT order_status FROM orders WHERE id=?', [req.params.id]);
    if (!old.length) return res.status(404).json({ success: false, message: 'Order not found' });

    const updates = [];
    const vals    = [];
    if (order_status)   { updates.push('order_status=?');   vals.push(order_status); }
    if (payment_status) { updates.push('payment_status=?'); vals.push(payment_status); }
    if (!updates.length) return res.status(400).json({ success: false, message: 'No fields to update' });

    vals.push(req.params.id);
    await db.query(`UPDATE orders SET ${updates.join(',')} WHERE id=?`, vals);

    if (order_status) {
      await db.query(
        'INSERT INTO order_status_log (order_id,old_status,new_status,changed_by,note) VALUES (?,?,?,?,?)',
        [req.params.id, old[0].order_status, order_status, req.user.id, note||null]
      );
    }

    res.json({ success: true, message: 'Order updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Update failed' });
  }
});

// ─── ADMIN: GET /api/orders/admin/stats ───────
router.get('/admin/stats', authenticate, requireAdmin, async (req, res) => {
  try {
    const [[revenue]]  = await db.query("SELECT COALESCE(SUM(total_amount),0) AS total FROM orders WHERE order_status != 'cancelled'");
    const [[total]]    = await db.query('SELECT COUNT(*) AS total FROM orders');
    const [[pending]]  = await db.query("SELECT COUNT(*) AS total FROM orders WHERE order_status='pending'");
    const [[products]] = await db.query('SELECT COUNT(*) AS total FROM products WHERE is_active=1');
    const [[users]]    = await db.query("SELECT COUNT(*) AS total FROM users WHERE role='user'");
    const [topProducts] = await db.query(
      `SELECT p.name, SUM(oi.quantity) AS sold, SUM(oi.total_price) AS revenue
       FROM order_items oi JOIN products p ON oi.product_id=p.id
       GROUP BY oi.product_id ORDER BY sold DESC LIMIT 5`
    );
    const [recentOrders] = await db.query(
      `SELECT o.order_number, o.total_amount, o.order_status, o.created_at,
              CONCAT(u.first_name,' ',u.last_name) AS customer
       FROM orders o JOIN users u ON o.user_id=u.id ORDER BY o.created_at DESC LIMIT 8`
    );
    res.json({
      success: true,
      stats: {
        revenue:    parseFloat(revenue.total),
        orders:     total.total,
        pending:    pending.total,
        products:   products.total,
        users:      users.total,
      },
      topProducts,
      recentOrders,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch stats' });
  }
});

module.exports = router;
