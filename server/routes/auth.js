import { Router } from 'express';
import { createLoginRateLimit } from '../middlewares/loginRateLimit.js';
import { preventAuthCaching } from '../middlewares/securityHeaders.js';
import { AuthController } from '../controllers/auth.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';
import { profileImageUpload, profileImageUploadError } from '../middlewares/profileImageUpload.js';

const authRouter = Router();
authRouter.use(preventAuthCaching);

authRouter.post('/login', createLoginRateLimit(), AuthController.login);
authRouter.post('/updateJornada', authMiddleware, requireAdmin, AuthController.updateJornada); // Protegida con el middleware
authRouter.post('/logout', authMiddleware, AuthController.logout); // Protegida con el middleware
authRouter.post('/logoutAll', authMiddleware, requireAdmin, AuthController.logoutAll); // Protegida con el middleware
authRouter.post('/heartbeat', authMiddleware, AuthController.heartbeat); // Protegida con el middleware
authRouter.post('/refresh', AuthController.refreshToken); // No necesita autenticación
authRouter.get('/users/commercial', authMiddleware, AuthController.getCommercialUsers);
authRouter.get('/me', authMiddleware, AuthController.getPerfilUsuario);
authRouter.get('/users', authMiddleware, requireAdmin, AuthController.getAllUsers);
authRouter.get('/roles-catalog', authMiddleware, AuthController.getRoleCatalog);
authRouter.get('/departamentos', authMiddleware, requireAdmin, AuthController.getDepartments);
authRouter.post('/departamentos', authMiddleware, requireAdmin, AuthController.createDepartment);
authRouter.post('/users/update-role', authMiddleware, requireAdmin, AuthController.updateRole);
authRouter.post('/users/create-with-image', authMiddleware, requireAdmin, profileImageUpload.single('imagen'), AuthController.createUserWithImage);

authRouter.delete('/users/:id', authMiddleware, requireAdmin, AuthController.deleteUser);
authRouter.put('/users/:id', authMiddleware, AuthController.updateUser);
authRouter.post(
    '/users/:id/upload-imagenperfil',
    authMiddleware,
    requireAdmin,
    profileImageUpload.single('imagen'),
    AuthController.uploadImagenPerfilById
);

authRouter.use(profileImageUploadError);

export default authRouter;
