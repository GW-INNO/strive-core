// src/common/guards/session-auth.guard.ts
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import jwksRsa from 'jwks-rsa';
import { PrismaService } from '../../database/prisma.service';

interface CachedSessionUser {
    user: any;
    expiresAt: number;
    sessionExpiresAt: number;
}

const SESSION_CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 500;

@Injectable()
export class SessionAuthGuard implements CanActivate {
    private readonly cache = new Map<string, CachedSessionUser>();
    private readonly jwksClient: jwksRsa.JwksClient;

    constructor(private prisma: PrismaService) {
        const jwksUri =
            process.env.JWKS_URI ||
            `${(process.env.BETTER_AUTH_URL || 'https://dsmhgroup.com').replace(/\/$/, '')}/api/auth/jwks`;

        this.jwksClient = jwksRsa({
            jwksUri,
            cache: true,
            cacheMaxAge: 10 * 60 * 1000, // 10 minutes
            rateLimit: true,
            jwksRequestsPerMinute: 10,
        });
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const authHeader = request.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new UnauthorizedException('Missing or invalid session token');
        }

        let token = authHeader.split(' ')[1];
        try {
            token = decodeURIComponent(token);
        } catch {
            // Keep raw token if decoding fails
        }

        const now = Date.now();

        // Fast path: RS256 JWT issued by Better Auth (/api/auth/token)
        if (this.looksLikeJwt(token)) {
            const payload = await this.verifyJwt(token);
            const userId = typeof payload.sub === 'string' ? payload.sub : null;
            if (!userId) {
                throw new UnauthorizedException('JWT missing subject claim');
            }

            const cacheKey = `jwt:${userId}`;
            const cached = this.cache.get(cacheKey);
            if (cached && cached.expiresAt > now) {
                request.user = cached.user;
                return true;
            }

            const userPayload = await this.loadOrProvisionUser({
                id: userId,
                email: typeof payload.email === 'string' ? payload.email : '',
                name: typeof payload.name === 'string' ? payload.name : '',
            });

            this.setCache(cacheKey, {
                user: userPayload,
                expiresAt: now + SESSION_CACHE_TTL_MS,
                sessionExpiresAt: payload.exp ? payload.exp * 1000 : now + SESSION_CACHE_TTL_MS,
            });

            request.user = userPayload;
            return true;
        }

        // Backward-compatible path: legacy Better Auth session row ID
        const cached = this.cache.get(token);
        if (cached && cached.expiresAt > now && cached.sessionExpiresAt > now) {
            request.user = cached.user;
            return true;
        }

        const session = await this.prisma.authSession.findUnique({
            where: { id: token },
            include: { user: true },
        });

        if (!session) {
            throw new UnauthorizedException('Missing or invalid session token');
        }

        const sessionExpiresAtMs = new Date(session.expiresAt).getTime();
        if (sessionExpiresAtMs < now) {
            this.cache.delete(token);
            throw new UnauthorizedException('Missing or invalid session token');
        }

        const userPayload = await this.loadOrProvisionUser({
            id: session.userId,
            email: session.user.email,
            name: session.user.name || '',
        });

        this.setCache(token, {
            user: userPayload,
            expiresAt: now + SESSION_CACHE_TTL_MS,
            sessionExpiresAt: sessionExpiresAtMs,
        });

        request.user = userPayload;
        return true;
    }

    private looksLikeJwt(token: string): boolean {
        return token.split('.').length === 3;
    }

    private verifyJwt(token: string): Promise<jwt.JwtPayload> {
        return new Promise((resolve, reject) => {
            jwt.verify(
                token,
                (header, callback) => {
                    if (!header.kid) {
                        return callback(new Error('JWT missing kid header'));
                    }
                    this.jwksClient.getSigningKey(header.kid, (err, key) => {
                        if (err || !key) {
                            return callback(err || new Error('Signing key not found'));
                        }
                        callback(null, key.getPublicKey());
                    });
                },
                { algorithms: ['RS256'] },
                (err, decoded) => {
                    if (err || !decoded || typeof decoded === 'string') {
                        return reject(new UnauthorizedException('Invalid or expired JWT'));
                    }
                    resolve(decoded);
                },
            );
        });
    }

    private async loadOrProvisionUser(info: { id: string; email: string; name: string }) {
        const strideUser = await this.prisma.user.upsert({
            where: { id: info.id },
            update: {},
            create: {
                id: info.id,
                email: info.email,
                firstName: info.name?.split(' ')[0] || 'User',
                lastName: info.name?.split(' ').slice(1).join(' ') || '',
            },
            include: {
                memberships: {
                    include: {
                        roles: true,
                    },
                },
            },
        });

        const formattedTenantRoles =
            strideUser.memberships?.reduce((acc: any, membership: any) => {
                acc[membership.tenantId] = membership.roles.map((r: any) => r.role);
                return acc;
            }, {}) || {};

        return {
            ...strideUser,
            tenantRoles: formattedTenantRoles,
        };
    }

    private setCache(key: string, value: CachedSessionUser) {
        if (this.cache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey) this.cache.delete(oldestKey);
        }
        this.cache.set(key, value);
    }
}
