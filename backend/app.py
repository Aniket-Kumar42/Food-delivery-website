"""CraveSphere Food Delivery System - Flask REST API & Static Server."""

import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from functools import wraps
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
import jwt
from mysql.connector import Error
from werkzeug.security import check_password_hash, generate_password_hash

from db import get_connection, test_db_connection

PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = PROJECT_ROOT / "frontend"
load_dotenv(PROJECT_ROOT / ".env")

SECRET_KEY = os.getenv("SECRET_KEY", "cravesphere-dev-secret-key-change-in-env")
JWT_ALGORITHM = "HS256"
TOKEN_EXPIRY_HOURS = 24

app = Flask(__name__, static_folder=str(FRONTEND_DIR), static_url_path="")
CORS(app)

PROMO_CODES = {
    "WELCOME20": {
        "type": "percent",
        "value": Decimal("20"),
        "max_discount": Decimal("150.00"),
        "min_order": Decimal("199.00"),
        "description": "20% OFF up to ₹150 on orders above ₹199",
    },
    "FINALYEAR50": {
        "type": "percent",
        "value": Decimal("50"),
        "max_discount": Decimal("200.00"),
        "min_order": Decimal("399.00"),
        "description": "50% OFF up to ₹200 on orders above ₹399",
    },
    "FREEDEL": {
        "type": "free_delivery",
        "value": Decimal("0"),
        "max_discount": Decimal("39.00"),
        "min_order": Decimal("149.00"),
        "description": "Free express delivery on orders above ₹149",
    },
}


def _money(val) -> Decimal:
    return Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _serialize_row(row):
    """Convert Decimal and datetime objects to JSON-safe primitives."""
    if not row:
        return row
    out = {}
    for k, v in row.items():
        if isinstance(v, Decimal):
            out[k] = float(v)
        elif isinstance(v, datetime):
            out[k] = v.isoformat()
        else:
            out[k] = v
    return out


def _create_token(customer_id: int, email: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(customer_id),
        "email": email,
        "iat": now,
        "exp": now + timedelta(hours=TOKEN_EXPIRY_HOURS),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=JWT_ALGORITHM)


def auth_required(fn):
    """Protect routes requiring an authenticated customer JWT."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Authentication required. Please log in."}), 401
        token = auth_header.split(" ", 1)[1].strip()
        try:
            payload = jwt.decode(token, SECRET_KEY, algorithms=[JWT_ALGORITHM])
            request.customer_id = int(payload["sub"])
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Session expired. Please log in again."}), 401
        except (jwt.InvalidTokenError, ValueError):
            return jsonify({"error": "Invalid authentication token."}), 401
        return fn(*args, **kwargs)

    return wrapper


def _calculate_totals(subtotal: Decimal, promo_code: str | None):
    code = (promo_code or "").strip().upper()
    discount = Decimal("0.00")
    delivery_fee = Decimal("0.00") if subtotal >= Decimal("499.00") else Decimal("39.00")
    promo_applied = None
    promo_message = None

    if code:
        rule = PROMO_CODES.get(code)
        if not rule:
            promo_message = f"Invalid promo code '{code}'."
        elif subtotal < rule["min_order"]:
            promo_message = f"Minimum order of ₹{rule['min_order']} required for {code}."
        else:
            promo_applied = code
            if rule["type"] == "percent":
                raw_disc = _money(subtotal * rule["value"] / Decimal("100"))
                discount = min(raw_disc, rule["max_discount"])
                promo_message = f"Applied {code}: saved ₹{discount}!"
            elif rule["type"] == "free_delivery":
                delivery_fee = Decimal("0.00")
                promo_message = f"Applied {code}: free delivery unlocked!"

    taxable = max(subtotal - discount, Decimal("0.00"))
    tax_amount = _money(taxable * Decimal("0.05"))
    total_amount = _money(taxable + tax_amount + delivery_fee)

    return {
        "subtotal": _money(subtotal),
        "discount_amount": _money(discount),
        "tax_amount": tax_amount,
        "delivery_fee": _money(delivery_fee),
        "total_amount": total_amount,
        "promo_applied": promo_applied,
        "promo_message": promo_message,
    }


def _mask_payment_details(method: str, details: dict) -> str:
    if method == "UPI":
        upi_id = str(details.get("upi_id", "user@upi")).strip()
        return f"UPI ({upi_id})"
    if method == "CARD":
        raw_num = re.sub(r"\D", "", str(details.get("card_number", "")))
        last4 = raw_num[-4:] if len(raw_num) >= 4 else "XXXX"
        holder = str(details.get("card_holder", "Cardholder")).strip()
        return f"Card ending •••• {last4} ({holder})"
    if method == "NETBANKING":
        bank = str(details.get("bank_name", "NetBanking")).strip()
        return f"NetBanking - {bank}"
    return "Cash on Delivery"


# ---------------------------------------------------------------------------
# Health & Diagnostics
# ---------------------------------------------------------------------------
@app.route("/api/health", methods=["GET"])
def api_health():
    db_status = test_db_connection()
    code = 200 if db_status.get("connected") else 503
    return jsonify({"service": "CraveSphere API", **db_status}), code


# ---------------------------------------------------------------------------
# Authentication Routes
# ---------------------------------------------------------------------------
@app.route("/api/auth/register", methods=["POST"])
def api_register():
    data = request.get_json(silent=True) or {}
    full_name = str(data.get("full_name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    phone = str(data.get("phone", "")).strip()
    password = str(data.get("password", ""))
    address = str(data.get("address", "")).strip()
    city = str(data.get("city", "Bengaluru")).strip() or "Bengaluru"
    pincode = str(data.get("pincode", "560001")).strip() or "560001"

    if len(full_name) < 2:
        return jsonify({"error": "Please enter your full name."}), 400
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        return jsonify({"error": "Please provide a valid email address."}), 400
    if len(re.sub(r"\D", "", phone)) < 10:
        return jsonify({"error": "Please enter a valid 10-digit phone number."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400
    if len(address) < 5:
        return jsonify({"error": "Please enter your complete delivery address."}), 400

    password_hash = generate_password_hash(password)

    conn = None
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT customer_id FROM customers WHERE email = %s", (email,))
        if cursor.fetchone():
            cursor.close()
            return jsonify({"error": "An account with this email already exists."}), 409

        cursor.execute(
            """
            INSERT INTO customers (full_name, email, phone, password_hash, address, city, pincode)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (full_name, email, phone, password_hash, address, city, pincode),
        )
        conn.commit()
        customer_id = cursor.lastrowid

        cursor.execute(
            """
            SELECT customer_id, full_name, email, phone, address, city, pincode, created_at
            FROM customers WHERE customer_id = %s
            """,
            (customer_id,),
        )
        customer = _serialize_row(cursor.fetchone())
        cursor.close()

        token = _create_token(customer_id, email)
        return jsonify({"message": "Registration successful!", "token": token, "customer": customer}), 201
    except Error as exc:
        if conn:
            conn.rollback()
        return jsonify({"error": f"Database error: {exc}"}), 500
    finally:
        if conn:
            conn.close()


@app.route("/api/auth/login", methods=["POST"])
def api_login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    conn = None
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT customer_id, full_name, email, phone, password_hash, address, city, pincode, created_at
            FROM customers WHERE email = %s
            """,
            (email,),
        )
        row = cursor.fetchone()
        cursor.close()

        if not row or not check_password_hash(row["password_hash"], password):
            return jsonify({"error": "Invalid email or password."}), 401

        row.pop("password_hash", None)
        customer = _serialize_row(row)
        token = _create_token(customer["customer_id"], customer["email"])
        return jsonify({"message": "Login successful!", "token": token, "customer": customer}), 200
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500
    finally:
        if conn:
            conn.close()


@app.route("/api/auth/me", methods=["GET"])
@auth_required
def api_me():
    conn = None
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT customer_id, full_name, email, phone, address, city, pincode, created_at
            FROM customers WHERE customer_id = %s
            """,
            (request.customer_id,),
        )
        customer = cursor.fetchone()
        if not customer:
            cursor.close()
            return jsonify({"error": "Customer not found."}), 404

        cursor.execute(
            """
            SELECT COUNT(*) AS total_orders, COALESCE(SUM(total_amount), 0) AS total_spent
            FROM orders WHERE customer_id = %s
            """,
            (request.customer_id,),
        )
        stats = cursor.fetchone()
        cursor.close()

        return jsonify({
            "customer": _serialize_row(customer),
            "stats": _serialize_row(stats),
        })
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500
    finally:
        if conn:
            conn.close()


# ---------------------------------------------------------------------------
# Menu Routes
# ---------------------------------------------------------------------------
@app.route("/api/menu", methods=["GET"])
def api_menu():
    category = request.args.get("category", "").strip()
    search = request.args.get("search", "").strip()
    veg = request.args.get("veg", "").strip().lower()
    featured = request.args.get("featured", "").strip().lower()
    sort = request.args.get("sort", "popular").strip()

    query = "SELECT * FROM menu_items WHERE is_available = TRUE"
    params = []

    if category and category.lower() != "all":
        query += " AND category = %s"
        params.append(category)
    if search:
        query += " AND (name LIKE %s OR description LIKE %s OR category LIKE %s)"
        like = f"%{search}%"
        params.extend([like, like, like])
    if veg == "true":
        query += " AND is_veg = TRUE"
    elif veg == "false":
        query += " AND is_veg = FALSE"
    if featured == "true":
        query += " AND is_featured = TRUE"

    order_map = {
        "popular": "is_featured DESC, rating DESC, item_id ASC",
        "price_asc": "price ASC",
        "price_desc": "price DESC",
        "rating": "rating DESC, is_featured DESC",
        "prep_time": "prep_time_mins ASC",
    }
    query += f" ORDER BY {order_map.get(sort, order_map['popular'])}"

    conn = None
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(query, tuple(params))
        items = [_serialize_row(r) for r in cursor.fetchall()]
        cursor.close()
        return jsonify({"items": items, "count": len(items)})
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500
    finally:
        if conn:
            conn.close()


# ---------------------------------------------------------------------------
# Promo Validation
# ---------------------------------------------------------------------------
@app.route("/api/promo/validate", methods=["POST"])
def api_validate_promo():
    data = request.get_json(silent=True) or {}
    subtotal = _money(data.get("subtotal", 0))
    promo_code = str(data.get("promo_code", "")).strip().upper()
    totals = _calculate_totals(subtotal, promo_code)
    valid = totals["promo_applied"] is not None
    status = 200 if valid else 400
    return jsonify({
        "valid": valid,
        "message": totals["promo_message"] or "Invalid promo code.",
        "totals": {
            "subtotal": float(totals["subtotal"]),
            "discount_amount": float(totals["discount_amount"]),
            "tax_amount": float(totals["tax_amount"]),
            "delivery_fee": float(totals["delivery_fee"]),
            "total_amount": float(totals["total_amount"]),
        },
    }), status


# ---------------------------------------------------------------------------
# Orders & Payments (Transactional MySQL Persistence)
# ---------------------------------------------------------------------------
@app.route("/api/orders", methods=["POST"])
@auth_required
def api_create_order():
    data = request.get_json(silent=True) or {}
    items_input = data.get("items", [])
    delivery_address = str(data.get("delivery_address", "")).strip()
    delivery_instructions = str(data.get("delivery_instructions", "")).strip()[:255]
    promo_code = str(data.get("promo_code", "")).strip().upper() or None
    payment_method = str(data.get("payment_method", "UPI")).strip().upper()
    payment_details = data.get("payment_details") or {}

    if not isinstance(items_input, list) or len(items_input) == 0:
        return jsonify({"error": "Your cart is empty."}), 400
    if len(delivery_address) < 5:
        return jsonify({"error": "Please enter a valid delivery address."}), 400
    if payment_method not in ("UPI", "CARD", "NETBANKING", "COD"):
        return jsonify({"error": "Unsupported payment method."}), 400

    # Normalize requested quantities per item_id
    qty_by_id = {}
    for entry in items_input:
        try:
            item_id = int(entry.get("item_id"))
            qty = int(entry.get("quantity", 1))
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid item or quantity in cart."}), 400
        if qty < 1 or qty > 25:
            return jsonify({"error": "Item quantity must be between 1 and 25."}), 400
        qty_by_id[item_id] = qty_by_id.get(item_id, 0) + qty

    conn = None
    try:
        conn = get_connection()
        conn.start_transaction()
        cursor = conn.cursor(dictionary=True)

        placeholders = ", ".join(["%s"] * len(qty_by_id))
        cursor.execute(
            f"SELECT item_id, name, price, is_available, prep_time_mins FROM menu_items WHERE item_id IN ({placeholders})",
            tuple(qty_by_id.keys()),
        )
        db_items = {row["item_id"]: row for row in cursor.fetchall()}

        if len(db_items) != len(qty_by_id):
            conn.rollback()
            cursor.close()
            return jsonify({"error": "One or more selected menu items no longer exist."}), 400

        order_lines = []
        subtotal = Decimal("0.00")
        max_prep = 15

        for item_id, qty in qty_by_id.items():
            item = db_items[item_id]
            if not item["is_available"]:
                conn.rollback()
                cursor.close()
                return jsonify({"error": f"{item['name']} is currently unavailable."}), 400
            unit_price = _money(item["price"])
            line_total = _money(unit_price * qty)
            subtotal += line_total
            max_prep = max(max_prep, int(item["prep_time_mins"]))
            order_lines.append({
                "item_id": item_id,
                "item_name": item["name"],
                "quantity": qty,
                "unit_price": unit_price,
                "line_total": line_total,
            })

        totals = _calculate_totals(subtotal, promo_code)
        order_number = f"CS-{datetime.now().strftime('%y%m%d')}-{secrets.token_hex(3).upper()}"
        transaction_ref = f"TXN-{secrets.token_hex(5).upper()}"
        payment_status = "PENDING" if payment_method == "COD" else "SUCCESS"
        masked_details = _mask_payment_details(payment_method, payment_details)
        eta_mins = max_prep + 12

        cursor.execute(
            """
            INSERT INTO orders (
                order_number, customer_id, delivery_address, delivery_instructions,
                subtotal, discount_amount, tax_amount, delivery_fee, total_amount,
                promo_code, order_status, estimated_delivery_mins
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'PLACED', %s)
            """,
            (
                order_number,
                request.customer_id,
                delivery_address,
                delivery_instructions,
                totals["subtotal"],
                totals["discount_amount"],
                totals["tax_amount"],
                totals["delivery_fee"],
                totals["total_amount"],
                totals["promo_applied"],
                eta_mins,
            ),
        )
        order_id = cursor.lastrowid

        for line in order_lines:
            cursor.execute(
                """
                INSERT INTO order_items (order_id, item_id, item_name, quantity, unit_price, line_total)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    order_id,
                    line["item_id"],
                    line["item_name"],
                    line["quantity"],
                    line["unit_price"],
                    line["line_total"],
                ),
            )

        cursor.execute(
            """
            INSERT INTO payments (
                order_id, customer_id, transaction_ref, payment_method,
                payment_details_masked, amount, payment_status
            ) VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                order_id,
                request.customer_id,
                transaction_ref,
                payment_method,
                masked_details,
                totals["total_amount"],
                payment_status,
            ),
        )

        conn.commit()
        cursor.close()

        return jsonify({
            "message": "Order confirmed & payment recorded in MySQL!",
            "order": {
                "order_id": order_id,
                "order_number": order_number,
                "order_status": "PLACED",
                "estimated_delivery_mins": eta_mins,
                "delivery_address": delivery_address,
                "delivery_instructions": delivery_instructions,
                "subtotal": float(totals["subtotal"]),
                "discount_amount": float(totals["discount_amount"]),
                "tax_amount": float(totals["tax_amount"]),
                "delivery_fee": float(totals["delivery_fee"]),
                "total_amount": float(totals["total_amount"]),
                "promo_code": totals["promo_applied"],
                "items": [
                    {
                        "item_id": l["item_id"],
                        "item_name": l["item_name"],
                        "quantity": l["quantity"],
                        "unit_price": float(l["unit_price"]),
                        "line_total": float(l["line_total"]),
                    }
                    for l in order_lines
                ],
                "payment": {
                    "transaction_ref": transaction_ref,
                    "payment_method": payment_method,
                    "payment_details_masked": masked_details,
                    "payment_status": payment_status,
                    "amount": float(totals["total_amount"]),
                },
            },
        }), 201
    except Error as exc:
        if conn:
            conn.rollback()
        return jsonify({"error": f"Database transaction failed: {exc}"}), 500
    finally:
        if conn:
            conn.close()


@app.route("/api/orders", methods=["GET"])
@auth_required
def api_list_orders():
    conn = None
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT o.*, p.transaction_ref, p.payment_method, p.payment_details_masked,
                   p.payment_status, p.paid_at
            FROM orders o
            LEFT JOIN payments p ON o.order_id = p.order_id
            WHERE o.customer_id = %s
            ORDER BY o.created_at DESC
            """,
            (request.customer_id,),
        )
        orders = [_serialize_row(r) for r in cursor.fetchall()]

        if orders:
            order_ids = [o["order_id"] for o in orders]
            placeholders = ", ".join(["%s"] * len(order_ids))
            cursor.execute(
                f"""
                SELECT oi.*, m.image_url, m.is_veg
                FROM order_items oi
                LEFT JOIN menu_items m ON oi.item_id = m.item_id
                WHERE oi.order_id IN ({placeholders})
                """,
                tuple(order_ids),
            )
            items_by_order = {}
            for item in cursor.fetchall():
                serialized = _serialize_row(item)
                items_by_order.setdefault(serialized["order_id"], []).append(serialized)
            for order in orders:
                order["items"] = items_by_order.get(order["order_id"], [])

        cursor.close()
        return jsonify({"orders": orders})
    except Error as exc:
        return jsonify({"error": f"Database error: {exc}"}), 500
    finally:
        if conn:
            conn.close()


@app.route("/api/orders/<int:order_id>/advance", methods=["POST"])
@auth_required
def api_advance_order_status(order_id):
    """Demo helper for project viva: advance order status along delivery pipeline."""
    stages = ["PLACED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
    conn = None
    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT order_id, order_status FROM orders WHERE order_id = %s AND customer_id = %s",
            (order_id, request.customer_id),
        )
        order = cursor.fetchone()
        if not order:
            cursor.close()
            return jsonify({"error": "Order not found."}), 404

        current = order["order_status"]
        if current in stages and stages.index(current) < len(stages) - 1:
            next_stage = stages[stages.index(current) + 1]
            cursor.execute(
                "UPDATE orders SET order_status = %s WHERE order_id = %s",
                (next_stage, order_id),
            )
            if next_stage == "DELIVERED":
                cursor.execute(
                    "UPDATE payments SET payment_status = 'SUCCESS' WHERE order_id = %s AND payment_method = 'COD'",
                    (order_id,),
                )
            conn.commit()
        else:
            next_stage = current

        cursor.close()
        return jsonify({"order_id": order_id, "order_status": next_stage})
    except Error as exc:
        if conn:
            conn.rollback()
        return jsonify({"error": f"Database error: {exc}"}), 500
    finally:
        if conn:
            conn.close()


# ---------------------------------------------------------------------------
# Static Frontend Serving
# ---------------------------------------------------------------------------
@app.route("/")
def serve_home():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/<path:path>")
def serve_frontend(path):
    target = FRONTEND_DIR / path
    if target.is_file():
        return send_from_directory(FRONTEND_DIR, path)
    html_candidate = FRONTEND_DIR / f"{path}.html"
    if html_candidate.is_file():
        return send_from_directory(FRONTEND_DIR, f"{path}.html")
    return send_from_directory(FRONTEND_DIR, "index.html")


if __name__ == "__main__":
    port = int(os.getenv("FLASK_PORT", "5050"))
    debug = os.getenv("FLASK_DEBUG", "True").lower() == "true"
    print(f"Starting CraveSphere server at http://127.0.0.1:{port}")
    app.run(host="127.0.0.1", port=port, debug=debug)
