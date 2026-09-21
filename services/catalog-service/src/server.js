const express = require('express');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const port = Number(process.env.PORT || 3002);
const databaseUrl = process.env.DATABASE_URL;
const jwtSecret = process.env.JWT_SECRET;
if (!databaseUrl || !jwtSecret) throw new Error('DATABASE_URL and JWT_SECRET are required');
const pool = new Pool({ connectionString: databaseUrl });

async function migrate() {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE TABLE IF NOT EXISTS products (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      sku VARCHAR(40) UNIQUE NOT NULL,
      name VARCHAR(160) NOT NULL,
      description TEXT,
      price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    INSERT INTO products(sku, name, description, price, stock)
    VALUES
      ('LAP-001', 'Laptop Aqelion Pro 14', 'Laptop empresarial de 14 pulgadas', 899.99, 12),
      ('MOU-001', 'Mouse inalámbrico', 'Mouse ergonómico Bluetooth', 24.90, 45)
    ON CONFLICT (sku) DO NOTHING;
  `);
}

function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'TOKEN_REQUIRED', message: 'Token Bearer requerido.' });
  try {
    req.auth = jwt.verify(token, jwtSecret, { issuer: 'aqelion-auth', audience: 'aqelion-api' });
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'Token inválido o expirado.' });
  }
}

function requireAdmin(req, res, next) {
  if (req.auth.role !== 'ADMIN') return res.status(403).json({ error: 'FORBIDDEN', message: 'Se requiere rol ADMIN.' });
  next();
}

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '32kb' }));

app.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ service: 'catalog-service', status: 'UP' }); }
  catch { res.status(503).json({ service: 'catalog-service', status: 'DOWN' }); }
});

app.get('/api/products', authenticate, async (req, res, next) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page || '1', 10), 1);
    const size = Math.min(Math.max(Number.parseInt(req.query.size || '20', 10), 1), 100);
    const offset = (page - 1) * size;
    const [items, count] = await Promise.all([
      pool.query('SELECT id, sku, name, description, price, stock FROM products WHERE active = TRUE ORDER BY created_at DESC LIMIT $1 OFFSET $2', [size, offset]),
      pool.query('SELECT COUNT(*)::int AS total FROM products WHERE active = TRUE')
    ]);
    res.json({ items: items.rows, page, size, total: count.rows[0].total });
  } catch (error) { next(error); }
});

app.post('/api/products', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { sku, name, description = null, price, stock = 0 } = req.body;
    if (!sku || !name || !Number.isFinite(Number(price)) || Number(price) < 0 || !Number.isInteger(Number(stock)) || Number(stock) < 0) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'sku, name, price y stock válidos son obligatorios.' });
    }
    const result = await pool.query(
      'INSERT INTO products(sku, name, description, price, stock) VALUES($1,$2,$3,$4,$5) RETURNING *',
      [String(sku).trim().toUpperCase(), String(name).trim(), description, Number(price), Number(stock)]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'SKU_EXISTS' });
    next(error);
  }
});

app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Ocurrió un error interno.' });
});

migrate().then(() => app.listen(port, () => console.log(`catalog-service listening on ${port}`)))
  .catch((error) => { console.error('Database initialization failed', error); process.exit(1); });

