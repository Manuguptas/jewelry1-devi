// routes/users.js
const express = require('express');
const bcrypt  = require('bcryptjs');
const db      = require('../config/database');
const { authenticate, requireAdmin } = require('../middleware/auth');
const router  = express.Router();

// GET /api/users (admin)
router.get('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { search, page = 1, limit = 20 } = req.query;
    let where = "WHERE role != 'admin'";
    let params = [];
    if (search) {
      where += ' AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }
    const offset = (parseInt(page)-1)*parseInt(limit);
    const [users] = await db.query(
      `SELECT id, first_name, last_name, email, phone, role, is_active, created_at,
              (SELECT COUNT(*) FROM orders WHERE user_id=users.id) AS order_count,
              (SELECT COALESCE(SUM(total_amount),0) FROM orders WHERE user_id=users.id AND order_status!='cancelled') AS total_spent
       FROM users ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM users ${where}`, params);
    res.json({ success: true, users, total });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch users' });
  }
});

// GET /api/users/:id (admin)
router.get('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id,first_name,last_name,email,phone,role,is_active,address,city,state,pincode,created_at FROM users WHERE id=?',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'User not found' });
    const [orders] = await db.query('SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC', [req.params.id]);
    res.json({ success: true, user: rows[0], orders });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch user' });
  }
});

// PUT /api/users/:id — update user details (admin)
router.put('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { first_name, last_name, email, phone, address, city, state, pincode } = req.body;
    if (!first_name || !last_name || !email) {
      return res.status(400).json({ success: false, message: 'Name and email are required' });
    }
    const [existing] = await db.query('SELECT id FROM users WHERE email=? AND id!=?', [email, req.params.id]);
    if (existing.length) return res.status(400).json({ success: false, message: 'Email already in use by another account' });
    await db.query(
      'UPDATE users SET first_name=?, last_name=?, email=?, phone=?, address=?, city=?, state=?, pincode=? WHERE id=?',
      [first_name, last_name, email, phone||null, address||null, city||null, state||null, pincode||null, req.params.id]
    );
    res.json({ success: true, message: 'User updated successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Update failed' });
  }
});

// PUT /api/users/:id/role (admin)
router.put('/:id/role', authenticate, requireAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['admin','user'].includes(role)) return res.status(400).json({ success: false, message: 'Invalid role' });
    await db.query('UPDATE users SET role=? WHERE id=?', [role, req.params.id]);
    res.json({ success: true, message: 'Role updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Update failed' });
  }
});

// PUT /api/users/:id/toggle (admin)
router.put('/:id/toggle', authenticate, requireAdmin, async (req, res) => {
  try {
    await db.query('UPDATE users SET is_active = NOT is_active WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'User status toggled' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Toggle failed' });
  }
});

// DELETE /api/users/:id (admin)
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const userId = req.params.id;
    if (parseInt(userId) === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
    }
    const [rows] = await db.query('SELECT id, role FROM users WHERE id=?', [userId]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'User not found' });
    if (rows[0].role === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot delete admin accounts' });
    }
    await db.query('DELETE FROM cart_items WHERE user_id=?', [userId]);
    await db.query('UPDATE orders SET user_id=NULL WHERE user_id=?', [userId]);
    await db.query('DELETE FROM users WHERE id=?', [userId]);
    res.json({ success: true, message: 'User deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Delete failed' });
  }
});

module.exports = router;
