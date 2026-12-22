/* eslint-disable no-undef */
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const db = require('./database.js');
const app = express();
const port = 3002;
const JWT_SECRET = 'your-secret-key-change-this-in-production';
const GOOGLE_CLIENT_ID = '416200821719-omkfgogo5l80p3e0uv38gq5s1e4ntrba.apps.googleusercontent.com';
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

// --- AES-256-CBC Encryption for PII (name & email) ---
const ENCRYPTION_KEY = crypto.createHash('sha256').update('insteag-pii-secret-key-2026').digest(); // 32 bytes
const IV_LENGTH = 16;

function encrypt(text) {
  if (!text) return text;
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decrypt(text) {
  if (!text) return text;
  if (typeof text !== 'string') return text;
  // Encrypted format is: 32-hex-char-iv:hex-ciphertext
  const colonIdx = text.indexOf(':');
  if (colonIdx !== 32) return text; // Not encrypted (IV must be exactly 32 hex chars / 16 bytes)
  try {
    const ivHex = text.substring(0, 32);
    const encrypted = text.substring(33);
    if (!/^[0-9a-f]+$/i.test(ivHex) || !/^[0-9a-f]+$/i.test(encrypted)) return text;
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return text; // Return as-is if not encrypted (legacy data)
  }
}

// Helper to decrypt user record fields
function decryptUser(user) {
  if (!user) return user;
  return {
    ...user,
    fullName: decrypt(user.fullName),
    email: decrypt(user.email),
  };
}

// --- Middleware ---
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Authentication Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ message: 'Access denied. No token provided.' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ message: 'Invalid token.' });
    req.user = user;
    next();
  });
};


// --- API Endpoints ---

// Signup Endpoint
app.post('/api/signup', async (req, res) => {
  const { name, email, phone, dob, gender, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required.' });
  }

  // Validate username: max 20 chars, alphanumeric + spaces only
  if (name.length > 20) {
    return res.status(400).json({ message: 'Name must be 20 characters or fewer.' });
  }
  if (!/^[a-zA-Z0-9 ]+$/.test(name)) {
    return res.status(400).json({ message: 'Name can only contain letters, numbers, and spaces.' });
  }

  // Validate password: no spaces
  if (/\s/.test(password)) {
    return res.status(400).json({ message: 'Password cannot contain spaces.' });
  }

  try {
    // Check if email already exists (search all rows, decrypt to compare)
    const allUsers = await db.all('SELECT email FROM users');
    const emailExists = allUsers.some(u => decrypt(u.email) === email);
    if (emailExists) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const createdAt = new Date().toISOString();
    const uid = crypto.randomUUID();

    // Encrypt PII fields
    const encryptedName = encrypt(name);
    const encryptedEmail = encrypt(email);

    const sql = 'INSERT INTO users (uid, fullName, email, phone, dob, gender, password, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
    const params = [uid, encryptedName, encryptedEmail, phone, dob, gender, hashedPassword, createdAt];

    const result = await db.run(sql, params);
    const newUserId = result.lastID;

    const jwtPayload = { id: newUserId, email, name };
    const token = jwt.sign(jwtPayload, JWT_SECRET, { expiresIn: '1h' });

    res.status(201).json({
      user: {
        id: newUserId,
        uid,
        fullName: name,
        email,
        phone,
        dob,
        gender,
        createdAt,
        role: 'user',
        points: 0,
        totalSpent: 0,
        membershipTier: 'Regular',
      },
      token
    });
  } catch (err) {
    console.error('Database error on signup:', err.message);
    if (err.code === 'SQLITE_CONSTRAINT') {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    return res.status(500).json({ message: 'Error creating account.' });
  }
});

// Login Endpoint
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  try {
    // Since email is encrypted, we need to find the user by decrypting all emails
    const allUsers = await db.all('SELECT * FROM users');
    const user = allUsers.find(u => decrypt(u.email) === email);

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Decrypt user for response
    const decryptedUser = decryptUser(user);

    const jwtPayload = { id: user.id, email: decryptedUser.email, name: decryptedUser.fullName };
    const token = jwt.sign(jwtPayload, JWT_SECRET, { expiresIn: '1h' });

    // Compute tier info
    const tierInfo = db.calculateTier(Number(user.totalSpent || 0));

    const { password: _, ...userProfile } = decryptedUser;
    return res.json({
      message: 'Login successful',
      user: { ...userProfile, totalSpent: Number(userProfile.totalSpent || 0), membershipTier: tierInfo.tier, tierInfo },
      token
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ message: 'Server error during login.' });
  }
});

// Google Auth Endpoint
app.post('/api/auth/google', async (req, res) => {
  const { credential } = req.body;
  if (!credential) {
    return res.status(400).json({ message: 'Token is required' });
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const { email, name, picture } = payload;

    // Check if user exists (decrypt emails to compare)
    const allUsers = await db.all('SELECT * FROM users');
    let user = allUsers.find(u => decrypt(u.email) === email);

    if (!user) {
      // Create new user with random password
      const randomPassword = crypto.randomBytes(32).toString('hex');
      const hashedPassword = await bcrypt.hash(randomPassword, 10);
      const createdAt = new Date().toISOString();
      const uid = crypto.randomUUID();

      // Encrypt PII
      const encryptedName = encrypt(name);
      const encryptedEmail = encrypt(email);

      const insertSql = 'INSERT INTO users (uid, fullName, email, password, avatarUrl, createdAt) VALUES (?, ?, ?, ?, ?, ?)';
      const insertParams = [uid, encryptedName, encryptedEmail, hashedPassword, picture, createdAt];

      const insertResult = await db.run(insertSql, insertParams);
      user = await db.get('SELECT * FROM users WHERE id = ?', [insertResult.lastID]);
    } else if (!user.avatarUrl && picture) {
      // Update avatar if we didn't have one
      await db.run('UPDATE users SET avatarUrl = ? WHERE id = ?', [picture, user.id]);
      user.avatarUrl = picture;
    }

    // Decrypt for response
    const decryptedUser = decryptUser(user);

    const jwtPayload = { id: user.id, email: decryptedUser.email, name: decryptedUser.fullName };
    const token = jwt.sign(jwtPayload, JWT_SECRET, { expiresIn: '1h' });
    const tierInfo = db.calculateTier(Number(user.totalSpent || 0));

    const { password: _, ...userProfile } = decryptedUser;
    return res.json({
      message: 'Google login successful',
      user: { ...userProfile, totalSpent: Number(userProfile.totalSpent || 0), membershipTier: tierInfo.tier, tierInfo },
      token
    });

  } catch (error) {
    console.error('Google auth error:', error);
    return res.status(401).json({ message: 'Invalid Google token' });
  }
});

// Forgot Password Endpoint
app.post('/api/forgot-password', async (req, res) => {
  const { email } = req.body;
  
  if (!email) {
    return res.status(400).json({ message: 'Email is required' });
  }

  try {
    // Find user by decrypting emails
    const allUsers = await db.all('SELECT * FROM users');
    const user = allUsers.find(u => decrypt(u.email) === email);

    // To prevent email enumeration, always return success even if user not found
    if (!user) {
      return res.json({ message: 'If an account with that email exists, we have sent a reset link.' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 3600000).toISOString(); // 1 hour

    await db.run(
      'UPDATE users SET resetToken = ?, resetTokenExpiry = ? WHERE id = ?',
      [resetToken, resetTokenExpiry, user.id]
    );

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetLink = `${clientUrl}/reset-password/${resetToken}`;

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });

    const mailOptions = {
      from: `"InsteaG Rewards" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Password Reset Request',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
          <h2 style="color: #10B981;">InsteaG Rewards</h2>
          <h3>Reset Your Password</h3>
          <p>You recently requested a password reset for your account. Click the button below to securely set a new password:</p>
          <a href="${resetLink}" style="display: inline-block; padding: 12px 24px; background-color: #10B981; color: white; text-decoration: none; border-radius: 8px; margin-top: 15px; font-weight: bold;">Reset Password</a>
          <p style="margin-top: 25px; color: #666; font-size: 13px;">This link will expire in 1 hour. If you didn't request this, you can safely ignore this email.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    console.log(`Password reset email sent to ${email}`);

    res.json({ message: 'If an account with that email exists, we have sent a reset link.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ message: 'Error processing request.' });
  }
});

// Reset Password Endpoint
app.post('/api/reset-password', async (req, res) => {
  const { token, newPassword } = req.body;

  if (!token || !newPassword) {
    return res.status(400).json({ message: 'Token and new password are required' });
  }

  try {
    const user = await db.get(
      'SELECT * FROM users WHERE resetToken = ? AND resetTokenExpiry > ?',
      [token, new Date().toISOString()]
    );

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired reset token.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await db.run(
      'UPDATE users SET password = ?, resetToken = NULL, resetTokenExpiry = NULL WHERE id = ?',
      [hashedPassword, user.id]
    );

    res.json({ message: 'Password successfully reset.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Error resetting password.' });
  }
});

// Get Current User Profile Endpoint
app.get('/api/me', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const sql = 'SELECT * FROM users WHERE id = ?';
  try {
    const user = await db.get(sql, [userId]);

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    // Decrypt PII for response
    const decryptedUser = decryptUser(user);

    const tierInfo = db.calculateTier(Number(user.totalSpent || 0));
    const { password: _, ...userProfile } = decryptedUser;
    res.json({
      ...userProfile,
      totalSpent: Number(userProfile.totalSpent || 0),
      membershipTier: tierInfo.tier,
      tierInfo,
    });
  } catch (err) {
    console.error('Profile fetch error:', err);
    return res.status(500).json({ message: 'Server error fetching profile.' });
  }
});

// Tier Info Endpoint (public for display)
app.get('/api/tiers', (req, res) => {
  res.json(db.TIERS);
});

// History Endpoint - Protected
app.get('/api/history/:userId', authenticateToken, async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({ message: 'User ID is required.' });
  }

  if (parseInt(userId) !== req.user.id) {
    return res.status(403).json({ message: 'Access denied. You can only view your own history.' });
  }

  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 100;

  const sql = 'SELECT * FROM transactions WHERE userId = ? ORDER BY createdAt DESC LIMIT ?';
  try {
    const rows = await db.all(sql, [userId, limit]);
    res.json(rows);
  } catch (err) {
    console.error('History fetch error:', err);
    return res.status(500).json({ message: 'Error fetching history.', error: err.message });
  }
});

// Rewards Endpoint
app.get('/api/rewards', async (req, res) => {
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 100;
  const sql = 'SELECT * FROM rewards ORDER BY cost ASC LIMIT ?';
  try {
    const rows = await db.all(sql, [limit]);
    res.json(rows);
  } catch (err) {
    console.error('Rewards fetch error:', err);
    return res.status(500).json({ message: 'Error fetching rewards.', error: err.message });
  }
});

// --- Order & Admin Endpoints ---

// Create Order (Admin/POS or App)
app.post('/api/orders', authenticateToken, async (req, res) => {
  const { items, totalAmount, type, pointsUsed } = req.body;
  let { userId } = req.body;

  if (type === 'app' && !userId) {
    userId = req.user.id;
  }

  const itemsStr = typeof items === 'string' ? items : JSON.stringify(items);
  const safePointsUsed = Math.max(0, parseInt(pointsUsed) || 0);

  try {
    // If points are being used, validate and deduct
    if (safePointsUsed > 0 && userId) {
      const user = await db.get('SELECT points FROM users WHERE id = ?', [userId]);
      if (!user || user.points < safePointsUsed) {
        return res.status(400).json({ message: 'Insufficient points.' });
      }
    }

    // Calculate effective total after points discount (1 point = ₱1)
    const effectiveTotal = Math.max(0, totalAmount - safePointsUsed);

    // Get user tier for points multiplier
    let multiplier = 1;
    if (userId) {
      const userRow = await db.get('SELECT totalSpent FROM users WHERE id = ?', [userId]);
      if (userRow) {
        const tierInfo = db.calculateTier(Number(userRow.totalSpent || 0));
        multiplier = tierInfo.multiplier;
      }
    }

    const basePoints = Math.floor(effectiveTotal / 10);
    const pointsAwarded = Math.floor(basePoints * multiplier);
    const createdAt = new Date().toISOString();

    let redemptionCode = null;
    let status = 'pending';
    let isRedeemed = 0;

    if (type === 'instore') {
      redemptionCode = crypto.randomUUID();
      status = 'completed';
    }

    const sql = `INSERT INTO orders (userId, items, totalAmount, pointsAwarded, pointsUsed, status, type, redemptionCode, isRedeemed, createdAt)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    const params = [userId || null, itemsStr, effectiveTotal, pointsAwarded, safePointsUsed, status, type, redemptionCode, isRedeemed, createdAt];

    const result = await db.run(sql, params);
    const orderId = result.lastID;

    // Deduct points used
    if (safePointsUsed > 0 && userId) {
      await db.run('UPDATE users SET points = points - ? WHERE id = ?', [safePointsUsed, userId]);
      await db.run(
        'INSERT INTO transactions (userId, description, pointsChange, createdAt) VALUES (?, ?, ?, ?)',
        [userId, `Points redeemed on Order #${orderId}`, -safePointsUsed, createdAt]
      );
    }

    res.status(201).json({
      id: orderId,
      redemptionCode,
      pointsAwarded,
      pointsUsed: safePointsUsed,
      effectiveTotal,
      message: 'Order created successfully'
    });
  } catch (err) {
    console.error("Error creating order:", err.message);
    res.status(500).json({ message: 'Error creating order' });
  }
});

// Get All Orders (Admin)
app.get('/api/orders', authenticateToken, async (req, res) => {
  const sql = 'SELECT orders.*, users.fullName as userName FROM orders LEFT JOIN users ON orders.userId = users.id ORDER BY orders.createdAt DESC';
  try {
    const rows = await db.all(sql);
    const orders = rows.map(order => ({
      ...order,
      userName: decrypt(order.userName),
      isRedeemed: Boolean(order.isRedeemed),
      items: typeof order.items === 'string' ? JSON.parse(order.items) : order.items
    }));
    res.json(orders);
  } catch (err) {
    console.error("Error fetching orders:", err);
    return res.status(500).json({ message: 'Error fetching orders' });
  }
});

// Confirm App Order (Admin)
app.put('/api/orders/:id/confirm', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [id]);

    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.status === 'completed') return res.status(400).json({ message: 'Order already completed' });

    // Update order status
    await db.run("UPDATE orders SET status = 'completed' WHERE id = ?", [id]);

    let tierUpgrade = null;

    // Award points and update totalSpent
    if (order.userId) {
      const orderAmount = Number(order.totalAmount);

      // Get current tier before update
      const userBefore = await db.get('SELECT totalSpent FROM users WHERE id = ?', [order.userId]);
      const oldTierInfo = db.calculateTier(Number((userBefore && userBefore.totalSpent) || 0));

      // Update points and totalSpent
      await db.run(
        'UPDATE users SET points = points + ?, totalSpent = totalSpent + ? WHERE id = ?',
        [order.pointsAwarded, orderAmount, order.userId]
      );

      // Check for tier upgrade
      const userAfter = await db.get('SELECT totalSpent FROM users WHERE id = ?', [order.userId]);
      const newTierInfo = db.calculateTier(Number((userAfter && userAfter.totalSpent) || 0));

      if (newTierInfo.tier !== oldTierInfo.tier) {
        // Update membershipTier
        await db.run('UPDATE users SET membershipTier = ? WHERE id = ?', [newTierInfo.tier, order.userId]);
        tierUpgrade = { from: oldTierInfo.tier, to: newTierInfo.tier };
      }

      // Log transaction
      await db.run(
        'INSERT INTO transactions (userId, description, pointsChange, createdAt) VALUES (?, ?, ?, ?)',
        [order.userId, `Order #${order.id} Completed (+${newTierInfo.multiplier}× multiplier)`, order.pointsAwarded, new Date().toISOString()]
      );
    }

    res.json({ message: 'Order confirmed and points awarded', tierUpgrade });

  } catch (err) {
    console.error("Error confirming order:", err.message);
    res.status(500).json({ message: 'Error confirming order' });
  }
});

// Claim Points via QR Code (User)
app.post('/api/claim-points', authenticateToken, async (req, res) => {
  const { redemptionCode } = req.body;
  const userId = req.user.id;

  if (!redemptionCode) return res.status(400).json({ message: 'Redemption code required' });

  try {
    const order = await db.get('SELECT * FROM orders WHERE redemptionCode = ?', [redemptionCode]);

    if (!order) return res.status(404).json({ message: 'Invalid code' });
    if (order.isRedeemed) return res.status(400).json({ message: 'Points Already Redeemed', alreadyRedeemed: true });

    // Mark as redeemed
    await db.run('UPDATE orders SET isRedeemed = 1 WHERE id = ?', [order.id]);

    const orderAmount = Number(order.totalAmount);

    // Get current tier for multiplier
    const userBefore = await db.get('SELECT totalSpent FROM users WHERE id = ?', [userId]);
    const oldTierInfo = db.calculateTier(Number((userBefore && userBefore.totalSpent) || 0));

    // Award points with multiplier and update totalSpent
    const basePoints = Math.floor(orderAmount / 10);
    const pointsToAward = Math.floor(basePoints * oldTierInfo.multiplier);

    await db.run(
      'UPDATE users SET points = points + ?, totalSpent = totalSpent + ? WHERE id = ?',
      [pointsToAward, orderAmount, userId]
    );

    // Check for tier upgrade
    const userAfter = await db.get('SELECT totalSpent FROM users WHERE id = ?', [userId]);
    const newTierInfo = db.calculateTier(Number((userAfter && userAfter.totalSpent) || 0));
    let tierUpgrade = null;

    if (newTierInfo.tier !== oldTierInfo.tier) {
      await db.run('UPDATE users SET membershipTier = ? WHERE id = ?', [newTierInfo.tier, userId]);
      tierUpgrade = { from: oldTierInfo.tier, to: newTierInfo.tier };
    }

    // Log transaction
    await db.run(
      'INSERT INTO transactions (userId, description, pointsChange, createdAt) VALUES (?, ?, ?, ?)',
      [userId, `In-store Order #${order.id} (${newTierInfo.multiplier}× multiplier)`, pointsToAward, new Date().toISOString()]
    );

    res.json({
      message: `Successfully claimed ${pointsToAward} points!`,
      pointsAwarded: pointsToAward,
      tierUpgrade,
    });

  } catch (err) {
    console.error("Error claiming points:", err.message);
    res.status(500).json({ message: 'Error claiming points' });
  }
});

// --- Admin Management Endpoints ---

// Products CRUD
app.get('/api/products', async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM products ORDER BY category, subcategory, price');
    const products = rows.map(p => ({
      ...p,
      price: Number(p.price),
      rating: p.rating ? Number(p.rating) : null,
      sizes: typeof p.sizes === 'string' ? JSON.parse(p.sizes) : p.sizes,
    }));
    res.json(products);
  } catch (err) {
    console.error("Error fetching products:", err);
    return res.status(500).json({ message: 'Error fetching products' });
  }
});

app.post('/api/products', authenticateToken, async (req, res) => {
  const { name, description, price, category, subcategory, sizes, rating, badge, image } = req.body;
  const sql = 'INSERT INTO products (name, description, price, category, subcategory, sizes, rating, badge, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
  const sizesStr = sizes ? (typeof sizes === 'string' ? sizes : JSON.stringify(sizes)) : null;
  try {
    const result = await db.run(sql, [name, description, price, category, subcategory, sizesStr, rating, badge, image]);
    res.json({ id: result.lastID, message: 'Product added successfully' });
  } catch (err) {
    console.error("Error adding product:", err);
    return res.status(500).json({ message: 'Error adding product' });
  }
});

app.put('/api/products/:id', authenticateToken, async (req, res) => {
  const { name, description, price, category, subcategory, sizes, rating, badge, image } = req.body;
  const sql = 'UPDATE products SET name = ?, description = ?, price = ?, category = ?, subcategory = ?, sizes = ?, rating = ?, badge = ?, image = ? WHERE id = ?';
  const sizesStr = sizes ? (typeof sizes === 'string' ? sizes : JSON.stringify(sizes)) : null;
  try {
    await db.run(sql, [name, description, price, category, subcategory, sizesStr, rating, badge, image, req.params.id]);
    res.json({ message: 'Product updated successfully' });
  } catch (err) {
    console.error("Error updating product:", err);
    return res.status(500).json({ message: 'Error updating product' });
  }
});

app.delete('/api/products/:id', authenticateToken, async (req, res) => {
  try {
    await db.run('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    console.error("Error deleting product:", err);
    return res.status(500).json({ message: 'Error deleting product' });
  }
});

// Rewards CRUD
app.post('/api/rewards', authenticateToken, async (req, res) => {
  const { title, description, cost } = req.body;
  try {
    const result = await db.run('INSERT INTO rewards (title, description, cost) VALUES (?, ?, ?)', [title, description, cost]);
    res.json({ id: result.lastID, message: 'Reward added successfully' });
  } catch (err) {
    console.error("Error adding reward:", err);
    return res.status(500).json({ message: 'Error adding reward' });
  }
});

app.put('/api/rewards/:id', authenticateToken, async (req, res) => {
  const { title, description, cost } = req.body;
  try {
    await db.run('UPDATE rewards SET title = ?, description = ?, cost = ? WHERE id = ?', [title, description, cost, req.params.id]);
    res.json({ message: 'Reward updated successfully' });
  } catch (err) {
    console.error("Error updating reward:", err);
    return res.status(500).json({ message: 'Error updating reward' });
  }
});

app.delete('/api/rewards/:id', authenticateToken, async (req, res) => {
  try {
    await db.run('DELETE FROM rewards WHERE id = ?', [req.params.id]);
    res.json({ message: 'Reward deleted successfully' });
  } catch (err) {
    console.error("Error deleting reward:", err);
    return res.status(500).json({ message: 'Error deleting reward' });
  }
});

// Re-seed products endpoint (admin only)
app.post('/api/admin/reseed-products', authenticateToken, async (req, res) => {
  try {
    await db.run('DELETE FROM products');
    await db.seedProducts();
    res.json({ message: 'Products re-seeded successfully.' });
  } catch (err) {
    console.error("Error re-seeding:", err);
    res.status(500).json({ message: 'Error re-seeding products' });
  }
});

// User Management
app.get('/api/users', authenticateToken, async (req, res) => {
  try {
    const rows = await db.all('SELECT id, fullName, email, role, points, totalSpent, membershipTier, createdAt FROM users');
    const users = rows.map(u => ({
      ...u,
      fullName: decrypt(u.fullName),
      email: decrypt(u.email),
      totalSpent: Number(u.totalSpent || 0),
      membershipTier: db.calculateTier(Number(u.totalSpent || 0)).tier,
    }));
    res.json(users);
  } catch (err) {
    console.error("Error fetching users:", err);
    return res.status(500).json({ message: 'Error fetching users' });
  }
});

// Analytics
app.get('/api/analytics', authenticateToken, async (req, res) => {
  try {
    const revenueRow = await db.get("SELECT SUM(totalAmount) as total FROM orders WHERE status = 'completed'");
    const totalRevenue = (revenueRow && revenueRow.total) || 0;

    const ordersRow = await db.get('SELECT COUNT(*) as count FROM orders');
    const totalOrders = (ordersRow && ordersRow.count) || 0;

    const usersRow = await db.get("SELECT COUNT(*) as count FROM users WHERE role = 'user'");
    const totalUsers = (usersRow && usersRow.count) || 0;

    res.json({
      totalRevenue: Number(totalRevenue),
      totalOrders: Number(totalOrders),
      totalUsers: Number(totalUsers)
    });
  } catch (err) {
    console.error("Analytics error:", err);
    res.status(500).json({ message: 'Error fetching analytics' });
  }
});

// Analytics Export (for XLSX)
app.get('/api/analytics/export', authenticateToken, async (req, res) => {
  try {
    const rows = await db.all(`
      SELECT orders.id, orders.userId, users.fullName as userName,
             orders.items, orders.totalAmount, orders.pointsAwarded,
             orders.pointsUsed, orders.status, orders.type, orders.createdAt
      FROM orders
      LEFT JOIN users ON orders.userId = users.id
      ORDER BY orders.createdAt DESC
    `);

    const exportData = rows.map(order => {
      let itemsStr;
      try {
        itemsStr = typeof order.items === 'string' ? order.items : JSON.stringify(order.items || []);
      } catch {
        itemsStr = 'N/A';
      }
      return {
        id: order.id,
        userId: order.userId,
        userName: order.userName ? decrypt(order.userName) : 'Guest',
        items: itemsStr,
        totalAmount: order.totalAmount,
        pointsAwarded: order.pointsAwarded,
        pointsUsed: order.pointsUsed,
        status: order.status,
        type: order.type,
        createdAt: order.createdAt,
      };
    });

    res.json(exportData);
  } catch (err) {
    console.error("Analytics export error:", err);
    res.status(500).json({ message: 'Error exporting analytics', error: err.message });
  }
});

if (process.env.NODE_ENV !== 'production') {
  app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
  });
}

module.exports = app;
