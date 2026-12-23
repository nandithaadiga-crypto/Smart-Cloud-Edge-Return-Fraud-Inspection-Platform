-- =============================================================
-- ReturnGuard — Database Initialisation Script
-- PostgreSQL 15
-- =============================================================

-- Ensure we're on the correct database
\connect returnguard

-- Enable uuid extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================
-- TABLE: products
-- =============================================================
CREATE TABLE IF NOT EXISTS products (
    id                    SERIAL PRIMARY KEY,
    name                  VARCHAR(255)        NOT NULL,
    brand                 VARCHAR(100)        NOT NULL,
    category              VARCHAR(100)        NOT NULL,
    serial_pattern        VARCHAR(255)        NOT NULL,          -- regex pattern for serial validation
    nominal_weight_grams  NUMERIC(10, 2)      NOT NULL,
    weight_tolerance_pct  NUMERIC(5, 2)       NOT NULL DEFAULT 5.00,
    image_hash            VARCHAR(64),                           -- perceptual hash of reference product image
    created_at            TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_brand     ON products(brand);

-- =============================================================
-- TABLE: inspection_logs
-- =============================================================
CREATE TABLE IF NOT EXISTS inspection_logs (
    id               UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id         VARCHAR(100)  NOT NULL,
    product_id       INTEGER       REFERENCES products(id) ON DELETE SET NULL,
    agent_id         INTEGER,
    serial_number    VARCHAR(255),
    measured_weight  NUMERIC(10, 2),
    serial_status    VARCHAR(50)   NOT NULL DEFAULT 'PENDING'  CHECK (serial_status  IN ('PASS','FAIL','PENDING','SKIP')),
    weight_status    VARCHAR(50)   NOT NULL DEFAULT 'PENDING'  CHECK (weight_status  IN ('PASS','FAIL','PENDING','SKIP')),
    overall_status   VARCHAR(50)   NOT NULL DEFAULT 'PENDING'  CHECK (overall_status IN ('PASS','FAIL','PENDING','FLAGGED')),
    confidence_score NUMERIC(5, 4) CHECK (confidence_score BETWEEN 0 AND 1),
    weight_delta     NUMERIC(10, 2),                            -- measured - nominal (grams)
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_insp_order_id      ON inspection_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_insp_product_id    ON inspection_logs(product_id);
CREATE INDEX IF NOT EXISTS idx_insp_agent_id      ON inspection_logs(agent_id);
CREATE INDEX IF NOT EXISTS idx_insp_overall_status ON inspection_logs(overall_status);
CREATE INDEX IF NOT EXISTS idx_insp_created_at    ON inspection_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_insp_serial_number ON inspection_logs(serial_number);

-- =============================================================
-- TABLE: audit_events
-- =============================================================
CREATE TABLE IF NOT EXISTS audit_events (
    id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_type  VARCHAR(100) NOT NULL,
    payload     JSONB,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_event_type ON audit_events(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_payload_gin ON audit_events USING GIN(payload);

-- =============================================================
-- TABLE: blacklisted_serials
-- =============================================================
CREATE TABLE IF NOT EXISTS blacklisted_serials (
    serial_number VARCHAR(255) PRIMARY KEY,
    reason        TEXT         NOT NULL,
    flagged_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    flagged_by    VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_blacklist_flagged_at ON blacklisted_serials(flagged_at DESC);

-- =============================================================
-- TABLE: agents
-- =============================================================
CREATE TABLE IF NOT EXISTS agents (
    id            SERIAL       PRIMARY KEY,
    username      VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(50)  NOT NULL DEFAULT 'INSPECTOR' CHECK (role IN ('ADMIN','INSPECTOR','AUDITOR','VIEWER')),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agents_username ON agents(username);
CREATE INDEX IF NOT EXISTS idx_agents_role     ON agents(role);

-- =============================================================
-- SEED DATA: products
-- Five realistic consumer electronics products matching the
-- Node.js in-memory data in verification-service/src/data.ts
-- =============================================================
INSERT INTO products (id, name, brand, category, serial_pattern, nominal_weight_grams, weight_tolerance_pct, image_hash)
VALUES
    (1, 'iPhone 15 Pro',           'Apple',   'Smartphone',    '^[A-Z]{2}[0-9]{9}$',         187.00, 2.50, 'a1b2c3d4e5f6a7b8'),
    (2, 'Galaxy S24 Ultra',        'Samsung', 'Smartphone',    '^SM-[A-Z0-9]{8}$',            232.00, 2.50, 'b2c3d4e5f6a7b8c9'),
    (3, 'MacBook Air M3',          'Apple',   'Laptop',        '^C[0-9]{2}[A-Z][0-9]{9}$',  1240.00, 1.50, 'c3d4e5f6a7b8c9d0'),
    (4, 'Sony WH-1000XM5',         'Sony',    'Headphones',    '^[0-9]{4}-[A-Z]{2}-[0-9]{6}$', 250.00, 5.00, 'd4e5f6a7b8c9d0e1'),
    (5, 'iPad Pro 12.9" M2',       'Apple',   'Tablet',        '^[A-Z]{2}[0-9]{3}[A-Z][0-9]{5}$', 682.00, 2.00, 'e5f6a7b8c9d0e1f2')
ON CONFLICT (id) DO NOTHING;

-- Reset sequence after manual id inserts
SELECT setval('products_id_seq', (SELECT MAX(id) FROM products));

-- =============================================================
-- SEED DATA: agents (password_hash = bcrypt of 'password123')
-- =============================================================
INSERT INTO agents (username, password_hash, role)
VALUES
    ('admin',     '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VhNy4iLmO', 'ADMIN'),
    ('inspector1','$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VhNy4iLmO', 'INSPECTOR'),
    ('auditor1',  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VhNy4iLmO', 'AUDITOR')
ON CONFLICT (username) DO NOTHING;

-- =============================================================
-- SEED DATA: blacklisted_serials (sample known fraud serials)
-- =============================================================
INSERT INTO blacklisted_serials (serial_number, reason, flagged_by)
VALUES
    ('XX000000001', 'Stolen device — police report #2024-001',          'admin'),
    ('SM-FRAUD0001','Counterfeit unit — failed hardware verification',   'inspector1'),
    ('C02FAKE12345','Return fraud — previously refunded 3 times',        'admin')
ON CONFLICT (serial_number) DO NOTHING;

-- =============================================================
-- SEED DATA: audit_events (bootstrap events)
-- =============================================================
INSERT INTO audit_events (event_type, payload)
VALUES
    ('SYSTEM_INIT',  '{"message": "Database initialised", "version": "1.0.0"}'::JSONB),
    ('SEED_COMPLETE','{"tables": ["products","agents","blacklisted_serials"], "records": 11}'::JSONB);

-- =============================================================
-- Grants (if running as superuser, restrict to app user)
-- =============================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES    IN SCHEMA public TO returnguard;
GRANT USAGE, SELECT                  ON ALL SEQUENCES IN SCHEMA public TO returnguard;
