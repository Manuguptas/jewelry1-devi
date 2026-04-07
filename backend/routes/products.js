// routes/products.js
const express  = require('express');
const multer   = require('multer');
const path     = require('path');
const fs       = require('fs');
const { v4: uuidv4 } = require('uuid');
const db       = require('../config/database');
const { authenticate, requireAdmin, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// ─── Multer: disk storage ─────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', 'uploads', 'products');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `prod_${uuidv4()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|webp/;
  if (allowed.test(path.extname(file.originalname).toLowerCase()) && allowed.test(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 8 }, // 5MB per file, max 8 files
});

// ─── Helpers ──────────────────────────────────
function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function attachImages(products) {
  if (!products.length) return products;
  const ids = products.map(p => p.id);
  const [images] = await db.query(
    'SELECT * FROM product_images WHERE product_id IN (?) ORDER BY is_primary DESC, sort_order ASC',
    [ids]
  );
  const imageMap = {};
  images.forEach(img => {
    if (!imageMap[img.product_id]) imageMap[img.product_id] = [];
    imageMap[img.product_id].push(img);
  });
  return products.map(p => ({ ...p, images: imageMap[p.id] || [] }));
}

// ─── GET /api/products ────────────────────────
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { category, search, featured, sort = 'created_at', order = 'DESC', page = 1, limit = 20 } = req.query;

    let where = ['p.is_active = 1'];
    let params = [];

    if (category) { where.push('c.slug = ?'); params.push(category); }
    if (featured === 'true') { where.push('p.is_featured = 1'); }
    if (search) {
      where.push('(p.name LIKE ? OR p.description LIKE ? OR p.metal LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const sortMap = { price_asc:'p.price ASC', price_desc:'p.price DESC', name:'p.name ASC', newest:'p.created_at DESC' };
    const orderBy = sortMap[sort] || 'p.created_at DESC';

    const offset = (parseInt(page) - 1) * parseInt(limit);

    const sql = `
      SELECT p.*, c.name AS category_name, c.slug AS category_slug,
             (SELECT url FROM product_images WHERE product_id=p.id AND is_primary=1 LIMIT 1) AS primary_image
      FROM products p
      JOIN categories c ON p.category_id = c.id
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?`;

    const [rows] = await db.query(sql, [...params, parseInt(limit), offset]);

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM products p JOIN categories c ON p.category_id=c.id WHERE ${where.join(' AND ')}`,
      params
    );

    const products = await attachImages(rows);
    res.json({ success: true, products, total, page: parseInt(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to fetch products' });
  }
});

// ─── GET /api/products/:id ────────────────────
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p JOIN categories c ON p.category_id=c.id
       WHERE p.id=? AND p.is_active=1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product not found' });
    const [images] = await db.query('SELECT * FROM product_images WHERE product_id=? ORDER BY is_primary DESC, sort_order', [req.params.id]);
    const [reviews] = await db.query(
      `SELECT r.*, CONCAT(u.first_name,' ',u.last_name) AS reviewer FROM reviews r
       JOIN users u ON r.user_id=u.id WHERE r.product_id=? AND r.is_approved=1 ORDER BY r.created_at DESC`,
      [req.params.id]
    );
    res.json({ success: true, product: { ...rows[0], images, reviews } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch product' });
  }
});

// ─── POST /api/products (admin) ───────────────
router.post('/', authenticate, requireAdmin, upload.array('images', 8), async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { name, category_id, description, price, mrp, metal, weight_grams, stone, sku, stock_qty, is_featured } = req.body;
    if (!name || !category_id || !price) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Name, category, and price are required' });
    }

    let slug = slugify(name);
    const [slugCheck] = await conn.query('SELECT id FROM products WHERE slug LIKE ?', [`${slug}%`]);
    if (slugCheck.length) slug = `${slug}-${Date.now()}`;

    const [result] = await conn.query(
      `INSERT INTO products (category_id,name,slug,description,price,mrp,metal,weight_grams,stone,sku,stock_qty,is_featured)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [category_id, name, slug, description||'', price, mrp||null, metal||'Gold 22K',
       weight_grams||null, stone||null, sku||null, stock_qty||0, is_featured?1:0]
    );

    const productId = result.insertId;

    // Save uploaded images
    if (req.files && req.files.length) {
      for (let i = 0; i < req.files.length; i++) {
        const f = req.files[i];
        const url = `/uploads/products/${f.filename}`;
        await conn.query(
          'INSERT INTO product_images (product_id, filename, url, is_primary, sort_order) VALUES (?,?,?,?,?)',
          [productId, f.filename, url, i === 0 ? 1 : 0, i]
        );
      }
    }

    await conn.commit();
    res.status(201).json({ success: true, message: 'Product created', id: productId });
  } catch (err) {
    await conn.rollback();
    // Clean up uploaded files on error
    if (req.files) req.files.forEach(f => fs.unlink(f.path, ()=>{}));
    console.error(err);
    res.status(500).json({ success: false, message: err.message || 'Failed to create product' });
  } finally {
    conn.release();
  }
});

// ─── PUT /api/products/:id (admin) ───────────
router.put('/:id', authenticate, requireAdmin, upload.array('images', 8), async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const { name, category_id, description, price, mrp, metal, weight_grams, stone, sku, stock_qty, is_featured, is_active, delete_images } = req.body;

    await conn.query(
      `UPDATE products SET category_id=?,name=?,description=?,price=?,mrp=?,metal=?,weight_grams=?,stone=?,sku=?,stock_qty=?,is_featured=?,is_active=? WHERE id=?`,
      [category_id, name, description||'', price, mrp||null, metal, weight_grams||null, stone||null, sku||null, stock_qty||0, is_featured?1:0, is_active!=='false'?1:0, req.params.id]
    );

    // Delete specific images
    if (delete_images) {
      const toDelete = JSON.parse(delete_images);
      for (const imgId of toDelete) {
        const [imgs] = await conn.query('SELECT filename FROM product_images WHERE id=? AND product_id=?', [imgId, req.params.id]);
        if (imgs.length) {
          fs.unlink(path.join(__dirname,'..','uploads','products',imgs[0].filename), ()=>{});
          await conn.query('DELETE FROM product_images WHERE id=?', [imgId]);
        }
      }
    }

    // Add new images
    if (req.files && req.files.length) {
      const [[{ maxOrder }]] = await conn.query('SELECT COALESCE(MAX(sort_order),0) AS maxOrder FROM product_images WHERE product_id=?', [req.params.id]);
      for (let i = 0; i < req.files.length; i++) {
        const f   = req.files[i];
        const url = `/uploads/products/${f.filename}`;
        await conn.query(
          'INSERT INTO product_images (product_id, filename, url, is_primary, sort_order) VALUES (?,?,?,?,?)',
          [req.params.id, f.filename, url, 0, maxOrder + i + 1]
        );
      }
    }

    await conn.commit();
    res.json({ success: true, message: 'Product updated' });
  } catch (err) {
    await conn.rollback();
    if (req.files) req.files.forEach(f => fs.unlink(f.path, ()=>{}));
    res.status(500).json({ success: false, message: 'Failed to update product' });
  } finally {
    conn.release();
  }
});

// ─── DELETE /api/products/:id (admin) ─────────
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const [imgs] = await db.query('SELECT filename FROM product_images WHERE product_id=?', [req.params.id]);
    imgs.forEach(img => fs.unlink(path.join(__dirname,'..','uploads','products',img.filename), ()=>{}));
    await db.query('UPDATE products SET is_active=0 WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Product deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete product' });
  }
});

// ─── GET /api/products/admin/all (admin) ──────
router.get('/admin/all', authenticate, requireAdmin, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON p.category_id=c.id ORDER BY p.created_at DESC`
    );
    const products = await attachImages(rows);
    res.json({ success: true, products });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch products' });
  }
});

// ─── GET /api/products/categories/all ─────────
router.get('/categories/all', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM categories ORDER BY sort_order');
    res.json({ success: true, categories: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch categories' });
  }
});

module.exports = router;
