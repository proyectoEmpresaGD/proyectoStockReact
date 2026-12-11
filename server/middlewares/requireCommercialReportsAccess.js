// El rol y la cartera se obtienen del usuario autenticado en la base de datos.
// Un permiso genérico de ruta nunca concede acceso a estos datos.
export function createCommercialReportsAccess(resolveScope) {
  return function requireCommercialReportsAccess(req, res, next) {
    if (!req.user) return res.status(401).json({ message: 'No autenticado' });
    const role = String(req.user.role || '').trim().toLowerCase();
    if (role === 'admin') return next();
    if (role !== 'comercial') return res.status(403).json({ code: 'COMMERCIAL_REPORT_FORBIDDEN', message: 'Informes reservados a comerciales y administradores.' });
    let scope;
    try {
      scope = resolveScope(req.user, { cartera: 'equipo' });
    } catch (error) {
      if (error?.status === 403) return res.status(403).json({ code: error.code, message: error.message });
      return next(error);
    }
    // No habilitar cuentas especiales con acceso por cliente, ni ámbitos abiertos.
    if (scope.codclien !== undefined || !Array.isArray(scope.codrepres) || !scope.codrepres.length) {
      return res.status(403).json({ code: 'COMMERCIAL_NO_PORTFOLIO', message: 'Tu usuario no tiene una cartera de representantes autorizada. Contacta con Administración.' });
    }
    return next();
  };
}
