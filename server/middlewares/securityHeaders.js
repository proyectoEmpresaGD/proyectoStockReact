// CSP y HSTS requieren validación de infraestructura en staging.
export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
}

// Las respuestas de autenticación pueden contener tokens y datos privados.
// No alterar la política de caché de imágenes o catálogos públicos.
export function preventAuthCaching(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store');
  next();
}
