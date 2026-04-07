// js/api.js — Aurum Jewelry Shop (Enhanced Edition)

const API_BASE = 'http://localhost:5000/api';

// ─── Token Management ─────────────────────────
const Auth = {
  getToken:   ()  => localStorage.getItem('aurum_token'),
  setToken:   (t) => localStorage.setItem('aurum_token', t),
  removeToken:()  => localStorage.removeItem('aurum_token'),
  getUser:    ()  => { const u = localStorage.getItem('aurum_user'); return u ? JSON.parse(u) : null; },
  setUser:    (u) => localStorage.setItem('aurum_user', JSON.stringify(u)),
  removeUser: ()  => localStorage.removeItem('aurum_user'),
  isLoggedIn: ()  => !!localStorage.getItem('aurum_token'),
  isAdmin:    ()  => { const u = Auth.getUser(); return u && u.role === 'admin'; },
  logout: () => {
    localStorage.removeItem('aurum_token');
    localStorage.removeItem('aurum_user');
    LocalCart.clear();
  },
};

// ─── LocalStorage Cart ────────────────────────
const LocalCart = {
  get:    ()      => JSON.parse(localStorage.getItem('aurum_cart') || '[]'),
  set:    (cart)  => localStorage.setItem('aurum_cart', JSON.stringify(cart)),
  clear:  ()      => localStorage.removeItem('aurum_cart'),
  add: (product, qty = 1) => {
    const cart = LocalCart.get();
    const idx  = cart.findIndex(i => i.product_id === product.id);
    if (idx >= 0) { cart[idx].quantity += qty; }
    else { cart.push({ product_id: product.id, quantity: qty, name: product.name, price: product.price, image: product.primary_image || (product.images && product.images[0]?.url) || null }); }
    LocalCart.set(cart);
    return cart;
  },
  remove: (productId) => { const cart = LocalCart.get().filter(i => i.product_id !== productId); LocalCart.set(cart); return cart; },
  updateQty: (productId, qty) => {
    if (qty <= 0) return LocalCart.remove(productId);
    const cart = LocalCart.get().map(i => i.product_id === productId ? { ...i, quantity: qty } : i);
    LocalCart.set(cart);
    return cart;
  },
  count: () => LocalCart.get().reduce((s, i) => s + i.quantity, 0),
};

// ─── Core fetch ───────────────────────────────
async function apiFetch(endpoint, options = {}) {
  const token   = Auth.getToken();
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.body instanceof FormData) delete headers['Content-Type'];
  try {
    const res  = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
  } catch (err) {
    console.error(`API ${endpoint}:`, err.message);
    throw err;
  }
}

// ─── API Modules ──────────────────────────────
const AuthAPI = {
  login:          (email, password)  => apiFetch('/auth/login',           { method:'POST', body: JSON.stringify({ email, password }) }),
  register:       (data)             => apiFetch('/auth/register',         { method:'POST', body: JSON.stringify(data) }),
  me:             ()                 => apiFetch('/auth/me'),
  updateProfile:  (data)             => apiFetch('/auth/profile',          { method:'PUT',  body: JSON.stringify(data) }),
  changePassword: (cur, next)        => apiFetch('/auth/change-password',  { method:'PUT',  body: JSON.stringify({ current_password:cur, new_password:next }) }),
};

const ProductsAPI = {
  getAll:     (params = {}) => apiFetch('/products?' + new URLSearchParams(params)),
  getById:    (id)          => apiFetch(`/products/${id}`),
  adminAll:   ()            => apiFetch('/products/admin/all'),
  categories: ()            => apiFetch('/products/categories/all'),
  create:     (formData)    => apiFetch('/products',    { method:'POST',   body: formData }),
  update:     (id, formData)=> apiFetch(`/products/${id}`, { method:'PUT', body: formData }),
  delete:     (id)          => apiFetch(`/products/${id}`, { method:'DELETE' }),
};

const CartAPI = {
  get:    ()                      => apiFetch('/cart'),
  add:    (product_id, quantity=1)=> apiFetch('/cart/add',  { method:'POST',   body: JSON.stringify({ product_id, quantity }) }),
  update: (id, quantity)          => apiFetch(`/cart/${id}`,{ method:'PUT',    body: JSON.stringify({ quantity }) }),
  remove: (id)                    => apiFetch(`/cart/${id}`,{ method:'DELETE' }),
  clear:  ()                      => apiFetch('/cart/clear/all', { method:'DELETE' }),
};

const OrdersAPI = {
  checkout:     (data)   => apiFetch('/orders/checkout',          { method:'POST', body: JSON.stringify(data) }),
  my:           ()       => apiFetch('/orders/my'),
  getById:      (id)     => apiFetch(`/orders/${id}`),
  adminAll:     (p={})   => apiFetch('/orders/admin/all?' + new URLSearchParams(p)),
  adminStats:   ()       => apiFetch('/orders/admin/stats'),
  updateStatus: (id, data)=> apiFetch(`/orders/admin/${id}/status`, { method:'PUT', body: JSON.stringify(data) }),
};

const UsersAPI = {
  getAll:  (p={})     => apiFetch('/users?' + new URLSearchParams(p)),
  getById: (id)       => apiFetch(`/users/${id}`),
  update:  (id, data) => apiFetch(`/users/${id}`,        { method:'PUT',    body: JSON.stringify(data) }),
  delete:  (id)       => apiFetch(`/users/${id}`,        { method:'DELETE' }),
  setRole: (id, role) => apiFetch(`/users/${id}/role`,   { method:'PUT',    body: JSON.stringify({ role }) }),
  toggle:  (id)       => apiFetch(`/users/${id}/toggle`, { method:'PUT' }),
};

const PaymentsAPI = {
  getConfig:    ()     => apiFetch('/payments/config'),
  createOrder:  (amount) => apiFetch('/payments/create-order', { method:'POST', body: JSON.stringify({ amount }) }),
  verify:       (data)   => apiFetch('/payments/verify',        { method:'POST', body: JSON.stringify(data) }),
};
