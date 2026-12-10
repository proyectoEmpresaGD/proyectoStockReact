import jwt from 'jsonwebtoken';
import { UserModel } from '../models/Postgres/usuarios.js';
import { validSessionClaims } from '../services/sessionClaims.js';
import { createAuthMiddleware } from './authMiddlewareCore.js';

export const authMiddleware = createAuthMiddleware({
  verifyToken: (token) => {
    const claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!validSessionClaims(claims, 'access')) throw new Error('Invalid access claims');
    return claims;
  },
  findUser: (userId) => UserModel.findById(userId),
});
