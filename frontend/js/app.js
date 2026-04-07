// js/app.js — Aurum Jewelry Shop (Enhanced Edition)

const App = {
  currentPage: null,
  cartOpen: false,
  serverCart: [],

  async init() {
    this.setupRouter();
    this.updateNavState();
    this.updateCartBadge();
    if (Auth.isLoggedIn()) await this.syncCart();
    this.route();
    window.addEventListener('hashchange', () => this.route());
  },

  setupRouter() {},

  route() {
    const hash = location.hash || '#shop';
    const [page, ...rest] = hash.slice(1).split('/');
    const id = rest[0];
    document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    switch (page) {
      case 'shop': case '': Pages.shop(id); break;
      case 'product':      Pages.productDetail(id); break;
      case 'cart':         Pages.cart(); break;
      case 'checkout':     Pages.checkout(); break;
      case 'orders':       Pages.orders(id); break;
      case 'profile':      Pages.profile(); break;
      case 'login':        Pages.auth('login'); break;
      case 'register':     Pages.auth('register'); break;
      case 'admin':        Pages.admin(id || 'dashboard'); break;
      default:             Pages.shop(); break;
    }
  },

  updateNavState() {
    const user = Auth.getUser();
    const loginBtn  = document.getElementById('navLogin');
    const userMenu  = document.getElementById('navUserMenu');
    const adminLink = document.getElementById('navAdmin');
    const userName  = document.getElementById('navUserName');
    if (user) {
      loginBtn  && (loginBtn.style.display  = 'none');
      userMenu  && (userMenu.style.display  = 'flex');
      adminLink && (adminLink.style.display = Auth.isAdmin() ? 'block' : 'none');
      userName  && (userName.textContent    = user.first_name);
    } else {
      loginBtn  && (loginBtn.style.display  = 'block');
      userMenu  && (userMenu.style.display  = 'none');
      adminLink && (adminLink.style.display = 'none');
    }
  },

  async syncCart() {
    try {
      if (!Auth.isLoggedIn()) return;
      const data = await CartAPI.get();
      this.serverCart = data.items || [];
      this.updateCartBadge();
    } catch (_) {}
  },

  updateCartBadge() {
    let count = 0;
    if (Auth.isLoggedIn()) {
      count = this.serverCart.reduce((s,i) => s + i.quantity, 0);
    } else {
      count = LocalCart.count();
    }
    document.querySelectorAll('.cart-badge').forEach(b => {
      b.textContent = count;
      b.style.display = count > 0 ? 'flex' : 'none';
    });
  },

  navigate(hash) { location.hash = hash; },

  showToast(msg, type = 'info', duration = 3200) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    const icons = { success:'✓', error:'✕', info:'ℹ', warning:'⚠' };
    el.innerHTML = `<span class="toast-icon">${icons[type]||'ℹ'}</span><span>${msg}</span>`;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, duration);
  },

  confirm(msg) { return window.confirm(msg); },

  async logout() {
    Auth.logout();
    this.serverCart = [];
    this.updateNavState();
    this.updateCartBadge();
    this.showToast('Signed out successfully', 'info');
    this.navigate('#shop');
  },
};

// ─── Page Controllers ──────────────────────────
const Pages = {

  async shop(category = '') {
    showSection('section-shop');
    const container  = document.getElementById('shopProductGrid');
    const filterBtns = document.getElementById('categoryFilters');
    container.innerHTML = '<div class="loading-grid">' + Array(6).fill('<div class="skeleton-card"></div>').join('') + '</div>';
    try {
      const catData = await ProductsAPI.categories();
      filterBtns.innerHTML = `
        <button class="filter-btn ${!category?'active':''}" onclick="Pages.shop('')">All</button>
        ${catData.categories.map(c=>`
          <button class="filter-btn ${category===c.slug?'active':''}" onclick="Pages.shop('${c.slug}')">
            ${c.icon} ${c.name}
          </button>`).join('')}`;

      const params = {};
      if (category) params.category = category;
      const data = await ProductsAPI.getAll(params);

      if (!data.products.length) {
        container.innerHTML = '<div class="empty-state">No products found in this category.</div>';
        return;
      }

      container.innerHTML = data.products.map(p => `
        <div class="shop-card" onclick="App.navigate('#product/${p.id}')">
          <div class="shop-card-img">
            ${p.primary_image || (p.images && p.images[0]?.url)
              ? `<img src="http://localhost:5000${p.primary_image || p.images[0].url}" alt="${p.name}" loading="lazy">`
              : `<div class="no-img-placeholder">💎</div>`}
            ${p.is_featured ? '<span class="featured-badge">Featured</span>' : ''}
          </div>
          <div class="shop-card-body">
            <div class="shop-card-meta">${p.category_name} · ${p.metal}</div>
            <h3 class="shop-card-name">${p.name}</h3>
          </div>
          <div class="shop-card-footer">
            <div>
              <div class="shop-card-price">₹${Number(p.price).toLocaleString('en-IN')}</div>
              ${p.mrp && p.mrp > p.price ? `<div class="shop-card-mrp">₹${Number(p.mrp).toLocaleString('en-IN')}</div>` : ''}
            </div>
            <button class="btn-add-cart" onclick="event.stopPropagation(); Actions.addToCart(${p.id}, '${p.name}', ${p.price}, '${p.primary_image||''}')">
              Add to Cart
            </button>
          </div>
        </div>`).join('');
    } catch (err) {
      container.innerHTML = `<div class="error-state">Failed to load products. <button onclick="Pages.shop('${category}')">Retry</button></div>`;
    }
  },

  async productDetail(id) {
    showSection('section-product');
    const container = document.getElementById('productDetailContainer');
    container.innerHTML = '<div class="loading-spinner">Loading…</div>';
    try {
      const data = await ProductsAPI.getById(id);
      const p    = data.product;
      const imgs = p.images || [];
      const primaryImg = imgs.find(i => i.is_primary) || imgs[0];

      container.innerHTML = `
        <div class="product-detail-grid">
          <div class="product-images">
            <div class="product-main-img" id="mainImg">
              ${primaryImg
                ? `<img src="http://localhost:5000${primaryImg.url}" alt="${p.name}" id="mainImgEl">`
                : `<div class="no-img-placeholder large">💎</div>`}
            </div>
            ${imgs.length > 1 ? `
            <div class="product-thumbs">
              ${imgs.map((img,i) => `
                <div class="thumb ${i===0?'active':''}" onclick="setMainImg('http://localhost:5000${img.url}', this)">
                  <img src="http://localhost:5000${img.url}" alt="">
                </div>`).join('')}
            </div>` : ''}
          </div>
          <div class="product-info">
            <div class="product-breadcrumb">
              <a href="#shop">Shop</a> › <a href="#shop/${p.category_slug}">${p.category_name}</a>
            </div>
            <h1 class="product-title">${p.name}</h1>
            <div class="product-price-row">
              <span class="product-price">₹${Number(p.price).toLocaleString('en-IN')}</span>
              ${p.mrp > p.price ? `
                <span class="product-mrp">₹${Number(p.mrp).toLocaleString('en-IN')}</span>
                <span class="product-discount">${Math.round((1-p.price/p.mrp)*100)}% off</span>
              ` : ''}
            </div>
            <div class="product-specs">
              <div class="spec-row"><span>Metal</span><span>${p.metal}</span></div>
              <div class="spec-row"><span>Weight</span><span>${p.weight_grams || '—'} g</span></div>
              ${p.stone ? `<div class="spec-row"><span>Stone</span><span>${p.stone}</span></div>` : ''}
              <div class="spec-row"><span>SKU</span><span>${p.sku || '—'}</span></div>
              <div class="spec-row"><span>Availability</span><span class="${p.stock_qty > 0 ? 'in-stock':'out-stock'}">${p.stock_qty > 0 ? `In Stock (${p.stock_qty})` : 'Out of Stock'}</span></div>
            </div>
            <p class="product-description">${p.description || ''}</p>
            <div class="product-actions">
              <div class="qty-selector">
                <button onclick="document.getElementById('detailQty').stepDown()">−</button>
                <input type="number" id="detailQty" value="1" min="1" max="${p.stock_qty}">
                <button onclick="document.getElementById('detailQty').stepUp()">+</button>
              </div>
              <button class="btn-gold" ${p.stock_qty < 1 ? 'disabled' : ''} onclick="Actions.addToCartQty(${p.id}, '${p.name}', ${p.price}, '${primaryImg?.url||''}')">
                ${p.stock_qty > 0 ? 'Add to Cart' : 'Out of Stock'}
              </button>
            </div>
            <div class="product-badges">
              <span>🔒 BIS Hallmarked</span>
              <span>📦 Free shipping above ₹10,000</span>
              <span>↩️ 7-day return policy</span>
            </div>
          </div>
        </div>
        ${p.reviews && p.reviews.length ? `
        <div class="reviews-section">
          <h3>Customer Reviews</h3>
          <div class="reviews-list">
            ${p.reviews.map(r => `
              <div class="review-card">
                <div class="review-header">
                  <span class="review-author">${r.reviewer}</span>
                  <span class="review-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</span>
                  <span class="review-date">${new Date(r.created_at).toLocaleDateString('en-IN')}</span>
                </div>
                ${r.title ? `<div class="review-title">${r.title}</div>` : ''}
                <div class="review-body">${r.body}</div>
              </div>`).join('')}
          </div>
        </div>` : ''}`;
    } catch (err) {
      container.innerHTML = `<div class="error-state">Product not found. <a href="#shop">Back to shop</a></div>`;
    }
  },

  async cart() {
    showSection('section-cart');
    const container = document.getElementById('cartContainer');
    container.innerHTML = '<div class="loading-spinner">Loading cart…</div>';
    try {
      let items = [];
      if (Auth.isLoggedIn()) {
        const data = await CartAPI.get();
        items = data.items || [];
        App.serverCart = items;
      } else {
        items = LocalCart.get().map(i => ({ id:null, product_id:i.product_id, name:i.name, price:i.price, quantity:i.quantity, image:i.image }));
      }

      if (!items.length) {
        container.innerHTML = `
          <div class="empty-cart">
            <div class="empty-cart-icon">🛒</div>
            <h3>Your cart is empty</h3>
            <p>Add some jewelry to get started</p>
            <a href="#shop" class="btn-gold">Browse Collection</a>
          </div>`;
        App.updateCartBadge();
        return;
      }

      const subtotal = items.reduce((s,i) => s + (i.price * i.quantity), 0);
      const shipping = subtotal >= 10000 ? 0 : 299;
      const tax      = Math.round(subtotal * 0.03);
      const total    = subtotal + shipping + tax;

      container.innerHTML = `
        <div class="cart-layout">
          <div class="cart-items" id="cartItemsList">
            ${items.map(item => `
              <div class="cart-row" id="cartRow-${item.product_id}">
                <div class="cart-item-img">
                  ${item.image
                    ? `<img src="${item.image.startsWith('http') ? item.image : 'http://localhost:5000'+item.image}" alt="${item.name}">`
                    : '<span>💎</span>'}
                </div>
                <div class="cart-item-details">
                  <h4>${item.name}</h4>
                  <div class="cart-item-price">₹${Number(item.price).toLocaleString('en-IN')} each</div>
                </div>
                <div class="cart-item-controls">
                  <div class="qty-ctrl">
                    <button onclick="Actions.cartQty(${item.id}, ${item.product_id}, ${item.quantity - 1})">−</button>
                    <span>${item.quantity}</span>
                    <button onclick="Actions.cartQty(${item.id}, ${item.product_id}, ${item.quantity + 1})">+</button>
                  </div>
                  <div class="cart-item-subtotal">₹${Number(item.price * item.quantity).toLocaleString('en-IN')}</div>
                  <button class="btn-remove" onclick="Actions.removeFromCart(${item.id}, ${item.product_id})">✕</button>
                </div>
              </div>`).join('')}
          </div>
          <div class="cart-summary-box">
            <h3>Order Summary</h3>
            <div class="summary-line"><span>Subtotal (${items.length} items)</span><span>₹${subtotal.toLocaleString('en-IN')}</span></div>
            <div class="summary-line"><span>Shipping</span><span>${shipping === 0 ? '<span class="free-tag">FREE</span>' : '₹'+shipping}</span></div>
            <div class="summary-line"><span>GST (3%)</span><span>₹${tax.toLocaleString('en-IN')}</span></div>
            <div class="summary-divider"></div>
            <div class="summary-line total"><span>Total</span><span>₹${total.toLocaleString('en-IN')}</span></div>
            ${Auth.isLoggedIn()
              ? `<a href="#checkout" class="btn-gold full-width" style="margin-top:1rem;">Proceed to Checkout</a>`
              : `<a href="#login" class="btn-gold full-width" style="margin-top:1rem;">Login to Checkout</a>`}
            <a href="#shop" class="btn-outline full-width" style="margin-top:0.6rem;">Continue Shopping</a>
          </div>
        </div>`;
      App.updateCartBadge();
    } catch (err) {
      container.innerHTML = `<div class="error-state">Failed to load cart. <button onclick="Pages.cart()">Retry</button></div>`;
    }
  },

  async checkout() {
    if (!Auth.isLoggedIn()) { App.navigate('#login'); return; }
    showSection('section-checkout');
    const container = document.getElementById('checkoutContainer');
    try {
      const cartData = await CartAPI.get();
      const items    = cartData.items || [];

      if (!items.length) {
        container.innerHTML = `<div class="empty-cart"><h3>Your cart is empty</h3><a href="#shop" class="btn-gold">Shop Now</a></div>`;
        return;
      }

      const user     = Auth.getUser();
      const subtotal = items.reduce((s,i) => s + (i.price * i.quantity), 0);
      const shipping = subtotal >= 10000 ? 0 : 299;
      const tax      = Math.round(subtotal * 0.03);
      const total    = subtotal + shipping + tax;

      container.innerHTML = `
        <div class="checkout-layout">
          <div class="checkout-left">
            <div class="checkout-card">
              <h3>📍 Delivery Address</h3>
              <div class="form-row2">
                <div class="form-group"><label>Full Name</label><input type="text" id="cName" value="${user.first_name} ${user.last_name||''}"></div>
                <div class="form-group"><label>Phone</label><input type="text" id="cPhone" value="${user.phone||''}"></div>
              </div>
              <div class="form-group"><label>Address</label><input type="text" id="cAddress" value="${user.address||''}" placeholder="House/Flat No, Street Name"></div>
              <div class="form-row2">
                <div class="form-group"><label>City</label><input type="text" id="cCity" value="${user.city||''}"></div>
                <div class="form-group"><label>State</label><input type="text" id="cState" value="${user.state||''}"></div>
                <div class="form-group"><label>PIN Code</label><input type="text" id="cPin" value="${user.pincode||''}" maxlength="6"></div>
              </div>
            </div>

            <div class="checkout-card">
              <h3>💳 Payment Method</h3>
              <div class="payment-grid">
                <label class="payment-option selected" id="pm-upi">
                  <input type="radio" name="payment" value="upi" checked onchange="switchPayment('upi')">
                  <span class="pm-icon">📱</span><span>UPI</span>
                </label>
                <label class="payment-option" id="pm-card">
                  <input type="radio" name="payment" value="card" onchange="switchPayment('card')">
                  <span class="pm-icon">💳</span><span>Card</span>
                </label>
                <label class="payment-option" id="pm-netbanking">
                  <input type="radio" name="payment" value="netbanking" onchange="switchPayment('netbanking')">
                  <span class="pm-icon">🏦</span><span>Net Banking</span>
                </label>
                <label class="payment-option" id="pm-cod">
                  <input type="radio" name="payment" value="cod" onchange="switchPayment('cod')">
                  <span class="pm-icon">💵</span><span>Cash on Delivery</span>
                </label>
              </div>

              <div id="upiFields" class="payment-fields">
                <div class="form-group"><label>UPI ID</label><input type="text" id="upiId" placeholder="yourname@upi"></div>
                <div class="upi-apps">
                  ${['GPay','PhonePe','Paytm','BHIM'].map(a=>`<button type="button" class="upi-app-btn" onclick="document.getElementById('upiId').value='user@${a.toLowerCase()}'">${a}</button>`).join('')}
                </div>
              </div>
              <div id="cardFields" class="payment-fields" style="display:none">
                <div class="form-group"><label>Card Number</label><input type="text" id="cardNum" placeholder="1234 5678 9012 3456" maxlength="19" oninput="fmtCard(this)"></div>
                <div class="form-row2">
                  <div class="form-group"><label>Expiry</label><input type="text" placeholder="MM/YY" maxlength="5" oninput="fmtExpiry(this)"></div>
                  <div class="form-group"><label>CVV</label><input type="password" placeholder="•••" maxlength="3"></div>
                </div>
                <div class="form-group"><label>Name on Card</label><input type="text" placeholder="PRIYA SHARMA"></div>
              </div>
              <div id="nbFields" class="payment-fields" style="display:none">
                <div class="form-group"><label>Select Bank</label>
                  <select><option>State Bank of India</option><option>HDFC Bank</option><option>ICICI Bank</option><option>Axis Bank</option><option>Kotak Mahindra Bank</option><option>Punjab National Bank</option></select>
                </div>
              </div>

              <!-- Razorpay / Payment Gateway Section -->
              <div class="payment-separator">or pay securely via</div>
              <div class="payment-note">
                🔒 <strong>Razorpay Integration</strong> — To enable live payments, add your Razorpay Key ID in <code>js/api.js</code> and load the Razorpay SDK. Orders placed here are saved to your database regardless of payment gateway status.
              </div>
              <button class="razorpay-btn" onclick="Actions.initiateRazorpay(${total})" id="razorpayBtn">
                <span>⚡</span> Pay ₹${total.toLocaleString('en-IN')} via Razorpay
              </button>
            </div>
          </div>

          <div class="checkout-right">
            <div class="checkout-card">
              <h3>📦 Order Summary</h3>
              <div class="checkout-items">
                ${items.map(i=>`
                  <div class="co-item">
                    <div class="co-item-img">${i.image?`<img src="http://localhost:5000${i.image}">`:'💎'}</div>
                    <div class="co-item-info"><div>${i.name}</div><small>Qty: ${i.quantity}</small></div>
                    <div class="co-item-price">₹${Number(i.price*i.quantity).toLocaleString('en-IN')}</div>
                  </div>`).join('')}
              </div>
              <div class="summary-lines">
                <div class="summary-line"><span>Subtotal</span><span>₹${subtotal.toLocaleString('en-IN')}</span></div>
                <div class="summary-line"><span>Shipping</span><span>${shipping===0?'FREE':'₹'+shipping}</span></div>
                <div class="summary-line"><span>GST (3%)</span><span>₹${tax.toLocaleString('en-IN')}</span></div>
                <div class="summary-divider"></div>
                <div class="summary-line total"><span>Total Payable</span><span>₹${total.toLocaleString('en-IN')}</span></div>
              </div>
              <button class="btn-gold full-width" style="margin-top:1rem;" onclick="Actions.placeOrder()">
                Place Order — ₹${total.toLocaleString('en-IN')}
              </button>
              <div class="security-note">🔒 256-bit SSL Secured · BIS Certified Products</div>
            </div>
          </div>
        </div>`;
    } catch (err) {
      container.innerHTML = `<div class="error-state">Failed to load checkout. <button onclick="Pages.checkout()">Retry</button></div>`;
    }
  },

  async orders(id) {
    if (!Auth.isLoggedIn()) { App.navigate('#login'); return; }
    showSection('section-orders');
    const container = document.getElementById('ordersContainer');
    container.innerHTML = '<div class="loading-spinner">Loading orders…</div>';
    try {
      if (id) {
        const data = await OrdersAPI.getById(id);
        const o    = data.order;
        container.innerHTML = `
          <div class="order-detail">
            <div class="order-detail-header">
              <button onclick="App.navigate('#orders')" class="btn-back">← All Orders</button>
              <h2>${o.order_number}</h2>
              <span class="status-chip ${o.order_status}">${o.order_status}</span>
            </div>
            <div class="order-detail-grid">
              <div>
                <div class="info-card">
                  <h4>Items Ordered</h4>
                  ${o.items.map(i=>`
                    <div class="order-item-row">
                      <span>${i.product_name}</span><span>× ${i.quantity}</span>
                      <span>₹${Number(i.total_price).toLocaleString('en-IN')}</span>
                    </div>`).join('')}
                </div>
                <div class="info-card">
                  <h4>Shipping Address</h4>
                  <p>${o.shipping_name}<br>${o.shipping_address}<br>${o.shipping_city}, ${o.shipping_state} – ${o.shipping_pincode}</p>
                  <p>📞 ${o.shipping_phone}</p>
                </div>
              </div>
              <div class="info-card">
                <h4>Payment & Summary</h4>
                <div class="summary-line"><span>Method</span><span>${o.payment_method.toUpperCase()}</span></div>
                <div class="summary-line"><span>Status</span><span class="status-chip ${o.payment_status}">${o.payment_status}</span></div>
                <div class="summary-divider"></div>
                <div class="summary-line"><span>Subtotal</span><span>₹${Number(o.subtotal).toLocaleString('en-IN')}</span></div>
                <div class="summary-line"><span>Shipping</span><span>₹${Number(o.shipping_charge).toLocaleString('en-IN')}</span></div>
                <div class="summary-line"><span>Tax</span><span>₹${Number(o.tax_amount).toLocaleString('en-IN')}</span></div>
                <div class="summary-line total"><span>Total</span><span>₹${Number(o.total_amount).toLocaleString('en-IN')}</span></div>
                <div class="summary-line" style="margin-top:1rem"><span>Placed</span><span>${new Date(o.created_at).toLocaleString('en-IN')}</span></div>
              </div>
            </div>
          </div>`;
        return;
      }

      const data   = await OrdersAPI.my();
      const orders = data.orders || [];
      if (!orders.length) {
        container.innerHTML = `<div class="empty-cart"><h3>No orders yet</h3><a href="#shop" class="btn-gold">Start Shopping</a></div>`;
        return;
      }
      container.innerHTML = `
        <h2 class="section-title">My Orders</h2>
        <div class="orders-list">
          ${orders.map(o=>`
            <div class="order-card" onclick="App.navigate('#orders/${o.id}')">
              <div class="order-card-header">
                <span class="order-num">${o.order_number}</span>
                <span class="status-chip ${o.order_status}">${o.order_status}</span>
              </div>
              <div class="order-card-body">
                <span>${o.items.length} item(s)</span>
                <span class="order-total">₹${Number(o.total_amount).toLocaleString('en-IN')}</span>
                <span class="order-date">${new Date(o.created_at).toLocaleDateString('en-IN')}</span>
              </div>
            </div>`).join('')}
        </div>`;
    } catch (err) {
      container.innerHTML = `<div class="error-state">Failed to load orders.</div>`;
    }
  },

  async profile() {
    if (!Auth.isLoggedIn()) { App.navigate('#login'); return; }
    showSection('section-profile');
    const container = document.getElementById('profileContainer');
    try {
      const data = await AuthAPI.me();
      const u    = data.user;
      container.innerHTML = `
        <div class="profile-layout">
          <div class="profile-sidebar">
            <div class="profile-avatar">${u.first_name[0]}</div>
            <h3>${u.first_name} ${u.last_name}</h3>
            <p>${u.email}</p>
            <div class="profile-role ${u.role}">${u.role}</div>
          </div>
          <div class="profile-form">
            <h3>Edit Profile</h3>
            <div class="form-row2">
              <div class="form-group"><label>First Name</label><input type="text" id="pfFirst" value="${u.first_name}"></div>
              <div class="form-group"><label>Last Name</label><input type="text" id="pfLast" value="${u.last_name||''}"></div>
            </div>
            <div class="form-group"><label>Email</label><input type="email" value="${u.email}" disabled></div>
            <div class="form-group"><label>Phone</label><input type="tel" id="pfPhone" value="${u.phone||''}"></div>
            <div class="form-group"><label>Address</label><input type="text" id="pfAddr" value="${u.address||''}"></div>
            <div class="form-row2">
              <div class="form-group"><label>City</label><input type="text" id="pfCity" value="${u.city||''}"></div>
              <div class="form-group"><label>State</label><input type="text" id="pfState" value="${u.state||''}"></div>
              <div class="form-group"><label>PIN</label><input type="text" id="pfPin" value="${u.pincode||''}"></div>
            </div>
            <button class="btn-gold" onclick="Actions.updateProfile()">Save Changes</button>
            <h3 style="margin-top:2rem;">Change Password</h3>
            <div class="form-group"><label>Current Password</label><input type="password" id="curPw"></div>
            <div class="form-group"><label>New Password</label><input type="password" id="newPw"></div>
            <button class="btn-outline" onclick="Actions.changePassword()">Update Password</button>
          </div>
        </div>`;
    } catch (err) {
      container.innerHTML = `<div class="error-state">Failed to load profile.</div>`;
    }
  },

  auth(mode = 'login') {
    showSection('section-auth');
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === mode));
    document.querySelectorAll('.auth-form-pane').forEach(f => f.classList.toggle('active', f.id === `form-${mode}`));
  },

  async admin(tab = 'dashboard') {
    if (!Auth.isAdmin()) { App.navigate('#shop'); return; }
    showSection('section-admin');
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    document.querySelectorAll('.admin-pane').forEach(p => p.classList.toggle('active', p.id === `apane-${tab}`));
    switch (tab) {
      case 'dashboard': await AdminPages.dashboard(); break;
      case 'products':  await AdminPages.products(); break;
      case 'orders':    await AdminPages.orders(); break;
      case 'users':     await AdminPages.users(); break;
      case 'payments':  await AdminPages.payments(); break;
    }
  },
};

// ─── Admin Page Controllers ──────────────────
const AdminPages = {
  async dashboard() {
    const c = document.getElementById('apane-dashboard');
    c.innerHTML = '<div class="loading-spinner">Loading…</div>';
    try {
      const data = await OrdersAPI.adminStats();
      const { stats, topProducts, recentOrders } = data;
      c.innerHTML = `
        <div class="admin-stats-grid">
          <div class="admin-stat"><div class="stat-icon">₹</div><div class="stat-value">₹${Number(stats.revenue).toLocaleString('en-IN')}</div><div class="stat-label">Total Revenue</div></div>
          <div class="admin-stat"><div class="stat-icon">📦</div><div class="stat-value">${stats.orders}</div><div class="stat-label">Total Orders</div></div>
          <div class="admin-stat"><div class="stat-icon">⏳</div><div class="stat-value">${stats.pending}</div><div class="stat-label">Pending Orders</div></div>
          <div class="admin-stat"><div class="stat-icon">💍</div><div class="stat-value">${stats.products}</div><div class="stat-label">Active Products</div></div>
          <div class="admin-stat"><div class="stat-icon">👥</div><div class="stat-value">${stats.users}</div><div class="stat-label">Customers</div></div>
        </div>
        <div class="admin-two-col">
          <div class="admin-table-card">
            <h3>Recent Orders</h3>
            <table class="admin-table">
              <thead><tr><th>Order</th><th>Customer</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                ${recentOrders.map(o=>`
                  <tr>
                    <td><code>${o.order_number}</code></td>
                    <td>${o.customer}</td>
                    <td>₹${Number(o.total_amount).toLocaleString('en-IN')}</td>
                    <td><span class="status-chip ${o.order_status}">${o.order_status}</span></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="admin-table-card">
            <h3>Top Products</h3>
            <table class="admin-table">
              <thead><tr><th>Product</th><th>Sold</th><th>Revenue</th></tr></thead>
              <tbody>
                ${topProducts.map(p=>`
                  <tr><td>${p.name}</td><td>${p.sold}</td><td>₹${Number(p.revenue).toLocaleString('en-IN')}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    } catch (err) {
      c.innerHTML = `<div class="error-state">Failed to load stats.</div>`;
    }
  },

  async products() {
    const c = document.getElementById('apane-products');
    c.innerHTML = '<div class="loading-spinner">Loading…</div>';
    try {
      const [prodData, catData] = await Promise.all([ProductsAPI.adminAll(), ProductsAPI.categories()]);
      window._adminCategories = catData.categories;
      c.innerHTML = `
        <div class="admin-toolbar">
          <input class="admin-search" placeholder="Search products…" oninput="filterAdminProducts(this.value)" id="prodSearch">
          <button class="btn-gold" onclick="AdminActions.openProductModal()">+ Add Product</button>
        </div>
        <table class="admin-table" id="adminProductTable">
          <thead><tr><th>Image</th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="adminProductTbody"></tbody>
        </table>`;
      window._adminProducts = prodData.products;
      renderAdminProductTable(prodData.products);
    } catch (err) {
      c.innerHTML = `<div class="error-state">Failed to load products.</div>`;
    }
  },

  async orders() {
    const c = document.getElementById('apane-orders');
    c.innerHTML = '<div class="loading-spinner">Loading…</div>';
    try {
      const data = await OrdersAPI.adminAll();
      c.innerHTML = `
        <div class="admin-toolbar">
          <h3 style="font-family:'Playfair Display',serif;">All Orders (${data.total})</h3>
          <button class="export-btn" onclick="AdminActions.exportOrders()">⬇ Export CSV</button>
        </div>
        <table class="admin-table">
          <thead><tr><th>Order No.</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Date</th><th>Action</th></tr></thead>
          <tbody>
            ${data.orders.map(o=>`
              <tr>
                <td><code>${o.order_number}</code></td>
                <td>${o.customer_name}<br><small>${o.customer_email}</small></td>
                <td>${o.items.length}</td>
                <td>₹${Number(o.total_amount).toLocaleString('en-IN')}</td>
                <td><span class="status-chip ${o.payment_status}">${o.payment_method.toUpperCase()}</span></td>
                <td><span class="status-chip ${o.order_status}">${o.order_status}</span></td>
                <td>${new Date(o.created_at).toLocaleDateString('en-IN')}</td>
                <td><button class="btn-sm" onclick="AdminActions.updateOrder(${o.id}, '${o.order_status}')">Update</button></td>
              </tr>`).join('')}
          </tbody>
        </table>`;
    } catch (err) {
      c.innerHTML = `<div class="error-state">Failed to load orders.</div>`;
    }
  },

  async users() {
    const c = document.getElementById('apane-users');
    c.innerHTML = '<div class="loading-spinner">Loading…</div>';
    try {
      const data = await UsersAPI.getAll();
      c.innerHTML = `
        <div class="admin-toolbar">
          <input class="admin-search" placeholder="Search customers…" oninput="filterAdminUsers(this.value)" id="userSearch">
          <button class="export-btn" onclick="AdminActions.exportCustomers()">⬇ Export CSV</button>
        </div>
        <table class="admin-table" id="adminUserTable">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Spent</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="adminUserTbody"></tbody>
        </table>`;
      window._adminUsers = data.users;
      renderAdminUserTable(data.users);
    } catch (err) {
      c.innerHTML = `<div class="error-state">Failed to load customers.</div>`;
    }
  },

  async payments() {
    const c = document.getElementById('apane-payments');
    c.innerHTML = '<div class="loading-spinner">Loading…</div>';
    try {
      const [data, gatewayConfig] = await Promise.all([
        OrdersAPI.adminAll(),
        PaymentsAPI.getConfig().catch(() => ({ configured: false, key_id: null }))
      ]);
      const orders = data.orders || [];

      const totalRevenue = orders.filter(o=>o.payment_status==='paid').reduce((s,o)=>s+Number(o.total_amount),0);
      const pending      = orders.filter(o=>o.payment_status==='pending').length;
      const paid         = orders.filter(o=>o.payment_status==='paid').length;
      const failed       = orders.filter(o=>o.payment_status==='failed').length;

      const methods = {};
      orders.forEach(o => { methods[o.payment_method] = (methods[o.payment_method]||0) + 1; });

      const gatewayStatusHtml = gatewayConfig.configured
        ? `<div style="display:flex;align-items:center;gap:0.5rem;padding:0.8rem;background:rgba(100,200,100,0.08);border:1px solid rgba(100,200,100,0.2);border-radius:4px;margin-bottom:1rem;">
            <span style="font-size:1.2rem;">✅</span>
            <div>
              <div style="font-weight:600;color:var(--success,#4caf50);font-size:0.88rem;">Razorpay Active</div>
              <div style="font-size:0.78rem;color:var(--text3);">Key: ${gatewayConfig.key_id}</div>
            </div>
           </div>`
        : `<div style="display:flex;align-items:center;gap:0.5rem;padding:0.8rem;background:rgba(255,160,0,0.08);border:1px solid rgba(255,160,0,0.25);border-radius:4px;margin-bottom:1rem;">
            <span style="font-size:1.2rem;">⚠️</span>
            <div>
              <div style="font-weight:600;color:var(--warning,#f59e0b);font-size:0.88rem;">Razorpay Not Configured</div>
              <div style="font-size:0.78rem;color:var(--text3);">Add keys to backend .env to enable live payments</div>
            </div>
           </div>`;

      c.innerHTML = `
        <h3 style="font-family:'Playfair Display',serif;margin-bottom:1.5rem;">Payment Overview</h3>

        <div class="admin-stats-grid" style="margin-bottom:2rem;">
          <div class="admin-stat"><div class="stat-icon">✅</div><div class="stat-value">₹${totalRevenue.toLocaleString('en-IN')}</div><div class="stat-label">Revenue Collected</div></div>
          <div class="admin-stat"><div class="stat-icon">📋</div><div class="stat-value">${paid}</div><div class="stat-label">Paid Orders</div></div>
          <div class="admin-stat"><div class="stat-icon">⏳</div><div class="stat-value">${pending}</div><div class="stat-label">Pending Payments</div></div>
          <div class="admin-stat"><div class="stat-icon">❌</div><div class="stat-value">${failed}</div><div class="stat-label">Failed Payments</div></div>
        </div>

        <div class="admin-two-col">
          <div class="admin-table-card">
            <h3>Payment Method Breakdown</h3>
            <table class="admin-table">
              <thead><tr><th>Method</th><th>Orders</th><th>%</th></tr></thead>
              <tbody>
                ${Object.entries(methods).map(([m,cnt])=>`
                  <tr>
                    <td>${m.toUpperCase()}</td>
                    <td>${cnt}</td>
                    <td>${orders.length ? Math.round(cnt/orders.length*100) : 0}%</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="admin-table-card">
            <h3>Gateway Status</h3>
            ${gatewayStatusHtml}
            <div style="font-size:0.82rem;color:var(--text3);line-height:1.9;">
              <strong style="color:var(--text2);">Setup steps:</strong>
              <ol style="padding-left:1.2rem;margin-top:0.4rem;">
                <li>Sign up at <strong>razorpay.com</strong></li>
                <li>Run: <code style="background:var(--bg4);padding:1px 5px;border-radius:3px;">npm install razorpay</code> in backend/</li>
                <li>Add to <code style="background:var(--bg4);padding:1px 5px;border-radius:3px;">backend/.env</code>:<br>
                  <code style="background:var(--bg4);padding:2px 6px;border-radius:3px;display:inline-block;margin-top:3px;">RAZORPAY_KEY_ID=rzp_test_xxx</code><br>
                  <code style="background:var(--bg4);padding:2px 6px;border-radius:3px;display:inline-block;margin-top:2px;">RAZORPAY_KEY_SECRET=xxx</code>
                </li>
                <li>Restart the backend server</li>
              </ol>
            </div>
          </div>
        </div>

        <div class="admin-table-card" style="margin-top:1.5rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
            <h3>All Transactions</h3>
            <button class="export-btn" onclick="AdminActions.exportPayments()">⬇ Export CSV</button>
          </div>
          <table class="admin-table">
            <thead><tr><th>Order No.</th><th>Customer</th><th>Amount</th><th>Method</th><th>Payment Status</th><th>Order Status</th><th>Date</th></tr></thead>
            <tbody>
              ${orders.map(o=>`
                <tr>
                  <td><code>${o.order_number}</code></td>
                  <td>${o.customer_name}</td>
                  <td>₹${Number(o.total_amount).toLocaleString('en-IN')}</td>
                  <td>${o.payment_method.toUpperCase()}</td>
                  <td><span class="status-chip ${o.payment_status}">${o.payment_status}</span></td>
                  <td><span class="status-chip ${o.order_status}">${o.order_status}</span></td>
                  <td>${new Date(o.created_at).toLocaleDateString('en-IN')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    } catch (err) {
      c.innerHTML = `<div class="error-state">Failed to load payments.</div>`;
    }
  },
};

// ─── Action Handlers ──────────────────────────
const Actions = {
  async addToCart(productId, name, price, image) {
    if (!Auth.isLoggedIn()) {
      LocalCart.add({ id: productId, name, price, primary_image: image }, 1);
      App.updateCartBadge();
      App.showToast(`${name} added to cart`, 'success');
      return;
    }
    try {
      await CartAPI.add(productId, 1);
      await App.syncCart();
      App.showToast(`${name} added to cart`, 'success');
    } catch (err) {
      App.showToast(err.message || 'Failed to add to cart', 'error');
    }
  },

  async addToCartQty(productId, name, price, image) {
    await this.addToCart(productId, name, price, image);
  },

  async cartQty(cartItemId, productId, newQty) {
    try {
      if (Auth.isLoggedIn() && cartItemId) {
        await CartAPI.update(cartItemId, newQty);
        await App.syncCart();
      } else {
        LocalCart.updateQty(productId, newQty);
        App.updateCartBadge();
      }
      Pages.cart();
    } catch (err) {
      App.showToast('Failed to update cart', 'error');
    }
  },

  async removeFromCart(cartItemId, productId) {
    try {
      if (Auth.isLoggedIn() && cartItemId) {
        await CartAPI.remove(cartItemId);
        await App.syncCart();
      } else {
        LocalCart.remove(productId);
        App.updateCartBadge();
      }
      Pages.cart();
    } catch (err) {
      App.showToast('Failed to remove item', 'error');
    }
  },

  async placeOrder() {
    const btn = document.querySelector('[onclick="Actions.placeOrder()"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Processing…'; }
    try {
      const method = document.querySelector('input[name="payment"]:checked')?.value || 'upi';
      const data = {
        payment_method:   method,
        payment_ref:      method === 'upi' ? document.getElementById('upiId')?.value : null,
        shipping_name:    document.getElementById('cName')?.value,
        shipping_phone:   document.getElementById('cPhone')?.value,
        shipping_address: document.getElementById('cAddress')?.value,
        shipping_city:    document.getElementById('cCity')?.value,
        shipping_state:   document.getElementById('cState')?.value,
        shipping_pincode: document.getElementById('cPin')?.value,
      };
      if (!data.shipping_name || !data.shipping_address || !data.shipping_city || !data.shipping_pincode) {
        App.showToast('Please fill all delivery address fields', 'error');
        if (btn) { btn.disabled = false; btn.textContent = 'Place Order'; }
        return;
      }
      const result = await OrdersAPI.checkout(data);
      await App.syncCart();
      const container = document.getElementById('checkoutContainer');
      container.innerHTML = `
        <div class="order-success">
          <div class="success-icon">✦</div>
          <h2>Order Placed Successfully!</h2>
          <p>Thank you for shopping with Aurum. Your jewelry is being prepared with care.</p>
          <div class="order-id-badge">${result.order_number}</div>
          <p class="order-total-conf">Total Paid: ₹${Number(result.total).toLocaleString('en-IN')}</p>
          <p class="delivery-note">Estimated delivery: 5–7 business days</p>
          <div class="success-actions">
            <a href="#orders" class="btn-gold">View Orders</a>
            <a href="#shop" class="btn-outline">Continue Shopping</a>
          </div>
        </div>`;
    } catch (err) {
      App.showToast(err.message || 'Order failed. Please try again.', 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Place Order'; }
    }
  },

  async initiateRazorpay(total) {
    const btn = document.getElementById('razorpayBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Opening Payment…'; }

    try {
      // Check if Razorpay is configured
      const config = await PaymentsAPI.getConfig();
      if (!config.configured) {
        App.showToast('Razorpay not configured. Add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET to backend .env', 'warning', 5000);
        if (btn) { btn.disabled = false; btn.textContent = '💳 Pay with Razorpay'; }
        return;
      }

      // Validate shipping fields first
      const shippingName    = document.getElementById('cName')?.value;
      const shippingAddress = document.getElementById('cAddress')?.value;
      const shippingCity    = document.getElementById('cCity')?.value;
      const shippingPin     = document.getElementById('cPin')?.value;
      if (!shippingName || !shippingAddress || !shippingCity || !shippingPin) {
        App.showToast('Please fill all delivery address fields before payment', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💳 Pay with Razorpay'; }
        return;
      }

      // Create Razorpay order on backend
      const orderData = await PaymentsAPI.createOrder(total);
      const user = Auth.getUser();

      // Ensure Razorpay SDK is loaded
      if (typeof Razorpay === 'undefined') {
        App.showToast('Razorpay SDK not loaded. Check your internet connection.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💳 Pay with Razorpay'; }
        return;
      }

      const options = {
        key:         config.key_id,
        amount:      orderData.order.amount,
        currency:    'INR',
        name:        'Aurum Fine Jewelry',
        description: 'Jewelry Purchase',
        order_id:    orderData.order.id,
        prefill: {
          name:  user ? `${user.first_name} ${user.last_name}` : '',
          email: user?.email || '',
          contact: document.getElementById('cPhone')?.value || '',
        },
        theme:       { color: '#c9a96e' },
        modal:       { ondismiss: () => {
          App.showToast('Payment cancelled', 'info');
          if (btn) { btn.disabled = false; btn.textContent = '💳 Pay with Razorpay'; }
        }},
        handler: async function(response) {
          try {
            App.showToast('Verifying payment…', 'info');
            // First place the order in our DB
            const method = 'razorpay';
            const orderResult = await OrdersAPI.checkout({
              payment_method:   method,
              payment_ref:      response.razorpay_payment_id,
              shipping_name:    shippingName,
              shipping_phone:   document.getElementById('cPhone')?.value,
              shipping_address: shippingAddress,
              shipping_city:    shippingCity,
              shipping_state:   document.getElementById('cState')?.value,
              shipping_pincode: shippingPin,
            });

            // Then verify signature with backend
            await PaymentsAPI.verify({
              razorpay_order_id:   response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature:  response.razorpay_signature,
              internal_order_id:   orderResult.order_id,
            });

            await App.syncCart();
            const container = document.getElementById('checkoutContainer');
            if (container) {
              container.innerHTML = `
                <div class="order-success">
                  <div class="success-icon">✦</div>
                  <h2>Payment Successful!</h2>
                  <p>Thank you for shopping with Aurum. Your jewelry is being prepared with care.</p>
                  <div class="order-id-badge">${orderResult.order_number}</div>
                  <p class="order-total-conf">Total Paid: ₹${Number(orderResult.total).toLocaleString('en-IN')}</p>
                  <p style="font-size:0.82rem;color:var(--text3);margin-bottom:0.4rem;">Payment ID: ${response.razorpay_payment_id}</p>
                  <p class="delivery-note">Estimated delivery: 5–7 business days</p>
                  <div class="success-actions">
                    <a href="#orders" class="btn-gold">View Orders</a>
                    <a href="#shop" class="btn-outline">Continue Shopping</a>
                  </div>
                </div>`;
            }
          } catch (err) {
            App.showToast(err.message || 'Payment verification failed. Contact support.', 'error', 6000);
            if (btn) { btn.disabled = false; btn.textContent = '💳 Pay with Razorpay'; }
          }
        },
      };

      const rzp = new Razorpay(options);
      rzp.on('payment.failed', function(resp) {
        App.showToast(`Payment failed: ${resp.error.description}`, 'error', 5000);
        if (btn) { btn.disabled = false; btn.textContent = '💳 Pay with Razorpay'; }
      });
      rzp.open();

    } catch (err) {
      App.showToast(err.message || 'Could not initiate payment', 'error');
      if (btn) { btn.disabled = false; btn.textContent = '💳 Pay with Razorpay'; }
    }
  },

  async updateProfile() {
    try {
      await AuthAPI.updateProfile({
        first_name: document.getElementById('pfFirst')?.value,
        last_name:  document.getElementById('pfLast')?.value,
        phone:      document.getElementById('pfPhone')?.value,
        address:    document.getElementById('pfAddr')?.value,
        city:       document.getElementById('pfCity')?.value,
        state:      document.getElementById('pfState')?.value,
        pincode:    document.getElementById('pfPin')?.value,
      });
      const meData = await AuthAPI.me();
      Auth.setUser(meData.user);
      App.showToast('Profile updated successfully', 'success');
    } catch (err) {
      App.showToast(err.message || 'Update failed', 'error');
    }
  },

  async changePassword() {
    const cur = document.getElementById('curPw')?.value;
    const nxt = document.getElementById('newPw')?.value;
    if (!cur || !nxt) return App.showToast('Enter both passwords', 'error');
    try {
      await AuthAPI.changePassword(cur, nxt);
      App.showToast('Password changed', 'success');
      document.getElementById('curPw').value = '';
      document.getElementById('newPw').value = '';
    } catch (err) {
      App.showToast(err.message || 'Failed', 'error');
    }
  },
};

// ─── Admin Actions ────────────────────────────
const AdminActions = {
  async openProductModal(id = null) {
    const cats = window._adminCategories || [];
    const p    = id ? (window._adminProducts || []).find(x => x.id === id) : null;
    document.getElementById('productModalOverlay').classList.add('open');
    document.getElementById('productModalTitle').textContent = id ? 'Edit Product' : 'Add Product';
    document.getElementById('prodModalId').value = id || '';
    const form = document.getElementById('productModalForm');
    form.innerHTML = `
      <div class="form-row2">
        <div class="form-group"><label>Name *</label><input type="text" id="pm_name" value="${p?.name||''}" required></div>
        <div class="form-group"><label>Category *</label>
          <select id="pm_cat">${cats.map(c=>`<option value="${c.id}" ${p?.category_id==c.id?'selected':''}>${c.name}</option>`).join('')}</select>
        </div>
      </div>
      <div class="form-row2">
        <div class="form-group"><label>Price (₹) *</label><input type="number" id="pm_price" value="${p?.price||''}" required></div>
        <div class="form-group"><label>MRP (₹)</label><input type="number" id="pm_mrp" value="${p?.mrp||''}"></div>
      </div>
      <div class="form-row2">
        <div class="form-group"><label>Metal</label>
          <select id="pm_metal">${['Gold 22K','Gold 18K','Silver 925','Platinum','Rose Gold','Other'].map(m=>`<option ${p?.metal===m?'selected':''}>${m}</option>`).join('')}</select>
        </div>
        <div class="form-group"><label>Weight (g)</label><input type="number" id="pm_weight" value="${p?.weight_grams||''}" step="0.1"></div>
        <div class="form-group"><label>Stock</label><input type="number" id="pm_stock" value="${p?.stock_qty||0}"></div>
      </div>
      <div class="form-row2">
        <div class="form-group"><label>Stone</label><input type="text" id="pm_stone" value="${p?.stone||''}" placeholder="Diamond, Emerald…"></div>
        <div class="form-group"><label>SKU</label><input type="text" id="pm_sku" value="${p?.sku||''}"></div>
      </div>
      <div class="form-group"><label>Description</label><textarea id="pm_desc" rows="3">${p?.description||''}</textarea></div>
      <div class="form-group">
        <label>Featured</label>
        <label class="toggle-label"><input type="checkbox" id="pm_featured" ${p?.is_featured?'checked':''}><span>Mark as Featured</span></label>
      </div>
      <div class="form-group">
        <label>Product Images</label>
        <div class="img-upload-zone" onclick="document.getElementById('pmImgInput').click()">
          📷 Click to upload images (JPG/PNG/WebP, max 5MB each)
        </div>
        <input type="file" id="pmImgInput" multiple accept="image/jpeg,image/png,image/webp" style="display:none" onchange="AdminActions.previewImages(event)">
        <div class="img-preview-strip" id="imgPreviewStrip">
          ${p?.images ? p.images.map(img=>`
            <div class="img-prev-item">
              <img src="http://localhost:5000${img.url}">
              <button type="button" onclick="AdminActions.markDeleteImg(${img.id}, this)">✕</button>
            </div>`).join('') : ''}
        </div>
        <input type="hidden" id="pm_deleteImgs" value="[]">
      </div>`;
  },

  previewImages(event) {
    const strip = document.getElementById('imgPreviewStrip');
    Array.from(event.target.files).forEach(file => {
      const reader = new FileReader();
      reader.onload = e => {
        const div = document.createElement('div');
        div.className = 'img-prev-item new';
        div.innerHTML = `<img src="${e.target.result}"><span class="new-badge">New</span>`;
        strip.appendChild(div);
      };
      reader.readAsDataURL(file);
    });
  },

  markDeleteImg(imgId, btn) {
    const hidden = document.getElementById('pm_deleteImgs');
    const arr    = JSON.parse(hidden.value);
    arr.push(imgId);
    hidden.value = JSON.stringify(arr);
    btn.closest('.img-prev-item').style.opacity = '0.3';
    btn.textContent = '↩';
    btn.onclick = () => {
      const arr2 = JSON.parse(hidden.value).filter(x => x !== imgId);
      hidden.value = JSON.stringify(arr2);
      btn.closest('.img-prev-item').style.opacity = '1';
      btn.textContent = '✕';
    };
  },

  async saveProduct() {
    const id         = document.getElementById('prodModalId').value;
    const deleteImgs = document.getElementById('pm_deleteImgs')?.value || '[]';
    const fileInput  = document.getElementById('pmImgInput');
    const btn        = document.getElementById('saveProductBtn');
    btn.disabled = true; btn.textContent = 'Saving…';

    const fd = new FormData();
    fd.append('name',         document.getElementById('pm_name')?.value || '');
    fd.append('category_id',  document.getElementById('pm_cat')?.value || '');
    fd.append('price',        document.getElementById('pm_price')?.value || '');
    fd.append('mrp',          document.getElementById('pm_mrp')?.value || '');
    fd.append('metal',        document.getElementById('pm_metal')?.value || '');
    fd.append('weight_grams', document.getElementById('pm_weight')?.value || '');
    fd.append('stock_qty',    document.getElementById('pm_stock')?.value || '0');
    fd.append('stone',        document.getElementById('pm_stone')?.value || '');
    fd.append('sku',          document.getElementById('pm_sku')?.value || '');
    fd.append('description',  document.getElementById('pm_desc')?.value || '');
    fd.append('is_featured',  document.getElementById('pm_featured')?.checked ? '1' : '0');
    fd.append('delete_images',deleteImgs);
    if (fileInput?.files) Array.from(fileInput.files).forEach(f => fd.append('images', f));

    try {
      if (id) {
        await ProductsAPI.update(id, fd);
        App.showToast('Product updated', 'success');
      } else {
        await ProductsAPI.create(fd);
        App.showToast('Product created', 'success');
      }
      document.getElementById('productModalOverlay').classList.remove('open');
      await AdminPages.products();
    } catch (err) {
      App.showToast(err.message || 'Save failed', 'error');
    } finally {
      btn.disabled = false; btn.textContent = 'Save Product';
    }
  },

  async deleteProduct(id, name) {
    if (!App.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try {
      await ProductsAPI.delete(id);
      App.showToast('Product deleted', 'info');
      await AdminPages.products();
    } catch (err) {
      App.showToast(err.message || 'Delete failed', 'error');
    }
  },

  async updateOrder(id, currentStatus) {
    const statuses = ['pending','confirmed','processing','shipped','delivered','cancelled'];
    const next = prompt(`Update order status:\n${statuses.join(', ')}\n\nCurrent: ${currentStatus}`);
    if (!next || !statuses.includes(next)) return App.showToast('Invalid status', 'error');
    try {
      await OrdersAPI.updateStatus(id, { order_status: next });
      App.showToast('Order status updated', 'success');
      await AdminPages.orders();
    } catch (err) {
      App.showToast(err.message || 'Update failed', 'error');
    }
  },

  async toggleUser(id) {
    try {
      await UsersAPI.toggle(id);
      App.showToast('User status updated', 'info');
      await AdminPages.users();
    } catch (err) {
      App.showToast(err.message || 'Failed', 'error');
    }
  },

  async makeAdmin(id) {
    if (!App.confirm('Grant admin role to this user?')) return;
    try {
      await UsersAPI.setRole(id, 'admin');
      App.showToast('User is now admin', 'success');
      await AdminPages.users();
    } catch (err) {
      App.showToast(err.message || 'Failed', 'error');
    }
  },

  // ── Customer Detail View ─────────────────────
  async viewCustomer(id) {
    const users = window._adminUsers || [];
    const u = users.find(x => x.id === id);
    if (!u) return;

    const modal = document.getElementById('customerModalOverlay');
    const body  = document.getElementById('customerModalBody');
    const title = document.getElementById('customerModalTitle');

    title.textContent = `${u.first_name} ${u.last_name}`;
    body.innerHTML = '<div class="loading-spinner">Loading customer data…</div>';
    modal.classList.add('open');

    try {
      const data = await UsersAPI.getById(id);
      const cu   = data.user;
      body.innerHTML = `
        <div style="display:flex;gap:1rem;align-items:center;margin-bottom:1.5rem;">
          <div class="profile-avatar" style="width:56px;height:56px;font-size:1.4rem;">${u.first_name[0]}</div>
          <div>
            <div style="font-family:'Playfair Display',serif;font-size:1.1rem;">${u.first_name} ${u.last_name}</div>
            <div style="color:var(--text3);font-size:0.82rem;">${u.email}</div>
            <div style="color:var(--text3);font-size:0.82rem;">${u.phone||'No phone'}</div>
          </div>
          <span class="status-chip ${u.is_active?'active':'cancelled'}" style="margin-left:auto">${u.is_active?'Active':'Disabled'}</span>
        </div>

        <div class="customer-modal-grid">
          <div class="customer-stat-box"><div class="val">${u.order_count}</div><div class="lbl">Orders</div></div>
          <div class="customer-stat-box"><div class="val">₹${Number(u.total_spent||0).toLocaleString('en-IN')}</div><div class="lbl">Total Spent</div></div>
        </div>

        <div style="margin-bottom:1rem;">
          <div style="font-size:0.75rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--text3);margin-bottom:0.5rem;">Shipping Address</div>
          <div style="font-size:0.85rem;color:var(--text2);">
            ${u.address ? `${u.address}, ${u.city||''}, ${u.state||''} – ${u.pincode||''}` : 'No address saved'}
          </div>
        </div>

        ${cu.orders && cu.orders.length ? `
        <div>
          <div style="font-size:0.75rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--text3);margin-bottom:0.5rem;">Order History</div>
          ${cu.orders.map(o=>`
            <div class="order-history-item">
              <code style="font-size:0.78rem;">${o.order_number}</code>
              <span class="status-chip ${o.order_status}">${o.order_status}</span>
              <span style="color:var(--gold);font-weight:500;">₹${Number(o.total_amount).toLocaleString('en-IN')}</span>
              <span style="color:var(--text3);font-size:0.78rem;">${new Date(o.created_at).toLocaleDateString('en-IN')}</span>
            </div>`).join('')}
        </div>` : '<div style="color:var(--text3);font-size:0.85rem;">No orders yet.</div>'}

        <div style="margin-top:1.5rem;display:flex;gap:0.6rem;flex-wrap:wrap;">
          <button class="btn-sm" onclick="AdminActions.toggleUser(${u.id});document.getElementById('customerModalOverlay').classList.remove('open')">${u.is_active?'Disable Account':'Enable Account'}</button>
          ${u.role!=='admin'?`<button class="btn-sm" onclick="AdminActions.makeAdmin(${u.id});document.getElementById('customerModalOverlay').classList.remove('open')">Make Admin</button>`:''}
        </div>`;
    } catch (err) {
      body.innerHTML = `<div class="error-state">Failed to load customer data.</div>`;
    }
  },

  // ── Delete User ───────────────────────────────
  async deleteUser(id, name) {
    if (!App.confirm(`Permanently delete "${name}"? This cannot be undone.`)) return;
    try {
      await UsersAPI.delete(id);
      App.showToast('User deleted', 'info');
      // Close any open modal
      document.getElementById('customerModalOverlay')?.classList.remove('open');
      document.getElementById('editUserModalOverlay')?.classList.remove('open');
      await AdminPages.users();
    } catch (err) {
      App.showToast(err.message || 'Delete failed', 'error');
    }
  },

  // ── Edit User Modal ───────────────────────────
  async openEditUser(id) {
    const users = window._adminUsers || [];
    const u = users.find(x => x.id === id);
    if (!u) return;

    // Build modal if not exists
    let overlay = document.getElementById('editUserModalOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.id = 'editUserModalOverlay';
      overlay.innerHTML = `
        <div class="modal-box" style="max-width:520px;">
          <div class="modal-header">
            <h3 id="editUserModalTitle">Edit Customer</h3>
            <button class="modal-close" onclick="document.getElementById('editUserModalOverlay').classList.remove('open')">✕</button>
          </div>
          <div class="modal-body" id="editUserModalBody"></div>
          <div class="modal-footer">
            <button class="btn-outline" onclick="document.getElementById('editUserModalOverlay').classList.remove('open')">Cancel</button>
            <button class="btn-gold" id="saveEditUserBtn" onclick="AdminActions.saveEditUser()">Save Changes</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
    }

    document.getElementById('editUserModalTitle').textContent = `Edit: ${u.first_name} ${u.last_name}`;
    document.getElementById('editUserModalBody').innerHTML = `
      <input type="hidden" id="eu_id" value="${u.id}">
      <div class="form-row2">
        <div class="form-group"><label>First Name *</label><input type="text" id="eu_fname" value="${u.first_name||''}"></div>
        <div class="form-group"><label>Last Name *</label><input type="text" id="eu_lname" value="${u.last_name||''}"></div>
      </div>
      <div class="form-group"><label>Email *</label><input type="email" id="eu_email" value="${u.email||''}"></div>
      <div class="form-group"><label>Phone</label><input type="text" id="eu_phone" value="${u.phone||''}"></div>
      <div class="form-group"><label>Address</label><input type="text" id="eu_address" value="${u.address||''}"></div>
      <div class="form-row2">
        <div class="form-group"><label>City</label><input type="text" id="eu_city" value="${u.city||''}"></div>
        <div class="form-group"><label>State</label><input type="text" id="eu_state" value="${u.state||''}"></div>
      </div>
      <div class="form-group"><label>Pincode</label><input type="text" id="eu_pincode" value="${u.pincode||''}"></div>
      <div style="margin-top:1rem;padding:0.75rem;background:var(--bg4);border-radius:4px;font-size:0.82rem;color:var(--text3);">
        Account status: <strong style="color:${u.is_active?'var(--gold)':'var(--danger,#c0392b)'};">${u.is_active?'Active':'Disabled'}</strong> &nbsp;·&nbsp;
        Orders: <strong>${u.order_count}</strong> &nbsp;·&nbsp;
        Total Spent: <strong>₹${Number(u.total_spent||0).toLocaleString('en-IN')}</strong>
      </div>`;

    overlay.classList.add('open');
  },

  async saveEditUser() {
    const btn = document.getElementById('saveEditUserBtn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const id = document.getElementById('eu_id').value;
      const data = {
        first_name: document.getElementById('eu_fname').value.trim(),
        last_name:  document.getElementById('eu_lname').value.trim(),
        email:      document.getElementById('eu_email').value.trim(),
        phone:      document.getElementById('eu_phone').value.trim(),
        address:    document.getElementById('eu_address').value.trim(),
        city:       document.getElementById('eu_city').value.trim(),
        state:      document.getElementById('eu_state').value.trim(),
        pincode:    document.getElementById('eu_pincode').value.trim(),
      };
      if (!data.first_name || !data.last_name || !data.email) {
        App.showToast('First name, last name and email are required', 'error');
        return;
      }
      await UsersAPI.update(id, data);
      App.showToast('Customer updated successfully', 'success');
      document.getElementById('editUserModalOverlay').classList.remove('open');
      await AdminPages.users();
    } catch (err) {
      App.showToast(err.message || 'Update failed', 'error');
    } finally {
      btn.disabled = false; btn.textContent = 'Save Changes';
    }
  },

  // ── CSV Exports ──────────────────────────────
  exportCustomers() {
    const users = window._adminUsers || [];
    if (!users.length) return App.showToast('No customer data to export', 'warning');
    const rows = [
      ['Name','Email','Phone','Orders','Total Spent','Status','Joined'],
      ...users.map(u => [
        `${u.first_name} ${u.last_name}`, u.email, u.phone||'',
        u.order_count, u.total_spent||0,
        u.is_active ? 'Active' : 'Disabled',
        new Date(u.created_at).toLocaleDateString('en-IN')
      ])
    ];
    downloadCSV(rows, 'aurum_customers.csv');
    App.showToast('Customer data exported', 'success');
  },

  exportOrders() {
    App.showToast('Fetching orders for export…', 'info');
    OrdersAPI.adminAll().then(data => {
      const rows = [
        ['Order No','Customer','Email','Items','Total','Payment Method','Payment Status','Order Status','Date'],
        ...data.orders.map(o => [
          o.order_number, o.customer_name, o.customer_email,
          o.items.length, o.total_amount,
          o.payment_method, o.payment_status, o.order_status,
          new Date(o.created_at).toLocaleDateString('en-IN')
        ])
      ];
      downloadCSV(rows, 'aurum_orders.csv');
      App.showToast('Orders exported', 'success');
    });
  },

  exportPayments() {
    this.exportOrders();
  },
};

// ─── Helpers ──────────────────────────────────
function downloadCSV(rows, filename) {
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function showSection(id) {
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}

function setMainImg(url, thumb) {
  document.querySelectorAll('.thumb').forEach(t => t.classList.remove('active'));
  thumb.classList.add('active');
  const img = document.getElementById('mainImgEl');
  if (img) img.src = url;
}

function switchPayment(method) {
  document.querySelectorAll('.payment-option').forEach(l => l.classList.remove('selected'));
  document.getElementById(`pm-${method}`)?.classList.add('selected');
  document.getElementById('upiFields')  && (document.getElementById('upiFields').style.display  = method === 'upi'        ? 'block' : 'none');
  document.getElementById('cardFields') && (document.getElementById('cardFields').style.display = method === 'card'       ? 'block' : 'none');
  document.getElementById('nbFields')   && (document.getElementById('nbFields').style.display   = method === 'netbanking' ? 'block' : 'none');
}

function fmtCard(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 16);
  input.value = v.replace(/(.{4})/g, '$1 ').trim();
}

function fmtExpiry(input) {
  let v = input.value.replace(/\D/g, '').slice(0, 4);
  if (v.length >= 3) v = v.slice(0,2) + '/' + v.slice(2);
  input.value = v;
}

function filterAdminUsers(term) {
  const users = (window._adminUsers || []).filter(u =>
    `${u.first_name} ${u.last_name}`.toLowerCase().includes(term.toLowerCase()) ||
    u.email.toLowerCase().includes(term.toLowerCase()) ||
    (u.phone||'').includes(term)
  );
  renderAdminUserTable(users);
}

function renderAdminUserTable(users) {
  const tbody = document.getElementById('adminUserTbody');
  if (!tbody) return;
  tbody.innerHTML = users.map(u => `
    <tr>
      <td><strong>${u.first_name} ${u.last_name}</strong></td>
      <td style="font-size:0.82rem;">${u.email}</td>
      <td>${u.phone||'—'}</td>
      <td>${u.order_count}</td>
      <td>₹${Number(u.total_spent||0).toLocaleString('en-IN')}</td>
      <td style="font-size:0.78rem;">${new Date(u.created_at).toLocaleDateString('en-IN')}</td>
      <td><span class="status-chip ${u.is_active?'active':'cancelled'}">${u.is_active?'Active':'Disabled'}</span></td>
      <td style="display:flex;gap:4px;flex-wrap:wrap;">
        <button class="btn-sm" onclick="AdminActions.viewCustomer(${u.id})">View</button>
        <button class="btn-sm" onclick="AdminActions.openEditUser(${u.id})">Edit</button>
        <button class="btn-sm" onclick="AdminActions.toggleUser(${u.id})">${u.is_active?'Disable':'Enable'}</button>
        ${u.role!=='admin'?`<button class="btn-sm" onclick="AdminActions.makeAdmin(${u.id})">Make Admin</button>`:''}
        <button class="btn-sm danger" onclick="AdminActions.deleteUser(${u.id}, '${(u.first_name+' '+u.last_name).replace(/'/g,"\\'")}')">Delete</button>
      </td>
    </tr>`).join('');
}

function filterAdminProducts(term) {
  const prods = (window._adminProducts || []).filter(p =>
    p.name.toLowerCase().includes(term.toLowerCase()) ||
    p.category_name?.toLowerCase().includes(term.toLowerCase())
  );
  renderAdminProductTable(prods);
}

function renderAdminProductTable(prods) {
  const tbody = document.getElementById('adminProductTbody');
  if (!tbody) return;
  tbody.innerHTML = prods.map(p => `
    <tr>
      <td>${p.images && p.images[0]
        ? `<img src="http://localhost:5000${p.images[0].url}" style="width:48px;height:48px;object-fit:cover;border-radius:4px;">`
        : '<span style="font-size:1.5rem">💎</span>'}</td>
      <td><strong>${p.name}</strong><br><small>${p.sku||''}</small></td>
      <td>${p.category_name}</td>
      <td>₹${Number(p.price).toLocaleString('en-IN')}</td>
      <td class="${p.stock_qty < 3 ? 'low-stock' : ''}">${p.stock_qty}</td>
      <td><span class="status-chip ${p.is_active ? 'active':'cancelled'}">${p.is_active?'Active':'Inactive'}</span></td>
      <td>
        <button class="btn-sm" onclick="AdminActions.openProductModal(${p.id})">Edit</button>
        <button class="btn-sm danger" onclick="AdminActions.deleteProduct(${p.id}, '${p.name.replace(/'/g,"\\'")}')">Delete</button>
      </td>
    </tr>`).join('');
}

// ─── Auth Form Handlers ───────────────────────
async function handleLogin(event) {
  event.preventDefault();
  const btn   = document.getElementById('loginBtn');
  const email = document.getElementById('loginEmail').value;
  const pass  = document.getElementById('loginPass').value;
  btn.disabled = true; btn.textContent = 'Signing in…';
  try {
    const data = await AuthAPI.login(email, pass);
    Auth.setToken(data.token);
    Auth.setUser(data.user);
    App.updateNavState();
    await App.syncCart();
    App.showToast(`Welcome back, ${data.user.first_name}!`, 'success');
    App.navigate(data.user.role === 'admin' ? '#admin/dashboard' : '#shop');
  } catch (err) {
    App.showToast(err.message || 'Login failed', 'error');
    btn.disabled = false; btn.textContent = 'Sign In';
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const btn = document.getElementById('registerBtn');
  btn.disabled = true; btn.textContent = 'Creating account…';
  try {
    const data = await AuthAPI.register({
      first_name: document.getElementById('regFirst').value,
      last_name:  document.getElementById('regLast').value,
      email:      document.getElementById('regEmail').value,
      phone:      document.getElementById('regPhone').value,
      password:   document.getElementById('regPass').value,
    });
    Auth.setToken(data.token);
    Auth.setUser(data.user);
    App.updateNavState();
    App.showToast(`Welcome to Aurum, ${data.user.first_name}!`, 'success');
    App.navigate('#shop');
  } catch (err) {
    App.showToast(err.message || 'Registration failed', 'error');
    btn.disabled = false; btn.textContent = 'Create Account';
  }
}

// ─── Bootstrap ────────────────────────────────
document.addEventListener('DOMContentLoaded', () => App.init());
