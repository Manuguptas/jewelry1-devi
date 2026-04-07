// routes/payments.js — Razorpay Integration
const express = require('express');
const crypto  = require('crypto');
const db      = require('../config/database');
const { authenticate } = require('../middleware/auth');
const router  = express.Router();

// Load Razorpay only if credentials are present
let Razorpay = null;
let razorpay = null;
try {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_KEY_ID !== 'rzp_test_YOUR_KEY_ID') {
    Razorpay = require('razorpay');
    razorpay = new Razorpay({
      key_id:     process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    console.log('✦ Razorpay gateway loaded');
  } else {
    console.log('⚠  Razorpay: No credentials — gateway in demo mode');
  }
} catch (e) {
  console.log('⚠  Razorpay SDK not installed. Run: npm install razorpay');
}

// POST /api/payments/create-order
// Creates a Razorpay order for the given amount (in paise)
router.post('/create-order', authenticate, async (req, res) => {
  if (!razorpay) {
    return res.status(503).json({
      success: false,
      message: 'Payment gateway not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env',
    });
  }
  try {
    const { amount } = req.body; // amount in INR
    if (!amount || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid amount' });
    }
    const order = await razorpay.orders.create({
      amount:   Math.round(Number(amount) * 100), // convert to paise
      currency: 'INR',
      receipt:  `rcpt_${Date.now()}`,
    });
    res.json({ success: true, order });
  } catch (err) {
    console.error('Razorpay create order error:', err);
    res.status(500).json({ success: false, message: 'Failed to create payment order' });
  }
});

// POST /api/payments/verify
// Verifies the Razorpay payment signature and marks order as paid
router.post('/verify', authenticate, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, internal_order_id } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Missing payment verification fields' });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) return res.status(503).json({ success: false, message: 'Gateway not configured' });

    // Verify HMAC signature
    const body      = razorpay_order_id + '|' + razorpay_payment_id;
    const expected  = crypto.createHmac('sha256', keySecret).update(body).digest('hex');
    if (expected !== razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Payment signature mismatch — possible fraud' });
    }

    // Update order payment status in DB
    if (internal_order_id) {
      await db.query(
        "UPDATE orders SET payment_status='paid', payment_ref=? WHERE id=?",
        [razorpay_payment_id, internal_order_id]
      );
    }

    res.json({ success: true, message: 'Payment verified', payment_id: razorpay_payment_id });
  } catch (err) {
    console.error('Razorpay verify error:', err);
    res.status(500).json({ success: false, message: 'Verification failed' });
  }
});

// GET /api/payments/config — sends the public key to the frontend
router.get('/config', (req, res) => {
  res.json({
    success:    true,
    key_id:     process.env.RAZORPAY_KEY_ID || null,
    configured: !!razorpay,
  });
});

module.exports = router;
