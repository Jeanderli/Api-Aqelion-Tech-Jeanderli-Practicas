function validateRegistration(body = {}) {
  const errors = [];
  if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100) {
    errors.push('El nombre debe tener entre 2 y 100 caracteres.');
  }
  if (typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    errors.push('El correo electrónico no es válido.');
  }
  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 72 ||
      !/[A-Z]/.test(body.password) || !/[a-z]/.test(body.password) || !/\d/.test(body.password)) {
    errors.push('La contraseña debe tener 8 a 72 caracteres, mayúscula, minúscula y número.');
  }
  return errors;
}

function validateLogin(body = {}) {
  const errors = [];
  if (typeof body.email !== 'string' || !body.email.trim()) errors.push('El correo es obligatorio.');
  if (typeof body.password !== 'string' || !body.password) errors.push('La contraseña es obligatoria.');
  return errors;
}

module.exports = { validateRegistration, validateLogin };

