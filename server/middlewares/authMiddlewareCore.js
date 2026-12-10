import { isCurrentSession } from '../services/sessionCredentials.js';
import { isTransientDatabaseError } from '../db/postgresResilience.js';

/** Inyección de dependencias para comprobar permisos sin necesitar PostgreSQL. */
export const createAuthMiddleware = ({ verifyToken, findUser }) => async (req, res, next) => {
  const token = /^Bearer ([^\s]+)$/i.exec(req.headers?.authorization || '')?.[1];
  if (!token) return res.status(401).json({ message: 'Unauthorized: No token provided' });

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  try {
    if (decoded?.kind === 'refresh' || typeof decoded?.sid !== 'string' || !decoded.id) return res.status(401).json({ message: 'Session revoked' });
    const user = await findUser(decoded.id);
    if (!user) return res.status(401).json({ message: 'User not found' });
    if (!isCurrentSession(user, decoded.sid)) return res.status(401).json({ message: 'Session revoked' });
    // Conservar permisos y datos de negocio, no credenciales de almacenamiento.
    const { password, refresh_token, ...safeUser } = user;
    req.user = safeUser;
    req.sessionId = decoded.sid;
    return next();
  } catch (error) {
    if (isTransientDatabaseError(error)) {
      res.setHeader('Retry-After', '2');
      return res.status(503).json({ message: 'Conexión temporal con la base de datos no disponible. Reintenta en unos segundos.' });
    }
    console.error('Error verificando usuario autenticado:', error?.code || error?.message);
    return res.status(500).json({ message: 'Error al verificar la sesión.' });
  }
};
