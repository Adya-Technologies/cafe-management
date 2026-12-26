import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import { Prisma } from '@prisma/client';
import prisma from './config/database';
import authRoutes from './modules/auth/auth.routes';
import adminRoutes from './modules/admin/admin.routes';
import menuRoutes from './modules/menu/menu.routes';
import orderRoutes from './modules/order/order.routes';
import staffRoutes from './modules/staff/staff.routes';
import voiceRoutes from './modules/voice/voice.routes';
import operationsRoutes from './modules/operations/operations.routes';
import accountingRoutes from './modules/accounting/accounting.routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4100;
const isProduction = process.env.NODE_ENV === 'production';

// Behind a reverse proxy (nginx, etc.) the real client IP is in X-Forwarded-For.
// Tell Express to trust the proxy so rate-limiting keys on the real client IP
// (and so secure cookies/protocol detection work). Default: 1 hop in production.
// Override with TRUST_PROXY (e.g. 0 to disable, or a number of proxy hops).
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? (isProduction ? 1 : 0)));

// Do not advertise the framework/version
app.disable('x-powered-by');

// Security headers. crossOriginResourcePolicy is relaxed so uploaded images
// can be loaded by the frontend on a different origin.
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
);

const allowedOrigins = [
    process.env.FRONTEND_URL || 'http://localhost:4000',
    'http://localhost:4000',
    'http://82.180.144.91:4000',
    'https://82.180.144.91:4000',
    'https://pasa-yard.ubucknepal.com',
];

// Raised when an origin is not on the allowlist; the error handler maps it to 403.
class CorsNotAllowedError extends Error {
    status = 403;
    constructor() {
        super('Origin not allowed by CORS');
        this.name = 'CorsNotAllowedError';
    }
}

// Middleware
app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin) return callback(null, true);
            if (allowedOrigins.includes(origin)) return callback(null, true);
            return callback(new CorsNotAllowedError());
        },
        credentials: true,
    })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', message: 'Cafe Management API is running' });
});
const shutdown = async (signal?: string) => {
    if (signal) console.log(`\n🛑 Received ${signal}. Shutting down...`);
    await prisma.$disconnect();
    process.exit(0);
};

process.on('SIGINT', () => {
    void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
});

// Handle nodemon restarts
process.on('SIGUSR2', () => {
    void shutdown('SIGUSR2');
});

// Handle unexpected exits
process.on('beforeExit', () => {
    void shutdown('beforeExit');
});


// Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/accounting', accountingRoutes);

// Error handling middleware. Never leaks raw ORM errors, stack traces or file
// paths to clients; known database errors are mapped to friendly messages.
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    // Always log server-side for debugging.
    console.error(err?.stack || err);

    // Explicit status set by the thrower (e.g. CORS 403).
    if (typeof err?.status === 'number') {
        return res.status(err.status).json({ error: err.message || 'Request rejected' });
    }

    // Map well-known Prisma errors to safe, user-facing messages.
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002') return res.status(409).json({ error: 'That already exists' });
        if (err.code === 'P2003') return res.status(409).json({ error: 'This is still used by other records' });
        if (err.code === 'P2025') return res.status(404).json({ error: 'Record not found' });
        return res.status(400).json({ error: 'The request could not be processed' });
    }
    if (
        err instanceof Prisma.PrismaClientValidationError ||
        err instanceof Prisma.PrismaClientInitializationError ||
        err?.name === 'PrismaClientKnownRequestError'
    ) {
        return res.status(400).json({ error: 'The request could not be processed' });
    }

    // Generic fallback. Only expose the message outside production.
    res.status(500).json({
        error: 'Something went wrong!',
        ...(isProduction ? {} : { message: err?.message }),
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

app.listen(PORT, () => {
    console.log(`🚀 Server is running on http://localhost:${PORT}`);
    console.log(`📝 Health check: http://localhost:${PORT}/health`);
});
