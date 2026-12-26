<div align="center">

<a href="https://vanshnt.github.io/RentIT/">
  <img src="./docs/assets/hero-banner.svg" alt="RentIt — Own less. Experience more. Peer-to-peer tech rental marketplace" width="100%" />
</a>

<br />
<br />

# rentIT

### *Own less. Experience more.*

A full-stack peer-to-peer technology marketplace where users **rent**, **negotiate**, **buy**, and **list** laptops, cameras, gaming consoles, and projectors — backed by depreciation-aware fair pricing, in-chat offer negotiation, and delivery-triggered rental periods.

<br />

<a href="https://vanshnt.github.io/RentIT/"><strong>Live Storefront ↗</strong></a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="https://github.com/vanshnt/RentIT"><strong>GitHub Repository ↗</strong></a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="./docs/ARCHITECTURE.md"><strong>Architecture Notes</strong></a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="./CONTRIBUTING.md"><strong>Contributing</strong></a>

<br />
<br />

[Product Showcase](#product-showcase) · [How It Works](#how-it-works) · [Capabilities](#core-capabilities) · [Screenshots](#live-application-gallery) · [Architecture](#architecture--tech-stack) · [Setup](#installation--local-setup) · [Roadmap](#roadmap--implementation-status)

</div>

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## Product Showcase

RentIt pairs an editorial storefront (`#101815` obsidian forest & `#aaf5a2` mint-neon) with real marketplace economics. Every seeded listing supports both **15–180 day rentals** and **direct purchase**, while a non-linear duration curve keeps multi-month rentals proportionally affordable.

<div align="center">
  <img src="./docs/assets/product-showcase.svg" alt="RentIt Hardware Categories and Dynamic Duration Curve" width="100%" />
</div>

<br />

| Category | Seeded Flagship Gear | Key Spec Schema | Starting Rate |
| :--- | :--- | :--- | :--- |
| **Laptops** | MacBook Air 13″ (M3), ThinkPad X1 Carbon Gen 12, ROG Zephyrus G14 | Processor, RAM, Storage, GPU, Screen Size | From `₹235/day` |
| **Cameras** | Sony a7 IV, Canon EOS R6 Mark II, Fujifilm X-T5 | Sensor, Megapixels, Lens/Mount, Video, Power/Media | From `₹365/day` |
| **Gaming Consoles** | PlayStation 5, Xbox Series X, Nintendo Switch OLED | Play Style, Storage, Video Output, Controllers | From `₹80/day` |
| **Projectors** | Epson Home Cinema 1080, BenQ TH575, Anker Nebula Capsule 3 | Resolution, Brightness, Tech, Connectivity, Throw | From `₹110/day` |

> **Curated Setup Bundles:** RentIt also ships category-matched kits (`offers.html`) — *Student Study & Dev Setup*, *Gaming Night Console Setup*, *Photography & Video Shoot Setup*, and *Presentation & Cinema Setup* — with bundle discounts (`15%–20%`) and interactive 15–180 day pricing previews.

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## How It Works

RentIt connects renters and hardware owners through a unified workflow where chat negotiation, order approval, delivery confirmation, and deposit settlement share one transactional pipeline.

<div align="center">
  <img src="./docs/assets/workflow-dual.svg" alt="Dual-Sided Marketplace Workflow for Renters and Listers" width="100%" />
</div>

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## Core Capabilities

Each feature below is verified directly against the Django REST API and storefront runtime.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>1. Fair Pricing Assistant &amp; 3-Angle Listing</h3>
      <p>
        Implemented in <code>Backend/devices/pricing.py</code> and <code>list-device.html</code>. Owners enter market value, age in months, and condition (<code>NEW</code> through <code>FAIR</code>) to calculate:
      </p>
      <ul>
        <li>Depreciated hardware value (bounded at 35% residual floor)</li>
        <li>Recommended daily, 15-day (<code>0.58×</code> month), and 30-day rates</li>
        <li>Refundable security deposit (15%–18% by category)</li>
        <li>Hard ceiling (<code>maxAllowedDaily</code>) rejecting overpriced listings</li>
        <li>Mandatory <code>&ge; 3</code> photo upload validated via Pillow (JPG/PNG/WEBP &le; 5 MB)</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>2. Discovery &amp; Same-Category Comparison</h3>
      <p>
        Implemented across <code>products.html</code>, <code>compare.html</code>, and <code>/api/compare</code>. Renters browse without signing in and narrow gear using:
      </p>
      <ul>
        <li>Instant search across device title, specs, and category</li>
        <li>Daily ₹ rate filters, category tabs, and 4 sort modes</li>
        <li>Strict same-category spec comparison for up to 3 devices</li>
        <li>Automated "Best value" rate highlighting across 15-day &amp; 30-day tiers</li>
        <li>Wishlist persistence via <code>WishlistItem</code></li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>3. Unified Chat &amp; Price Negotiation</h3>
      <p>
        Implemented in <code>Backend/accounts/views.py</code> (<code>Conversation</code> &amp; <code>ChatMessage</code>) and the <code>Messages</code> tab in <code>account.html</code>:
      </p>
      <ul>
        <li>One dedicated thread per <code>(renter, lister, device)</code></li>
        <li>Structured <code>NEGOTIATION_REQUEST</code> cards with proposed ₹/day &amp; duration</li>
        <li>Lister actions: <strong>Accept</strong>, <strong>Decline</strong>, or <strong>Counteroffer</strong></li>
        <li>One-click <code>POST /api/chat/place-order</code> converts accepted offers into bookings</li>
        <li>Automatic <code>RENTAL_EVENT</code> logging &amp; unread notification counters</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>4. Delivery-Triggered Rentals &amp; Wallet Ledger</h3>
      <p>
        Implemented in <code>Backend/orders/views.py</code> and <code>Backend/payments/views.py</code>:
      </p>
      <ul>
        <li><strong>Clock starts on delivery:</strong> <code>start_date</code> remains <code>null</code> until the <code>deliver</code> action fires</li>
        <li><code>select_for_update()</code> row locks prevent double-booking a single unit</li>
        <li>Approving a request auto-declines competing pending orders &amp; refunds wallets</li>
        <li>Promo codes (<code>RENT10</code>, <code>WEEKEND15</code>) + non-withdrawable wallet balance</li>
        <li>HMAC-SHA256 verified checkout &amp; automated security deposit settlement on return</li>
      </ul>
    </td>
  </tr>
</table>

<br />

<div align="center">
  <img src="./docs/assets/negotiation-lifecycle.svg" alt="In-Chat Negotiation Thread and Delivery-Triggered Order State Machine" width="100%" />
</div>

<br />

<details>
<summary><strong>Additional Verified Platform Features: Authentication, Support Tickets &amp; Admin CMS Console</strong></summary>
<br />

- **Authentication & RBAC (`accounts/`):** Custom email-first `User` model (`CUSTOMER`, `ADMIN`, `SUPERADMIN`) supporting Django session cookies + `X-CSRFToken` as well as SimpleJWT (`/api/token/`, `/api/token/refresh/`).
- **8-Tab Account Workspace (`account.html`):** Unified view for `Dashboard`, `My rentals`, `My orders` (with owner incoming request controls), `My listings`, `Wishlist`, `Messages`, `Notifications`, `Profile`, and `Wallet`.
- **Admin & Superadmin Console (`admin.html`):** Fail-closed `/api/admin/me` verification, catalog metrics, device CRUD/moderation, live `SiteConfiguration` CMS editor (storefront hero copy, category cards, maintenance banner), and Superadmin user role management.
- **Help Center & Support (`help.html`, `disputes/`):** Filterable FAQs and persistent `SupportTicket` submission via `POST /api/support`.

</details>

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## Live Application Gallery

Genuine screenshots captured directly from the running RentIt application (`1440×900`):

<table>
  <tr>
    <td width="50%" align="center">
      <a href="./docs/assets/screenshots/01-homepage.png">
        <img src="./docs/assets/screenshots/01-homepage.png" alt="RentIt Homepage Hero and Category Showcase" width="100%" />
      </a>
      <br />
      <sub><strong>Homepage</strong> — Signature dark obsidian hero, floating gear showcase &amp; category entry</sub>
    </td>
    <td width="50%" align="center">
      <a href="./docs/assets/screenshots/02-products-discovery.png">
        <img src="./docs/assets/screenshots/02-products-discovery.png" alt="RentIt Product Discovery and Filtering" width="100%" />
      </a>
      <br />
      <sub><strong>Product Discovery</strong> — Search, category sidebar, daily ₹ filters &amp; quick cart actions</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="./docs/assets/screenshots/03-device-details.png">
        <img src="./docs/assets/screenshots/03-device-details.png" alt="RentIt Device Details and Rental Calculator" width="100%" />
      </a>
      <br />
      <sub><strong>Device Details</strong> — Multi-tier pricing, 15d–6m date calculator, negotiate &amp; buy now</sub>
    </td>
    <td width="50%" align="center">
      <a href="./docs/assets/screenshots/09-messages-negotiation.png">
        <img src="./docs/assets/screenshots/09-messages-negotiation.png" alt="RentIt Unified Inbox and Price Negotiation Card" width="100%" />
      </a>
      <br />
      <sub><strong>Messages &amp; Negotiations</strong> — Unified renter/owner inbox with structured ₹/day offer cards</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="./docs/assets/screenshots/07-list-device.png">
        <img src="./docs/assets/screenshots/07-list-device.png" alt="RentIt List Device and Fair Pricing Assistant" width="100%" />
      </a>
      <br />
      <sub><strong>Listing Creation</strong> — Live Fair Pricing Assistant calculating rates &amp; deposit from age/value</sub>
    </td>
    <td width="50%" align="center">
      <a href="./docs/assets/screenshots/08-account-dashboard.png">
        <img src="./docs/assets/screenshots/08-account-dashboard.png" alt="RentIt User Account Dashboard" width="100%" />
      </a>
      <br />
      <sub><strong>User Dashboard</strong> — Rentals, incoming owner requests, listings, wishlist &amp; wallet balance</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>View More Screens: Side-by-Side Comparison, Setup Bundles &amp; Rental Cart Checkout</strong></summary>
<br />

<table>
  <tr>
    <td width="33.3%" align="center">
      <a href="./docs/assets/screenshots/04-compare-devices.png">
        <img src="./docs/assets/screenshots/04-compare-devices.png" alt="Same-Category Device Comparison" width="100%" />
      </a>
      <br />
      <sub><strong>Compare Devices</strong> — Same-category spec &amp; rate comparison</sub>
    </td>
    <td width="33.3%" align="center">
      <a href="./docs/assets/screenshots/05-deals-bundles.png">
        <img src="./docs/assets/screenshots/05-deals-bundles.png" alt="Setup Bundles and Promo Codes" width="100%" />
      </a>
      <br />
      <sub><strong>Deals &amp; Bundles</strong> — Accessory kits, slider &amp; promo codes</sub>
    </td>
    <td width="33.3%" align="center">
      <a href="./docs/assets/screenshots/06-cart-checkout.png">
        <img src="./docs/assets/screenshots/06-cart-checkout.png" alt="Rental Cart and Promo Checkout" width="100%" />
      </a>
      <br />
      <sub><strong>Cart &amp; Checkout</strong> — Delivery-start quote, deposit &amp; promos</sub>
    </td>
  </tr>
</table>

</details>

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## Architecture &amp; Tech Stack

RentIt decouples a lightweight static storefront (`Frontend/`, deployed on GitHub Pages) from a modular Django + DRF backend (`Backend/`, configured for Render with WhiteNoise, Gunicorn, and adaptive SQLite/MySQL/PostgreSQL support).

<div align="center">
  <img src="./docs/assets/architecture.svg" alt="RentIt System Architecture Diagram" width="100%" />
</div>

<br />

| Layer | Technologies &amp; Verified Packages | Purpose |
| :--- | :--- | :--- |
| **Frontend UI** | `HTML5`, `CSS3`, `Vanilla JavaScript (ES6)`, `Inter` &amp; `IBM Plex Mono` | 12 storefront/console pages, XSS escaping, CSRF adapter &amp; offline fallback |
| **Backend API** | `Python 3.13`, `Django 6.1.3`, `Django REST Framework 3.18.3` | 7 domain apps (`accounts`, `devices`, `orders`, `payments`, `delivery`, `disputes`, `reviews`) |
| **Authentication** | `Django SessionAuth`, `djangorestframework_simplejwt 5.5.1`, `PyJWT 2.15.1` | Cookie + `X-CSRFToken` auth, JWT endpoints (`/api/token/`), 3-tier RBAC |
| **Databases** | `SQLite` (local fallback), `MySQL` (`PyMySQL 1.2.4`), `PostgreSQL` (`psycopg 3.3.10`, `dj-database-url 3.2.0`) | Dynamic engine switching via `DATABASE_URL` or `DB_NAME` |
| **Media &amp; Images** | `Pillow 13.0.0`, `cloudinary 1.49.0` | Server-side image validation (`≤ 5 MB`) with local or Cloudinary persistence |
| **Payments &amp; Security** | `HMAC-SHA256` verification, `django-cors-headers 4.9.0`, `Razorpay` env hooks | Signed checkout/wallet top-up verification &amp; cross-origin cookie controls |
| **Deployment &amp; CI** | `gunicorn 27.0.1`, `whitenoise 6.12.0`, `GitHub Actions`, `Render` (`render.yaml`) | Automated JS/Python CI checks, GitHub Pages deploy &amp; Render WSGI hosting |

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## Installation &amp; Local Setup

### Prerequisites

- **Python** `3.13+` (recommended, matches `render.yaml` &amp; CI)
- **Node.js** `22+` (for syntax checks and frontend unit tests)
- **Database (optional):** SQLite works out-of-the-box with zero configuration; MySQL `8+` or PostgreSQL can be enabled via `Backend/.env`.

### 1. Clone &amp; Configure Environment

```bash
git clone https://github.com/vanshnt/RentIT.git
cd RentIT
```

Copy the environment template if you want custom database, Razorpay, or Cloudinary settings (leave `DB_NAME` and `DATABASE_URL` empty to use local SQLite):

```bash
cp Backend/.env.example Backend/.env
```

<details>
<summary><strong>Sample <code>Backend/.env</code> (Safe Local &amp; Optional Cloud Variables)</strong></summary>

```env
# Leave blank for zero-config local SQLite, or set DATABASE_URL / DB_* for Postgres or MySQL
DATABASE_URL=
DB_NAME=
DB_USER=root
DB_PASSWORD=change_me_locally
DB_HOST=127.0.0.1
DB_PORT=3306

DJANGO_SECRET_KEY=replace-with-a-random-local-secret
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:5500,http://127.0.0.1:5500
CSRF_TRUSTED_ORIGINS=http://localhost:5500,http://127.0.0.1:5500
CROSS_SITE_COOKIES=False

# Optional Payment Gateway & Cloud Image Storage
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
CLOUDINARY_URL=
CLOUDINARY_UPLOAD_FOLDER=rentit/devices
```

</details>

### 2. Backend Setup, Migrations &amp; Seeding

```bash
cd Backend
python -m venv venv
```

Activate the virtual environment:

- **Windows (PowerShell):** `.\venv\Scripts\Activate.ps1`
- **macOS / Linux:** `source venv/bin/activate`

Install dependencies, apply migrations, seed the 12 flagship devices, setup bundles, and demo/admin accounts, and start the server:

```bash
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_devices
python manage.py runserver 127.0.0.1:8000
```

> When served on port `8000`, `Frontend/script.js` automatically detects `window.location.origin` as `apiBase`, so opening **`http://127.0.0.1:8000/`** runs the complete full-stack app immediately.

### 3. Optional Standalone Frontend Server

To preview `Frontend/` independently (or test cross-origin against the Django API by setting `window.RENTIT_CONFIG.apiBase` in `Frontend/script.js`):

```bash
python -m http.server 5500 --directory Frontend
```

### 4. Verification &amp; Test Suite

Run both the Node frontend test suite (18 tests) and the Django backend test suite (22 tests):

```bash
# Frontend syntax & unit tests (from repo root)
npm run check:js
npm test

# Backend Django & DRF tests
python Backend/manage.py test accounts devices orders payments delivery tests
```

### 5. Production Build (Render Blueprint)

Production deployment is defined in [`render.yaml`](./render.yaml):

```bash
pip install -r Backend/requirements.txt
python Backend/manage.py collectstatic --no-input
python Backend/manage.py migrate
python Backend/manage.py seed_devices
gunicorn config.wsgi:application --bind 0.0.0.0:$PORT
```

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## Project Structure

```text
RentIT/
├── Frontend/                        # Static storefront & console (deployed to GitHub Pages)
│   ├── index.html                   # Landing page, hero stage & category cards
│   ├── products.html                # Catalog search, price tiers, sort & filtering
│   ├── device.html                  # Device gallery, 15–180d calculator, negotiate & buy
│   ├── compare.html                 # Category-matched side-by-side spec comparison
│   ├── offers.html                  # Curated setup bundles & promo codes
│   ├── cart.html                    # Rental bag, delivery-start quote & verified checkout
│   ├── list-device.html             # Multi-photo uploader & Fair Pricing Assistant
│   ├── account.html                 # 8-tab user dashboard, orders, wallet & unified chat
│   ├── admin.html / admin.js        # Fail-closed Admin/Superadmin CMS & moderation console
│   ├── script.js / style.css        # Storefront runtime, API adapter & design tokens
│   ├── assets/                      # Brand logo, category renders & device photography
│   └── tests/                       # Node test suite (XSS, pricing, ownership, routing)
│
├── Backend/                         # Django 6.1 + DRF backend (deployed via render.yaml)
│   ├── config/                      # Settings, adaptive DB config, root URLs, WSGI/ASGI
│   ├── accounts/                    # Custom User, RBAC, Wishlist, Notifications, Chat/Offers
│   ├── devices/                     # Category, Device, Bundle, SiteConfig & Fair Pricing Engine
│   ├── orders/                      # Booking concurrency guards, checkout & order lifecycle
│   ├── payments/                    # Wallet ledger, CheckoutSession & HMAC verification
│   ├── delivery/                    # Outbound & return delivery tracking models
│   ├── disputes/                    # Persistent Help Center SupportTicket API
│   ├── reviews/                     # App scaffold reserved for post-rental reviews
│   ├── templates/ & static/         # Django template mirror & collected static assets
│   └── manage.py                    # Django CLI entry point
│
├── docs/
│   ├── ARCHITECTURE.md              # Frontend-backend contract & folder overview
│   └── assets/                      # Animated SVG diagrams & live app screenshots
│
├── .github/workflows/               # CI (ci.yml) & GitHub Pages deployment (pages.yml)
├── package.json                     # Frontend test & syntax check scripts
└── render.yaml                      # Render production web service + PostgreSQL blueprint
```

<br />

<img src="./docs/assets/divider.svg" alt="" width="100%" />

## Roadmap &amp; Implementation Status

To keep documentation transparent for contributors and reviewers, below is the exact verification status of every major subsystem in the repository:

<div align="center">
  <img src="./docs/assets/roadmap.svg" alt="RentIt Shipped Features, Simulated Fallbacks, and Planned Roadmap" width="100%" />
</div>

<br />

<div align="center">
  <sub>Licensed under the <a href="./LICENSE">MIT License</a> · Built with Django, DRF &amp; Vanilla JavaScript · <a href="https://github.com/vanshnt/RentIT">github.com/vanshnt/RentIT</a></sub>
</div>
