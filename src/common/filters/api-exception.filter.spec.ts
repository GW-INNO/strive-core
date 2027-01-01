// src/common/filters/api-exception.filter.spec.ts
import { BadRequestException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { ApiExceptionFilter } from './api-exception.filter';
import { buildPaginatedResponse } from '../dto/pagination.dto';

function makeHost(requestId?: string) {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
        switchToHttp: () => ({
            getResponse: () => ({ status }),
            getRequest: () => ({ requestId }),
        }),
    } as any;
    return { host, status, json };
}

describe('ApiExceptionFilter', () => {
    const filter = new ApiExceptionFilter();

    it('formats HttpException with standard error envelope and requestId', () => {
        const { host, status, json } = makeHost('req_abc');
        filter.catch(new UnauthorizedException('Missing or invalid session token'), host);

        expect(status).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
        expect(json).toHaveBeenCalledWith({
            error: {
                code: 'UNAUTHORIZED',
                message: 'Missing or invalid session token',
                requestId: 'req_abc',
                details: null,
            },
        });
    });

    it('formats class-validator array messages as VALIDATION_ERROR with details', () => {
        const { host, status, json } = makeHost('req_val');
        filter.catch(new BadRequestException(['email must be an email']), host);

        expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
        expect(json).toHaveBeenCalledWith({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Validation failed.',
                requestId: 'req_val',
                details: ['email must be an email'],
            },
        });
    });
});

describe('buildPaginatedResponse', () => {
    it('returns nextCursor and hasMore=true when rows exceed limit', () => {
        const rows = [{ id: '1' }, { id: '2' }, { id: '3' }];
        const res = buildPaginatedResponse(rows, 2);

        expect(res).toEqual({
            data: [{ id: '1' }, { id: '2' }],
            meta: { nextCursor: '2', hasMore: true },
        });
    });

    it('returns nextCursor=null and hasMore=false on last page', () => {
        const rows = [{ id: '1' }, { id: '2' }];
        const res = buildPaginatedResponse(rows, 2, 2);

        expect(res).toEqual({
            data: [{ id: '1' }, { id: '2' }],
            meta: { nextCursor: null, hasMore: false, total: 2 },
        });
    });
});
