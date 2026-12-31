// src/common/guards/session-auth.guard.ts
import {CanActivate, ExecutionContext, Injectable, UnauthorizedException} from '@nestjs/common';
import {PrismaService} from "../../database/prisma.service";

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

    constructor(private prisma: PrismaService) {
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const authHeader = request.headers.authorization;

        // 1. Sniff out the Authorization Header
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            console.error('[SessionAuthGuard] Missing or malformed Authorization header');
            throw new UnauthorizedException('Missing or invalid session token');
        }

        // 2. Safely parse and URL-decode the incoming session token string
        let token = authHeader.split(' ')[1];
        try {
            token = decodeURIComponent(token);
        } catch (e) {
            console.error('[SessionAuthGuard] Failed to decode token string');
        }

        const now = Date.now();
        const cached = this.cache.get(token);
        if (cached && cached.expiresAt > now && cached.sessionExpiresAt > now) {
            request.user = cached.user;
            return true;
        }

        // 3. Match against your pristine authSession database table records
        const session = await this.prisma.authSession.findUnique({
            where: {id: token},
            include: {user: true},
        });

        if (!session) {
            console.error('[SessionAuthGuard] Database miss: No session found matching token');
            throw new UnauthorizedException('Missing or invalid session token');
        }

        const sessionExpiresAtMs = new Date(session.expiresAt).getTime();
        if (sessionExpiresAtMs < now) {
            console.error('[SessionAuthGuard] Token expired. Expiry:', session.expiresAt);
            this.cache.delete(token);
            throw new UnauthorizedException('Missing or invalid session token');
        }

        // 4. Run your exact same cross-schema data sync logic directly here!
        const strideUser = await this.prisma.user.upsert({
            where: {id: session.userId},
            update: {},
            create: {
                id: session.userId,
                email: session.user.email,
                firstName: session.user.name?.split(' ')[0] || 'User',
                lastName: session.user.name?.split(' ')[1] || '',
            },
            // 🚀 Traverse the nested relation: User -> Memberships -> Roles
            include: {
                memberships: {
                    include: {
                        roles: true
                    }
                }
            }
        });

        // 5. Safely map the deeply nested roles into the dictionary your controller expects
        const formattedTenantRoles = strideUser.memberships?.reduce((acc: any, membership: any) => {
            acc[membership.tenantId] = membership.roles.map((r: any) => r.role);
            return acc;
        }, {}) || {};

        const userPayload = {
            ...strideUser,
            tenantRoles: formattedTenantRoles
        };

        if (this.cache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey) this.cache.delete(oldestKey);
        }

        this.cache.set(token, {
            user: userPayload,
            expiresAt: now + SESSION_CACHE_TTL_MS,
            sessionExpiresAt: sessionExpiresAtMs,
        });

        request.user = userPayload;
        return true;
    }
}
