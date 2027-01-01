// src/common/middleware/tenant.middleware.ts
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { PrismaService } from '../../database/prisma.service';

// Extend the Express Request interface to include our tenantId
export interface TenantRequest extends Request {
    tenantId?: string;
}

const SLUG_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_SLUG_CACHE = 200;
const slugCache = new Map<string, { id: string; expiresAt: number }>();

@Injectable()
export class TenantMiddleware implements NestMiddleware {
    constructor(private readonly prisma: PrismaService) {}

    async use(req: TenantRequest, res: Response, next: NextFunction) {
        const tenantId = req.headers['x-tenant-id'] as string | undefined;
        if (tenantId) {
            req.tenantId = tenantId;
            return next();
        }

        const tenantSlug = req.headers['x-tenant-slug'] as string | undefined;
        if (tenantSlug && tenantSlug.trim().length > 0) {
            const key = tenantSlug.trim().toLowerCase();
            const now = Date.now();
            const cached = slugCache.get(key);
            if (cached && cached.expiresAt > now) {
                req.tenantId = cached.id;
                req.headers['x-tenant-id'] = cached.id;
                return next();
            }

            try {
                const tenant = await this.prisma.tenant.findFirst({
                    where: {
                        OR: [{ slug: key }, { domain: key }],
                    },
                    select: { id: true },
                });

                if (tenant?.id) {
                    if (slugCache.size >= MAX_SLUG_CACHE) {
                        const oldest = slugCache.keys().next().value;
                        if (oldest) slugCache.delete(oldest);
                    }
                    slugCache.set(key, { id: tenant.id, expiresAt: now + SLUG_CACHE_TTL_MS });
                    req.tenantId = tenant.id;
                    req.headers['x-tenant-id'] = tenant.id;
                }
            } catch {
                // Leave unset so downstream guards/controllers handle missing tenant cleanly
            }
        }

        next();
    }
}
