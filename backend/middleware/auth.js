// middleware/auth.js
const jwt = require('jsonwebtoken');
const db  = require('../config/database');

/**
 * Verify JWT token from Authorization header or cookie
 */
const authenticate = async (req, res, next) => {
  try {
    // 1. Check Authorization header (Bearer token)
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
    // 2. Fallback: check cookie
    if (!token && req.cookies && req.cookies.aurum_token) {
      token = req.cookies.aurum_token;
    }

    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    // 3. Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'aurum_secret');

    // 4. Fetch fresh user from DB
    const [rows] = await db.query(
      'SELECT id, first_name, last_name, email, role, is_active FROM users WHERE id = ?',
      [decoded.id]
    );

    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({ success: false, message: 'User not found or deactivated' });
    }

    req.user = rows[0];
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Session expired. Please login again.' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
};

/**
 * Require admin role
 */
const requireAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  return res.status(403).json({ success: false, message: 'Admin access required' });
};

/**
 * Optional auth — attach user if token exists, but don't block
 */
const optionalAuth = async (req, res, next) => {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) token = authHeader.split(' ')[1];
    if (!token && req.cookies && req.cookies.aurum_token) token = req.cookies.aurum_token;
    if (!token) return next();

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'aurum_secret');
    const [rows] = await db.query(
      'SELECT id, first_name, last_name, email, role FROM users WHERE id = ? AND is_active = 1',
      [decoded.id]
    );
    if (rows.length) req.user = rows[0];
  } catch (_) { /* ignore */ }
  next();
};

module.exports = { authenticate, requireAdmin, optionalAuth };
