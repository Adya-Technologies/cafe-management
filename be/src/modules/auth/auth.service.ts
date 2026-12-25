import prisma from '../../config/database';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

// JWT secrets must be configured explicitly. A hard-coded fallback would mean
// every deployment signs tokens with a publicly known key, allowing forgery.
const requireSecret = (name: 'JWT_SECRET' | 'JWT_REFRESH_SECRET'): string => {
    const value = process.env[name];
    if (!value || value.trim().length < 16) {
        throw new Error(
            `${name} is not set (or is too short). Set a strong, random ${name} in the environment.`
        );
    }
    return value;
};

export class AuthService {
    static async login(email: string, password: string) {
        const normalizedEmail = email.trim().toLowerCase();
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: {
                id: true,
                email: true,
                password: true,
                name: true,
                imageUrl: true,
                role: true,
                createdAt: true,
                updatedAt: true,
                refreshToken: true,
                isActive: true,
                tenantId: true,
                branches: true,
                tenant: true,
            },
        });

        if (!user || !user.isActive) {
            throw new Error('Invalid credentials');
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            throw new Error('Invalid credentials');
        }

        const tokens = await this.generateTokens(user);
        await this.updateRefreshToken(user.id, tokens.refreshToken);

        return {
            ...tokens,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                imageUrl: user.imageUrl,
                role: user.role,
                branchIds: user.branches.map((b: any) => b.id),
                branches: user.branches,
                tenantId: user.tenantId,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        };
    }

    /**
     * Public self-service sign-up.
     *
     * Security: this endpoint is unauthenticated, so it NEVER accepts a role,
     * tenant or branch from the caller. It always provisions a brand-new tenant
     * and makes the signer the ADMIN (owner) of that new tenant only. Staff
     * accounts inside an existing tenant are created exclusively through the
     * authenticated, role-checked admin "employees" endpoints.
     */
    static async register(data: {
        email: string;
        password: string;
        name: string;
    }) {
        const normalizedEmail = data.email.trim().toLowerCase();
        const existingUser = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true },
        });

        if (existingUser) {
            throw new Error('User already exists');
        }

        const hashedPassword = await bcrypt.hash(data.password, 10);

        // Always auto-provision a fresh tenant with the starter plan.
        const starterPlan = await prisma.plan.upsert({
            where: { slug: 'starter' },
            update: {},
            create: {
                slug: 'starter',
                name: 'Starter',
                branchesLimit: 1,
                seatsLimit: 5,
                menuItemsLimit: 50,
            },
        });

        const slugBase =
            normalizedEmail.split('@')[0]?.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'tenant';
        const tenant = await prisma.tenant.create({
            data: {
                name: `${data.name}'s Cafe`,
                slug: `${slugBase}-${Math.random().toString(36).slice(2, 6)}`,
                planId: starterPlan.id,
            },
        });

        await prisma.subscription.create({
            data: {
                tenantId: tenant.id,
                planId: starterPlan.id,
                status: 'ACTIVE',
                startedAt: new Date(),
            },
        });

        const resolvedTenantId = tenant.id;

        const user = await prisma.user.create({
            data: {
                name: data.name,
                email: normalizedEmail,
                // The signer always becomes the ADMIN owner of their own new tenant.
                role: 'ADMIN',
                tenantId: resolvedTenantId,
                password: hashedPassword,
            },
            select: {
                id: true,
                email: true,
                name: true,
                imageUrl: true,
                role: true,
                createdAt: true,
                updatedAt: true,
                tenantId: true,
                branches: true,
                tenant: true,
            },
        });

        const tokens = await this.generateTokens(user);
        await this.updateRefreshToken(user.id, tokens.refreshToken);

        return {
            ...tokens,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                imageUrl: user.imageUrl,
                role: user.role,
                branchIds: user.branches.map((b: any) => b.id),
                branches: user.branches,
                tenantId: user.tenantId,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        };
    }

    static async refreshToken(refreshToken: string) {
        try {
            const secret = requireSecret('JWT_REFRESH_SECRET');
            const decoded = jwt.verify(refreshToken, secret) as { id: string };

            const user = await prisma.user.findUnique({
                where: { id: decoded.id },
                select: {
                    id: true,
                    email: true,
                    role: true,
                    refreshToken: true,
                    tenantId: true,
                    branches: true,
                }
            });

            if (!user || !user.refreshToken) {
                throw new Error('Access Denied');
            }

            const isRefreshTokenValid = await bcrypt.compare(refreshToken, user.refreshToken);
            if (!isRefreshTokenValid) {
                throw new Error('Invalid Refresh Token');
            }

            const tokens = await this.generateTokens(user);
            await this.updateRefreshToken(user.id, tokens.refreshToken);

            return tokens;
        } catch (error) {
            throw new Error('Invalid or expired refresh token');
        }
    }

    static async logout(userId: string) {
        await prisma.user.updateMany({
            where: { id: userId },
            data: { refreshToken: null },
        });
    }

    private static async generateTokens(user: any) {
        const secret = requireSecret('JWT_SECRET');
        const refreshSecret = requireSecret('JWT_REFRESH_SECRET');

        const accessToken = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role,
                tenantId: user.tenantId,
                branchIds: user.branches?.map((b: any) => b.id) || [],
            },
            secret,
            { expiresIn: '15m' }
        );

        const refreshToken = jwt.sign(
            { id: user.id },
            refreshSecret,
            { expiresIn: '7d' }
        );

        return { accessToken, refreshToken };
    }

    static async getMe(userId: string) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                name: true,
                imageUrl: true,
                role: true,
                createdAt: true,
                updatedAt: true,
                isActive: true,
                tenantId: true,
                branches: true,
                tenant: true,
            },
        });

        if (!user || !user.isActive) {
            throw new Error('User not found or inactive');
        }

        // For ADMIN/SUPER_ADMIN, provide ALL branches of the tenant
        let branches = user.branches;
        if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
            branches = await prisma.branch.findMany({
                where: { tenantId: user.tenantId, isActive: true }
            });
        }

        return {
            id: user.id,
            email: user.email,
            name: user.name,
            imageUrl: user.imageUrl,
            role: user.role,
            branchIds: branches.map((b: any) => b.id),
            branches: branches,
            tenantId: user.tenantId,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };
    }

    private static async updateRefreshToken(userId: string, refreshToken: string) {
        const hash = await bcrypt.hash(refreshToken, 10);
        await prisma.user.updateMany({
            where: { id: userId },
            data: { refreshToken: hash },
        });
    }
}
