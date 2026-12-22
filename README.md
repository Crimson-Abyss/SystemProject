# ☕ InsteaG — Loyalty & Rewards Platform

A full-stack loyalty and rewards web application for a coffee shop, built with **React + Vite** on the frontend and **Node.js + Express + SQLite** on the backend. Customers earn points on every purchase, climb membership tiers, redeem rewards, and place orders — all through a sleek, mobile-first interface with dark mode support.

---

## ✨ Features

### Customer App
- **Authentication** — Email/password signup & login, Google OAuth, password reset via email (Nodemailer)
- **Personalized Dashboard** — Welcome greeting, points balance, featured offers, and recent activity feed
- **Product Menu** — Browse coffee items organized by subcategory (Espresso, Iced Latte, Hot Coffee) with size/sugar customization modal
- **Cart & Checkout** — Add items, apply points as discount, order confirmation modal with single-click protection
- **Points & Tier System** — Earn points on every order (₱10 = 1 pt), with tier-based multipliers:
  | Tier | Spend Threshold | Points Multiplier | Discount | Birthday Bonus |
  |------|----------------:|:-----------------:|:--------:|:--------------:|
  | Regular | ₱0 | 1× | 0% | — |
  | Silver | ₱2,000 | 1.5× | 5% | 50 pts |
  | Gold | ₱5,000 | 2× | 10% | 100 pts |
  | Platinum | ₱15,000 | 3× | 15% | 200 pts |
- **Rewards Catalog** — Redeem points for free drinks, upgrades, and add-ons
- **QR Code Scanner** — Scan in-store QR codes to claim points from walk-in purchases
- **Transaction History** — Chronological log of all point changes
- **Profile Management** — View/edit profile, upload custom avatar, data masking for PII display
- **Responsive Design** — Mobile-first layout with glassmorphism UI, dark/light theme toggle

### Admin Panel
- **Dashboard Analytics** — Total revenue, orders, and registered users at a glance
- **POS System** — Create in-store orders with auto-generated QR redemption codes
- **Order Management** — View all orders, confirm app orders to trigger point awards and tier upgrades
- **Product Management** — Full CRUD for the product catalog (add, edit, delete items)
- **Rewards Management** — Full CRUD for the rewards catalog
- **User Management** — View all registered users with tier info
- **Sales Export** — Download order data as XLSX spreadsheets (via SheetJS)
- **Protected Routes** — Admin-only access with role-based route guards

### Security
- **AES-256-CBC Encryption** — Names and emails encrypted at the database level
- **Password Hashing** — bcrypt with salt rounds
- **JWT Authentication** — Token-based session management with 1-hour expiry
- **Input Validation** — 20-char alphanumeric username limit, no spaces in passwords
- **Email Enumeration Prevention** — Forgot-password endpoint returns generic responses

---

## 🛠️ Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | [React 19](https://react.dev/), [Vite 7](https://vitejs.dev/), [Tailwind CSS 4](https://tailwindcss.com/), [React Router 7](https://reactrouter.com/) |
| **UI** | [React Icons](https://react-icons.github.io/react-icons/), [Recharts](https://recharts.org/) (analytics), [QRCode.react](https://github.com/zpao/qrcode.react), [@yudiel/react-qr-scanner](https://github.com/yudielcurbelo/react-qr-scanner) |
| **Backend** | [Node.js](https://nodejs.org/), [Express 5](https://expressjs.com/) |
| **Database** | [SQLite](https://www.sqlite.org/) (`sqlite3`, stored in `server/database.db`) |
| **Auth** | [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken), [bcrypt](https://github.com/kelektiv/node.bcrypt.js), [Google Auth Library](https://github.com/googleapis/google-auth-library-nodejs), [@react-oauth/google](https://github.com/MohamedAttaallah/react-oauth) |
| **Email** | [Nodemailer](https://nodemailer.com/) (Gmail SMTP) |
| **Export** | [SheetJS (xlsx)](https://sheetjs.com/) |
| **Hosting** | [Vercel](https://vercel.com/) (frontend + serverless API) |

---

## 📁 Project Structure

```
system-project/
├── api/                    # Vercel serverless function entry
│   └── index.js
├── server/                 # Express backend (local dev)
│   ├── index.js            # API routes & middleware
│   ├── database.js         # SQLite init, schema, migrations, seeds, tier logic
│   ├── database.db         # SQLite database file (created/migrated automatically)
│   └── .env                # Environment variables (not committed)
├── src/
│   ├── App.jsx             # Router & provider setup
│   ├── main.jsx            # React entry point
│   ├── index.css           # Global styles
│   ├── components/
│   │   ├── Landing.jsx         # Public landing page
│   │   ├── Login.jsx           # Email/password + Google login
│   │   ├── Signup.jsx          # Registration form
│   │   ├── ForgotPassword.jsx  # Password reset request
│   │   ├── ResetPassword.jsx   # Password reset form
│   │   ├── AppLayout.jsx       # Authenticated layout shell
│   │   ├── Sidebar.jsx         # Navigation sidebar
│   │   ├── Homescreen.jsx      # Customer dashboard
│   │   ├── Products.jsx        # Product catalog & customization
│   │   ├── Cart.jsx            # Shopping cart & checkout
│   │   ├── Rewards.jsx         # Rewards catalog & redemption
│   │   ├── QRScreen.jsx        # QR code display
│   │   ├── ClaimPoints.jsx     # QR scan points claim
│   │   ├── Profilescreen.jsx   # User profile
│   │   ├── Locations.jsx       # Store locations
│   │   ├── AdminLogin.jsx      # Admin authentication
│   │   ├── LoadingScreen.jsx   # Lazy-load fallback
│   │   ├── SkeletonLoader.jsx  # Content placeholder
│   │   ├── ThemeContext.jsx     # Dark/light theme provider
│   │   ├── UserContext.jsx      # Auth state provider
│   │   ├── CartContext.jsx      # Cart state provider
│   │   └── admin/
│   │       ├── AdminAnalytics.jsx  # Revenue & order charts
│   │       ├── AdminProducts.jsx   # Product CRUD
│   │       ├── AdminUsers.jsx      # User management
│   │       ├── OrderManagement.jsx # Order processing
│   │       ├── POSSystem.jsx       # Point-of-sale interface
│   │       └── ReceiptModal.jsx    # Order receipt display
│   └── pages/
│       └── AdminDashboard.jsx  # Admin panel layout
├── public/                 # Static assets
├── index.html              # HTML entry point
├── vite.config.js          # Vite configuration
├── tailwind.config.cjs     # Tailwind CSS configuration
├── vercel.json             # Vercel deployment rewrites
└── package.json
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18+
- **npm** v9+

### Installation

1. **Clone the repository**
   ```sh
   git clone https://github.com/Crimson-Abyss/SystemProject.git
   cd system-project
   ```

2. **Install dependencies**
   ```sh
   # Frontend
   npm install

   # Backend
   cd server
   npm install
   cd ..
   ```

3. **Configure environment variables**

   Create `server/.env` with the following:
   ```env
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-app-password
   CLIENT_URL=http://localhost:5173
   # Optional: override default server/database.db path
   # SQLITE_DB_PATH=/path/to/database.db
   ```

   > **Note:** For Gmail, use an [App Password](https://support.google.com/accounts/answer/185833) rather than your account password.

### Running Locally

**Option 1 — Run both servers concurrently:**
```sh
npm run dev:all
```

**Option 2 — Run separately:**
```sh
# Terminal 1: Backend (http://localhost:3002)
npm run server

# Terminal 2: Frontend (http://localhost:5173)
npm run dev
```

The SQLite database file (`server/database.db`), schema, migrations, and seed data (products, rewards, admin account) are created and applied automatically on first server start.

### Default Admin Credentials

| Field | Value |
|-------|-------|
| Email | `admin@insteag.com` |
| Password | `admin` |

> ⚠️ **Change these credentials immediately in production.**

---

## 🌐 Deployment

The project includes a `vercel.json` configuration for frontend + serverless API routing, though **SQLite uses a local file (`server/database.db`)** and is best suited for local or persistent-disk hosting rather than ephemeral serverless environments (where filesystem writes are not persisted across invocations).

Set the email environment variables from `server/.env` in your hosting environment.

---

## 📄 License

This project is unlicensed. You are free to use, modify, and distribute it as you see fit.
