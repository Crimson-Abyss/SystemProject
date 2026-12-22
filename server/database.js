/* eslint-disable no-undef */
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const dbPath = process.env.SQLITE_DB_PATH || path.join(__dirname, 'database.db');

let resolveReady;
let rejectReady;
const ready = new Promise((resolve, reject) => {
  resolveReady = resolve;
  rejectReady = reject;
});

const sqliteDb = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening SQLite database:', err.message);
    return rejectReady(err);
  }
  console.log(`Connected to the SQLite database (${dbPath}).`);

  initializeDatabase()
    .then(resolveReady)
    .catch((initErr) => {
      console.error('Error initializing database:', initErr);
      rejectReady(initErr);
    });
});

// Low-level promise helpers (safe to call during initialization)
function runRaw(sql, params = []) {
  return new Promise((resolve, reject) => {
    sqliteDb.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getRaw(sql, params = []) {
  return new Promise((resolve, reject) => {
    sqliteDb.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function allRaw(sql, params = []) {
  return new Promise((resolve, reject) => {
    sqliteDb.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Public promise helpers (wait for schema init and seeding)
async function run(sql, params = []) {
  await ready;
  return runRaw(sql, params);
}

async function get(sql, params = []) {
  await ready;
  return getRaw(sql, params);
}

async function all(sql, params = []) {
  await ready;
  return allRaw(sql, params);
}

async function query(sql, params = []) {
  await ready;
  const normalized = sql.trim().toUpperCase();
  if (
    normalized.startsWith('SELECT') ||
    normalized.startsWith('PRAGMA') ||
    normalized.includes('RETURNING')
  ) {
    const rows = await allRaw(sql, params);
    return { rows, lastID: undefined, changes: 0 };
  }
  const result = await runRaw(sql, params);
  return { rows: [], lastID: result.lastID, changes: result.changes };
}

function close() {
  return new Promise((resolve, reject) => {
    sqliteDb.close((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

// --- Tier System Constants ---
const TIERS = [
  { name: 'Regular',  threshold: 0,     multiplier: 1,   discount: 0,  birthdayBonus: 0   },
  { name: 'Silver',   threshold: 2000,  multiplier: 1.5, discount: 5,  birthdayBonus: 50  },
  { name: 'Gold',     threshold: 5000,  multiplier: 2,   discount: 10, birthdayBonus: 100 },
  { name: 'Platinum', threshold: 15000, multiplier: 3,   discount: 15, birthdayBonus: 200 },
];

function calculateTier(totalSpent) {
  let currentTier = TIERS[0];
  for (const tier of TIERS) {
    if (totalSpent >= tier.threshold) {
      currentTier = tier;
    }
  }
  // Find next tier
  const currentIndex = TIERS.indexOf(currentTier);
  const nextTier = currentIndex < TIERS.length - 1 ? TIERS[currentIndex + 1] : null;
  return {
    tier: currentTier.name,
    multiplier: currentTier.multiplier,
    discount: currentTier.discount,
    birthdayBonus: currentTier.birthdayBonus,
    nextTier: nextTier ? nextTier.name : null,
    nextTierThreshold: nextTier ? nextTier.threshold : null,
    progress: nextTier ? ((totalSpent - currentTier.threshold) / (nextTier.threshold - currentTier.threshold)) * 100 : 100,
  };
}

async function ensureColumns(tableName, columnsToAdd) {
  const existingColumns = await allRaw(`PRAGMA table_info(${tableName})`);
  const existingNames = new Set(existingColumns.map((col) => col.name));
  for (const [name, definition] of columnsToAdd) {
    if (!existingNames.has(name)) {
      await runRaw(`ALTER TABLE ${tableName} ADD COLUMN ${name} ${definition}`);
      console.log(`Added missing column '${name}' to '${tableName}' table.`);
    }
  }
}

async function initializeDatabase() {
  try {
    await runRaw('PRAGMA foreign_keys = ON');

    // 1. Create Users Table
    await runRaw(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uid TEXT UNIQUE,
        fullName TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        phone TEXT,
        dob TEXT,
        gender TEXT,
        password TEXT NOT NULL,
        membershipTier TEXT DEFAULT 'Regular',
        points INTEGER NOT NULL DEFAULT 0,
        totalSpent REAL NOT NULL DEFAULT 0,
        avatarUrl TEXT,
        role TEXT DEFAULT 'user',
        resetToken TEXT,
        resetTokenExpiry TEXT,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add missing columns for existing SQLite DBs
    await ensureColumns('users', [
      ['uid', 'TEXT'],
      ['role', "TEXT DEFAULT 'user'"],
      ['points', 'INTEGER NOT NULL DEFAULT 0'],
      ['totalSpent', 'REAL NOT NULL DEFAULT 0'],
      ['resetToken', 'TEXT'],
      ['resetTokenExpiry', 'TEXT'],
    ]);

    // Ensure all existing users have UIDs and enforce uniqueness
    await backfillUids();
    await runRaw('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_uid ON users(uid)');
    // Ensure default admin exists
    await seedAdmin();

    // 2. Create Transactions Table
    await runRaw(`
      CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL,
        description TEXT NOT NULL,
        pointsChange INTEGER NOT NULL,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (userId) REFERENCES users(id)
      )
    `);

    // 3. Create Rewards Table
    await runRaw(`
      CREATE TABLE IF NOT EXISTS rewards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        cost INTEGER NOT NULL
      )
    `);

    // Seed Rewards if empty
    const rewardsResult = await getRaw('SELECT COUNT(*) as count FROM rewards');
    if (rewardsResult.count === 0) {
      const rewardsData = [
        ['Free Regular Milktea', 'Any regular series milktea, medium size.', 100],
        ['Free Coffee Upgrade', 'Upgrade any coffee drink to Venti.', 80],
        ['Free Add-on', 'Any add-on topping for free.', 50],
        ['Free Cream Cheese Milktea', 'Any flavor from the Cream Cheese Series.', 150],
        ['Free Premium Drink', 'Any drink from the Premium Series.', 200],
        ['Free Signature Drink', 'Any Signature Drink, Venti size.', 250],
      ];
      for (const reward of rewardsData) {
        await runRaw('INSERT INTO rewards (title, description, cost) VALUES (?, ?, ?)', reward);
      }
      console.log('Populated rewards table with initial data.');
    }

    // 4. Create Orders Table
    await runRaw(`
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER,
        items TEXT NOT NULL,
        totalAmount REAL NOT NULL,
        pointsAwarded INTEGER NOT NULL,
        pointsUsed INTEGER NOT NULL DEFAULT 0,
        status TEXT DEFAULT 'pending',
        type TEXT NOT NULL,
        redemptionCode TEXT UNIQUE,
        isRedeemed INTEGER DEFAULT 0,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (userId) REFERENCES users(id)
      )
    `);

    // Add pointsUsed column if missing (migration for existing SQLite DBs)
    await ensureColumns('orders', [
      ['pointsUsed', 'INTEGER NOT NULL DEFAULT 0'],
    ]);

    // 5. Create Products Table
    await runRaw(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        category TEXT,
        subcategory TEXT,
        sizes TEXT,
        rating REAL,
        badge TEXT,
        image TEXT
      )
    `);

    // Add new columns if missing (migration for existing SQLite DBs)
    await ensureColumns('products', [
      ['subcategory', 'TEXT'],
      ['sizes', 'TEXT'],
    ]);

    // Seed Products if empty
    const productsResult = await getRaw('SELECT COUNT(*) as count FROM products');
    if (productsResult.count === 0) {
      await seedProducts();
    }
  } catch (err) {
    console.error('Database initialization error:', err);
    throw err;
  }
}

async function seedProducts() {
  // ==========================================
  // ESPRESSO COFFEE
  // ==========================================
  const espressoCoffee = [
    ['Iced Americano', 'Classic iced americano.', 135, 'Coffee', 'Espresso Coffee', '{"Venti":135}', 4.5, null, null],
    ['White Americano / Barista Drink', 'Smooth white americano.', 140, 'Coffee', 'Espresso Coffee', '{"Venti":140}', 4.4, null, null],
    ['Iced Café Latte', 'Espresso with cold milk over ice.', 148, 'Coffee', 'Espresso Coffee', '{"Venti":148}', 4.6, null, null],
    ['Iced Mocha', 'Espresso, chocolate, and milk.', 148, 'Coffee', 'Espresso Coffee', '{"Venti":148}', 4.7, 'Popular', null],
    ['Iced Spanish Latte', 'Sweetened condensed milk latte.', 148, 'Coffee', 'Espresso Coffee', '{"Venti":148}', 4.8, 'Bestseller', null],
    ['Iced Matcha Dark Latte', 'Matcha and espresso combined.', 158, 'Coffee', 'Espresso Coffee', '{"Venti":158}', 4.6, null, null],
  ];

  // ==========================================
  // ICED LATTE (NON-COFFEE)
  // ==========================================
  const icedLatteNonCoffee = [
    ['Signature Iced Chocolate', 'Rich iced chocolate drink.', 130, 'Coffee', 'Iced Latte (Non-Coffee)', '{"Venti":130}', 4.5, null, null],
    ['Iced Matcha Dark Latte', 'Non-coffee matcha dark latte.', 138, 'Coffee', 'Iced Latte (Non-Coffee)', '{"Venti":138}', 4.6, null, null],
    ['Ube Latte', 'Creamy purple ube latte.', 148, 'Coffee', 'Iced Latte (Non-Coffee)', '{"Venti":148}', 4.7, null, null],
    ['Matcha Latte', 'Classic iced matcha latte.', 148, 'Coffee', 'Iced Latte (Non-Coffee)', '{"Venti":148}', 4.8, 'Popular', null],
  ];

  // ==========================================
  // HOT COFFEE
  // ==========================================
  const hotCoffee = [
    ['Americano', 'Classic hot americano.', 110, 'Coffee', 'Hot Coffee', '{"Grande":110}', 4.3, null, null],
    ['White Americano', 'Smooth hot white americano.', 130, 'Coffee', 'Hot Coffee', '{"Grande":130}', 4.4, null, null],
    ['Latte', 'Classic hot espresso latte.', 148, 'Coffee', 'Hot Coffee', '{"Grande":148}', 4.6, null, null],
    ['Matcha Latte (Non-Coffee)', 'Warm matcha milk latte.', 148, 'Coffee', 'Hot Coffee', '{"Grande":148}', 4.7, null, null],
  ];

  // Combine all categories
  const allProducts = [
    ...espressoCoffee, ...icedLatteNonCoffee, ...hotCoffee,
  ];

  const sql = 'INSERT INTO products (name, description, price, category, subcategory, sizes, rating, badge, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';

  for (const product of allProducts) {
    await runRaw(sql, product);
  }

  console.log(`Populated products table with ${allProducts.length} items.`);
}

async function backfillUids() {
  const rows = await allRaw('SELECT id FROM users WHERE uid IS NULL');

  if (rows.length > 0) {
    console.log(`Found ${rows.length} users without UID. Backfilling...`);
    for (const row of rows) {
      await runRaw('UPDATE users SET uid = ? WHERE id = ?', [crypto.randomUUID(), row.id]);
    }
    console.log('Backfill complete.');
  }
}

async function seedAdmin() {
  const row = await getRaw("SELECT id FROM users WHERE role = 'admin'");
  if (!row) {
    console.log('No admin user found. Creating default admin...');
    const password = 'admin';
    const saltRounds = 10;
    const hash = await bcrypt.hash(password, saltRounds);

    await runRaw(
      'INSERT INTO users (uid, fullName, email, password, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), 'Admin User', 'admin@insteag.com', hash, 'admin', new Date().toISOString()]
    );
    console.log('Default admin user created: admin@insteag.com / admin');
  } else {
    console.log('Admin user already exists.');
  }
}

module.exports = {
  db: sqliteDb,
  query,
  get,
  all,
  run,
  ready,
  close,
  calculateTier,
  seedProducts,
  TIERS,
};