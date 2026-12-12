# CraveSphere — Smart Food Ordering & Delivery Platform

**Final Year CSE Major Project** built with **HTML5, CSS3, Vanilla JavaScript**, **Python (Flask)** REST API, and **MySQL (3NF Relational Database)**.

---

## Architecture Overview

- **Frontend (`frontend/`)**: Pure HTML5, CSS3, and Vanilla ES6+ JavaScript (no external frontend frameworks)
  - `index.html`: Interactive home page with 3D mouse-tilt hero feast, live dish search dropdown, category spotlight filters, interactive delivery workflow simulator, and copyable promo codes.
  - `register.html` & `login.html`: Customer registration & login pages with live password strength meter, show/hide toggles, PBKDF2 password hashing, and JWT session auth.
  - `order.html`: Full menu explorer with live search, Veg/Non-Veg filter, sorting, quick-view nutrition modal, and sticky real-time shopping cart with free-delivery progress & promo codes.
  - `payment.html`: Checkout page with pre-filled customer address, 4 payment methods (UPI/QR, 3D-flipping Card preview, NetBanking, Cash on Delivery), atomic MySQL order creation, live 4-stage delivery tracker, and printable invoice.
  - `orders.html`: Customer order history & MySQL payment transaction ledger.
- **Backend (`backend/`)**: Python Flask REST API (`app.py`, `db.py`) using `mysql-connector-python` connection pooling, server-side price verification, and transactional MySQL commits.
- **Database (`database/`)**: Normalized 3NF MySQL schema (`schema.sql`), 9 signature dishes (`seed.sql`), and automated setup script (`setup_db.py`).

---

## MySQL Database Schema (`food_delivery_db`)

1. `customers` — Customer profile, hashed password, and delivery address (`customer_id` PK)
2. `menu_items` — Dish catalog, prices, veg/non-veg flags, ratings, calories, and local image paths (`item_id` PK)
3. `orders` — Order header, promo code, tax, delivery fee, total, and delivery status (`order_id` PK, `customer_id` FK)
4. `order_items` — Line items per order (`order_item_id` PK, `order_id` FK, `item_id` FK)
5. `payments` — Payment method, masked details, transaction reference, and status (`payment_id` PK, `order_id` FK, `customer_id` FK)

---

## Setup & Run Instructions (macOS)

### 1. Start Your Local MySQL Server
Make sure MySQL is running on your Mac:
- Open **System Settings → MySQL** and click **Start MySQL Server**, **OR** run in Terminal:
  ```bash
  sudo /usr/local/mysql/support-files/mysql.server start
  ```

### 2. Configure Database Credentials
Setup .env: Copy .env.example to .env and fill in the real passwords/API keys.
    * Mac/Linux: cp .env.example .env
    * Windows: copy .env.example .env
```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_root_password
MYSQL_DATABASE=food_delivery_db
FLASK_PORT=5050
```

### 3. Create & Activate venv:
* Mac/Linux:
```bash
python3 -m venv venv
source venv/bin/activate
```
* Windows (PowerShell):
```bash
powershellpython -m venv venv; .\venv\Scripts\Activate.ps1
```
*(Alternatively, you can pass credentials directly: `python database/setup_db.py --user root --password YOUR_PASSWORD` or import `database/schema.sql` and `database/seed.sql` inside MySQL Workbench.)*


### 4. Install Libraries
```bash
pip install -r requirements.txt
```
### 5. Initialize database schema
```bash
python database/setup_db.py
```

### 6. Start the Flask Server
```bash
python backend/app.py
```
Then open **http://127.0.0.1:5050** in your browser!

---

## Demo Account & Promo Codes
- **Demo Customer**: `demo@cravesphere.com` / `Demo@123` (created by `setup_db.py`)
- **Promo Codes**:
  - `WELCOME20` — 20% off up to ₹150 (min order ₹199)
  - `FINALYEAR50` — 50% off up to ₹200 (min order ₹399)
  - `FREEDEL` — Free delivery (min order ₹149)
