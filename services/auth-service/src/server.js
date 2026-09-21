const express = require('express');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { pool, migrate } = require('./db');
const config = require('./config');
const { validateRegistration, validateLogin } = require('./validation');

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '32kb' }));

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.created_at };
}

function issueToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, jti: crypto.randomUUID() },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn, issuer: 'aqelion-auth', audience: 'aqelion-api' }
  );
}

function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'TOKEN_REQUIRED', message: 'Token Bearer requerido.' });
  try {
    req.auth = jwt.verify(token, config.jwtSecret, { issuer: 'aqelion-auth', audience: 'aqelion-api' });
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'Token inválido o expirado.' });
  }
}

app.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ service: 'auth-service', status: 'UP' }); }
  catch { res.status(503).json({ service: 'auth-service', status: 'DOWN' }); }
});

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const errors = validateRegistration(req.body);
    if (errors.length) return res.status(400).json({ error: 'VALIDATION_ERROR', details: errors });
    const name = req.body.name.trim();
    const email = req.body.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const result = await pool.query(
      'INSERT INTO users(name, email, password_hash) VALUES($1, $2, $3) RETURNING id, name, email, role, created_at',
      [name, email, passwordHash]
    );
    const user = result.rows[0];
    res.status(201).json({ user: publicUser(user), accessToken: issueToken(user), tokenType: 'Bearer' });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'EMAIL_EXISTS', message: 'El correo ya está registrado.' });
    next(error);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const errors = validateLogin(req.body);
    if (errors.length) return res.status(400).json({ error: 'VALIDATION_ERROR', details: errors });
    const result = await pool.query('SELECT * FROM users WHERE email = $1 AND active = TRUE', [req.body.email.trim().toLowerCase()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(req.body.password, user.password_hash))) {
      return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Correo o contraseña incorrectos.' });
    }
    res.json({ user: publicUser(user), accessToken: issueToken(user), tokenType: 'Bearer' });
  } catch (error) { next(error); }
});

app.get('/api/auth/me', authenticate, async (req, res, next) => {
  try {
    const result = await pool.query('SELECT id, name, email, role, created_at FROM users WHERE id = $1 AND active = TRUE', [req.auth.sub]);
    if (!result.rows[0]) return res.status(404).json({ error: 'USER_NOT_FOUND' });
    res.json({ user: publicUser(result.rows[0]) });
  } catch (error) { next(error); }
});

app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Ocurrió un error interno.' });
});

migrate().then(() => app.listen(config.port, () => console.log(`auth-service listening on ${config.port}`)))
  .catch((error) => { console.error('Database initialization failed', error); process.exit(1); });

