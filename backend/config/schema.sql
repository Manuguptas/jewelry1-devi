-- =============================================
-- AURUM JEWELRY SHOP - COMPLETE DATABASE SCHEMA
-- Run this file to initialize the database
-- mysql -u root -p < schema.sql
-- =============================================

CREATE DATABASE IF NOT EXISTS aurum_jewelry
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE aurum_jewelry;

-- ─────────────────────────────────────────────
-- TABLE: users
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  first_name    VARCHAR(80)  NOT NULL,
  last_name     VARCHAR(80)  NOT NULL,
  email         VARCHAR(191) NOT NULL UNIQUE,
  phone         VARCHAR(20),
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','user') DEFAULT 'user',
  avatar        VARCHAR(255),
  address       TEXT,
  city          VARCHAR(100),
  state         VARCHAR(100),
  pincode       VARCHAR(10),
  is_active     TINYINT(1)   DEFAULT 1,
  created_at    DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email),
  INDEX idx_role  (role)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: categories
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS categories (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL UNIQUE,
  slug       VARCHAR(110) NOT NULL UNIQUE,
  icon       VARCHAR(10)  DEFAULT '💎',
  sort_order INT          DEFAULT 0,
  created_at DATETIME     DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: products
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  category_id  INT          NOT NULL,
  name         VARCHAR(200) NOT NULL,
  slug         VARCHAR(220) NOT NULL UNIQUE,
  description  TEXT,
  price        DECIMAL(12,2) NOT NULL,
  mrp          DECIMAL(12,2),
  metal        ENUM('Gold 22K','Gold 18K','Silver 925','Platinum','Rose Gold','Other') DEFAULT 'Gold 22K',
  weight_grams DECIMAL(8,2),
  stone        VARCHAR(100),
  sku          VARCHAR(50)  UNIQUE,
  stock_qty    INT          DEFAULT 0,
  is_featured  TINYINT(1)   DEFAULT 0,
  is_active    TINYINT(1)   DEFAULT 1,
  created_at   DATETIME     DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  INDEX idx_category (category_id),
  INDEX idx_active   (is_active),
  INDEX idx_featured (is_featured),
  FULLTEXT idx_search (name, description)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: product_images
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS product_images (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT          NOT NULL,
  filename   VARCHAR(255) NOT NULL,
  url        VARCHAR(500) NOT NULL,
  is_primary TINYINT(1)   DEFAULT 0,
  sort_order INT          DEFAULT 0,
  created_at DATETIME     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  INDEX idx_product (product_id)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: cart (persistent server-side cart)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cart (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  product_id INT NOT NULL,
  quantity   INT DEFAULT 1,
  added_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_cart_item (user_id, product_id),
  FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: orders
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  order_number    VARCHAR(30)   NOT NULL UNIQUE,
  user_id         INT           NOT NULL,
  subtotal        DECIMAL(12,2) NOT NULL,
  shipping_charge DECIMAL(10,2) DEFAULT 0,
  tax_amount      DECIMAL(10,2) DEFAULT 0,
  discount_amount DECIMAL(10,2) DEFAULT 0,
  total_amount    DECIMAL(12,2) NOT NULL,
  payment_method  ENUM('upi','card','netbanking','cod') NOT NULL,
  payment_status  ENUM('pending','paid','failed','refunded') DEFAULT 'pending',
  payment_ref     VARCHAR(100),
  order_status    ENUM('pending','confirmed','processing','shipped','delivered','cancelled','returned') DEFAULT 'pending',
  shipping_name   VARCHAR(160),
  shipping_phone  VARCHAR(20),
  shipping_address TEXT,
  shipping_city   VARCHAR(100),
  shipping_state  VARCHAR(100),
  shipping_pincode VARCHAR(10),
  notes           TEXT,
  created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_user        (user_id),
  INDEX idx_status      (order_status),
  INDEX idx_created     (created_at)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: order_items
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_items (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  order_id     INT           NOT NULL,
  product_id   INT           NOT NULL,
  product_name VARCHAR(200)  NOT NULL,
  quantity     INT           NOT NULL DEFAULT 1,
  unit_price   DECIMAL(12,2) NOT NULL,
  total_price  DECIMAL(12,2) NOT NULL,
  FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  INDEX idx_order   (order_id),
  INDEX idx_product (product_id)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: order_status_log (audit trail)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_status_log (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  order_id   INT         NOT NULL,
  old_status VARCHAR(30),
  new_status VARCHAR(30) NOT NULL,
  changed_by INT,
  note       TEXT,
  changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: wishlists
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wishlists (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  product_id INT NOT NULL,
  added_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_wishlist (user_id, product_id),
  FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- TABLE: reviews
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT        NOT NULL,
  user_id    INT        NOT NULL,
  rating     TINYINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title      VARCHAR(200),
  body       TEXT,
  is_approved TINYINT(1) DEFAULT 1,
  created_at DATETIME   DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_review (product_id, user_id),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────
-- SEED: Categories
-- ─────────────────────────────────────────────
INSERT IGNORE INTO categories (name, slug, icon, sort_order) VALUES
  ('Rings',     'rings',     '💍', 1),
  ('Necklaces', 'necklaces', '📿', 2),
  ('Earrings',  'earrings',  '✨', 3),
  ('Bangles',   'bangles',   '🔮', 4),
  ('Bracelets', 'bracelets', '⛓️',  5),
  ('Pendants',  'pendants',  '🌙', 6),
  ('Sets',      'sets',      '👑', 7);

-- ─────────────────────────────────────────────
-- SEED: Admin user  (password: admin123)
-- ─────────────────────────────────────────────
INSERT IGNORE INTO users (first_name, last_name, email, phone, password_hash, role) VALUES
  ('Admin', 'Aurum', 'admin@aurum.com', '+91 98765 00001',
   '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', -- admin123
   'admin'),
  ('Demo', 'Customer', 'user@aurum.com', '+91 98765 00002',
   '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', -- admin123
   'user');

-- ─────────────────────────────────────────────
-- SEED: Products
-- ─────────────────────────────────────────────
INSERT IGNORE INTO products (category_id, name, slug, description, price, mrp, metal, weight_grams, stone, sku, stock_qty, is_featured) VALUES
  (1, 'Solitaire Diamond Ring',       'solitaire-diamond-ring',    'Classic solitaire with 0.50ct VS1 diamond, six-prong setting in 18K gold.',  85000, 92000,  'Gold 18K',   4.2,  'Diamond',  'RNG-001', 5,  1),
  (1, 'Floral Gold Ring',             'floral-gold-ring',          'Intricate floral motif handcrafted in hallmarked 22K gold.',                  22000, 25000,  'Gold 22K',   5.8,  NULL,       'RNG-002', 12, 0),
  (1, 'Platinum Band',                'platinum-band',             'Minimalist 4mm comfort-fit platinum wedding band, hypoallergenic.',           38000, 40000,  'Platinum',   6.0,  NULL,       'RNG-003', 8,  0),
  (2, 'Kundan Choker Necklace',       'kundan-choker-necklace',    'Handcrafted Kundan choker with meenakari back, includes matching earrings.',  48000, 55000,  'Gold 22K',   38.0, 'Kundan',   'NCK-001', 6,  1),
  (2, 'Diamond Tennis Necklace',      'diamond-tennis-necklace',   '18-inch tennis necklace with 2.0ct total weight brilliant-cut diamonds.',    180000, 210000, 'Gold 18K',   14.5, 'Diamond',  'NCK-002', 3,  1),
  (2, 'Silver Oxidised Necklace',     'silver-oxidised-necklace',  'Tribal motif oxidised sterling silver necklace with turquoise accents.',      3800,  4500,   'Silver 925', 42.0, 'Turquoise','NCK-003', 18, 0),
  (3, 'Diamond Stud Earrings',        'diamond-stud-earrings',     'Pair of 0.25ct brilliant-cut diamond studs in 4-prong 18K yellow gold.',     18500, 22000,  'Gold 18K',   2.1,  'Diamond',  'EAR-001', 14, 1),
  (3, 'Jhumka Earrings 22K',         'jhumka-earrings-22k',       'Traditional gold jhumkas with delicate filigree work and hanging pearl drops.',12000, 14000,  'Gold 22K',   8.5,  'Pearl',    'EAR-002', 10, 0),
  (3, 'Rose Gold Hoops',              'rose-gold-hoops',           '30mm polished rose gold hoop earrings, lightweight everyday wear.',           9500,  11000,  'Rose Gold',  3.2,  NULL,       'EAR-003', 20, 0),
  (4, 'Gold Bangles Set of 4',        'gold-bangles-set-4',        'Set of 4 plain gold bangles in 22K BIS hallmarked gold, 2.8 size.',          55000, 60000,  'Gold 22K',   35.0, NULL,       'BNG-001', 6,  1),
  (4, 'Lac Bangles Set',              'lac-bangles-set',           'Colourful lac work bangles with gold plating, set of 6.',                     1200,  1800,   'Other',      20.0, NULL,       'BNG-002', 30, 0),
  (5, 'Diamond Tennis Bracelet',      'diamond-tennis-bracelet',   '7-inch tennis bracelet with 1.5ct total weight channel-set diamonds.',       95000, 110000, 'Gold 18K',   8.5,  'Diamond',  'BRC-001', 4,  1),
  (5, 'Silver Charm Bracelet',        'silver-charm-bracelet',     'Sterling silver bracelet with 5 interchangeable charms, lobster clasp.',      3200,  3900,   'Silver 925', 12.0, NULL,       'BRC-002', 22, 0),
  (6, 'Emerald Drop Pendant',         'emerald-drop-pendant',      'Pear-shaped natural emerald (0.8ct) pendant in 18K yellow gold with chain.', 14500, 17000,  'Gold 18K',   3.8,  'Emerald',  'PND-001', 8,  0),
  (6, 'Om Gold Pendant',              'om-gold-pendant',           'Auspicious Om pendant in 22K gold with antique finish, 15mm size.',           5500,  6500,   'Gold 22K',   2.5,  NULL,       'PND-002', 15, 0),
  (7, 'Bridal Jewellery Set',         'bridal-jewellery-set',      'Complete bridal set: necklace, earrings, maangtikka, and bangles in 22K gold.',250000,290000,'Gold 22K',  140.0, 'Kundan',   'SET-001', 2,  1),
  (7, 'Daily Wear Silver Set',        'daily-wear-silver-set',     'Elegant silver set with necklace and earrings, rhodium finish.',               4500,  5500,   'Silver 925', 28.0, NULL,       'SET-002', 12, 0);
