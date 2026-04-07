// server.js — Aurum Jewelry Shop Backend
require('dotenv').config();

const express   = require('express');
const cors      = require('cors');
const path      = require('path');
const fs        = require('fs');

const app  = express();
const PORT = process.env.PORT || 5000;

// ─── Create upload directory ──────────────────
const uploadDir = path.join(__dirname, 'uploads', 'products');
fs.mkdirSync(uploadDir, { recursive: true });

// ─── Middleware ───────────────────────────────
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || 'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5500',
    'http://127.0.0.1:5500',
  ],
  credentials: true,
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Static files ─────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
// Serve frontend (production)
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ─── API Routes ───────────────────────────────
app.use('/api/auth',     require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart',     require('./routes/cart'));
app.use('/api/orders',   require('./routes/orders'));
app.use('/api/users',    require('./routes/users'));
app.use('/api/payments', require('./routes/payments'));

// ─── Health check ─────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString(), version: '1.0.0' });
});

// ─── Serve frontend for non-API routes ────────
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    const indexPath = path.join(__dirname, '..', 'frontend', 'index.html');
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
    } else {
      res.send(`
        <h2>Aurum Jewelry Backend Running ✅</h2>
        <p>API available at <a href="/api/health">/api/health</a></p>
        <p>Open <code>frontend/index.html</code> in your browser or serve it with Live Server.</p>
      `);
    }
  }
});

// ─── Error handler ────────────────────────────
app.use((err, req, res, next) => {
  console.error('Server error:', err.message);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: 'File too large (max 5MB)' });
  }
  res.status(err.status || 500).json({ success: false, message: err.message || 'Internal server error' });
});

// ─── Start ────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('✦ ─────────────────────────────────── ✦');
  console.log('   AURUM JEWELRY SHOP - Backend Server');
  console.log(`   Running at http://localhost:${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log('✦ ─────────────────────────────────── ✦');
  console.log('');
});

module.exports = app;
