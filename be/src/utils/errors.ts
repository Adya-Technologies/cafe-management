import { Prisma } from '@prisma/client';

/**
 * Converts any thrown error into a safe, user-facing message.
 *
 * Raw Prisma/driver errors contain internal query text and absolute server
 * file paths, which must never be sent to clients. Known Prisma errors are
 * mapped to friendly messages; anything that still looks like an ORM/internal
 * error is replaced with the generic fallback.
 */
export const safeErrorMessage = (error: unknown, fallback: string): string => {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        switch (error.code) {
            case 'P2002':
                return 'That already exists';
            case 'P2003':
                return 'This is still used by other records';
            case 'P2025':
                return 'Record not found';
            default:
                return fallback;
        }
    }

    if (
        error instanceof Prisma.PrismaClientValidationError ||
        error instanceof Prisma.PrismaClientInitializationError ||
        error instanceof Prisma.PrismaClientUnknownRequestError ||
        error instanceof Prisma.PrismaClientRustPanicError
    ) {
        return fallback;
    }

    if (error instanceof Error) {
        const message = error.message || '';
        // Defensive: never surface anything that leaks internals (file paths,
        // prisma invocation dumps, stack-like text).
        if (/prisma\.|invocation|\/[a-z].*\.(ts|js):|\n\s+at\s/i.test(message)) {
            return fallback;
        }
        return message;
    }

    return fallback;
};
