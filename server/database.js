/* eslint-disable no-undef */
const { Pool } = require('pg');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
require('dotenv').config();

// Initialize PostgreSQL connection pool using Supabase URI
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.connect((err, client, release) => {
  if (err) {
    return console.error('Error acquiring client', err.stack);
  }
  console.log('Connected to the PostgreSQL database.');

  initializeDatabase(client)
    .then(() => release())
    .catch((err) => {
      console.error('Error initializing database:', err);
      release();
    });
});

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

async function initializeDatabase(client) {
  try {
    // 1. Create Users Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        uid UUID UNIQUE,
        "fullName" VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        phone VARCHAR(50),
        dob DATE,
        gender VARCHAR(50),
        password VARCHAR(255) NOT NULL,
        "membershipTier" VARCHAR(50) DEFAULT 'Regular',
        points INTEGER NOT NULL DEFAULT 0,
        "totalSpent" NUMERIC NOT NULL DEFAULT 0,
        "avatarUrl" TEXT,
        role VARCHAR(50) DEFAULT 'user',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add totalSpent column if it doesn't exist (migration for existing DBs)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE users ADD COLUMN IF NOT EXISTS "totalSpent" NUMERIC NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS "resetToken" VARCHAR(255);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS "resetTokenExpiry" TIMESTAMP WITH TIME ZONE;
      EXCEPTION WHEN others THEN NULL;
      END $$;
    `);

    // Ensure all existing users have UIDs
    await backfillUids(client);
    // Ensure default admin exists
    await seedAdmin(client);

    // 2. Create Transactions Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id SERIAL PRIMARY KEY,
        "userId" INTEGER NOT NULL REFERENCES users(id),
        description TEXT NOT NULL,
        "pointsChange" INTEGER NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 3. Create Rewards Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS rewards (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        cost INTEGER NOT NULL
      )
    `);

    // Seed Rewards if empty
    const rewardsResult = await client.query('SELECT COUNT(*) FROM rewards');
    if (parseInt(rewardsResult.rows[0].count, 10) === 0) {
      const rewardsData = [
        ['Free Regular Milktea', 'Any regular series milktea, medium size.', 100],
        ['Free Coffee Upgrade', 'Upgrade any coffee drink to Venti.', 80],
        ['Free Add-on', 'Any add-on topping for free.', 50],
        ['Free Cream Cheese Milktea', 'Any flavor from the Cream Cheese Series.', 150],
        ['Free Premium Drink', 'Any drink from the Premium Series.', 200],
        ['Free Signature Drink', 'Any Signature Drink, Venti size.', 250],
      ];
      for (const reward of rewardsData) {
        await client.query('INSERT INTO rewards (title, description, cost) VALUES ($1, $2, $3)', reward);
      }
      console.log('Populated rewards table with initial data.');
    }

    // 4. Create Orders Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        "userId" INTEGER REFERENCES users(id),
        items JSONB NOT NULL,
        "totalAmount" NUMERIC NOT NULL,
        "pointsAwarded" INTEGER NOT NULL,
        "pointsUsed" INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(50) DEFAULT 'pending',
        type VARCHAR(50) NOT NULL,
        "redemptionCode" UUID UNIQUE,
        "isRedeemed" BOOLEAN DEFAULT false,
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add pointsUsed column if it doesn't exist (migration)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS "pointsUsed" INTEGER NOT NULL DEFAULT 0;
      EXCEPTION WHEN others THEN NULL;
      END $$;
    `);

    // 5. Create Products Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        price NUMERIC NOT NULL,
        category VARCHAR(100),
        subcategory VARCHAR(100),
        sizes JSONB,
        rating NUMERIC,
        badge VARCHAR(50),
        image TEXT
      )
    `);

    // Add new columns if missing (migration for existing DBs)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE products ADD COLUMN IF NOT EXISTS subcategory VARCHAR(100);
        ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes JSONB;
      EXCEPTION WHEN others THEN NULL;
      END $$;
    `);

    // Seed Products if empty
    const productsResult = await client.query('SELECT COUNT(*) FROM products');
    if (parseInt(productsResult.rows[0].count, 10) === 0) {
      await seedProducts(client);
    }

  } catch (err) {
    console.error('Database initialization error:', err);
    throw err;
  }
}

async function seedProducts(client) {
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

  const sql = 'INSERT INTO products (name, description, price, category, subcategory, sizes, rating, badge, image) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)';

  for (const product of allProducts) {
    await client.query(sql, product);
  }

  console.log(`Populated products table with ${allProducts.length} items.`);
}

async function backfillUids(client) {
  const result = await client.query('SELECT id FROM users WHERE uid IS NULL');
  const rows = result.rows;

  if (rows.length > 0) {
    console.log(`Found ${rows.length} users without UID. Backfilling...`);
    for (const row of rows) {
      await client.query('UPDATE users SET uid = $1 WHERE id = $2', [crypto.randomUUID(), row.id]);
    }
    console.log("Backfill complete.");
  }
}

async function seedAdmin(client) {
  const result = await client.query("SELECT id FROM users WHERE role = 'admin'");
  if (result.rows.length === 0) {
    console.log("No admin user found. Creating default admin...");
    const password = 'admin';
    const saltRounds = 10;
    const hash = await bcrypt.hash(password, saltRounds);

    await client.query(
      `INSERT INTO users (uid, "fullName", email, password, role) VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), 'Admin User', 'admin@insteag.com', hash, 'admin']
    );
    console.log("Default admin user created: admin@insteag.com / admin");
  } else {
    console.log("Admin user already exists.");
  }
}

module.exports = {
  query: (text, params) => pool.query(text, params),
  calculateTier,
  seedProducts,
  TIERS,
};