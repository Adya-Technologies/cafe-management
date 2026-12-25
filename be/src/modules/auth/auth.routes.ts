import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AuthController } from './auth.controller';
import { authenticate } from '../../middleware/auth';

const router: Router = Router();

// Throttle credential endpoints to blunt brute-force / credential-stuffing.
// Successful logins are not counted, so normal users are never locked out.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many sign-up attempts. Please try again later.' },
});

router.post('/login', authLimiter, AuthController.loginValidation, AuthController.login);
router.post(
    '/register',
    registerLimiter,
    AuthController.registerValidation,
    AuthController.register
);
router.post('/refresh-token', authLimiter, AuthController.refreshToken);
router.get('/me', authenticate, AuthController.getMe);
router.post('/logout', AuthController.logout);

export default router;
