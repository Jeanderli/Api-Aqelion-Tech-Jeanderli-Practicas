const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRegistration, validateLogin } = require('../src/validation');

test('acepta un registro válido', () => {
  assert.deepEqual(validateRegistration({ name: 'Jean Mendoza', email: 'jean@example.com', password: 'Seguro2026' }), []);
});

test('rechaza datos inseguros', () => {
  assert.equal(validateRegistration({ name: 'J', email: 'mal', password: '123' }).length, 3);
});

test('login exige correo y contraseña', () => {
  assert.equal(validateLogin({}).length, 2);
});
