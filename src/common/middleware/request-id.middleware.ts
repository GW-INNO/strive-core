// src/common/middleware/request-id.middleware.ts
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';

export interface RequestWithId extends Request {
    requestId?: string;
}

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
    use(req: RequestWithId, res: Response, next: NextFunction) {
        const incoming = req.headers['x-request-id'];
        const requestId =
            typeof incoming === 'string' && incoming.trim().length > 0
                ? incoming.trim()
                : `req_${randomUUID()}`;
        req.requestId = requestId;
        res.setHeader('X-Request-ID', requestId);
        next();
    }
}
