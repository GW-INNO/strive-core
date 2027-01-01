// src/common/filters/api-exception.filter.ts
import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { RequestWithId } from '../middleware/request-id.middleware';

const STATUS_TO_CODE: Record<number, string> = {
    [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
    [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
    [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
    [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
    [HttpStatus.CONFLICT]: 'CONFLICT',
    [HttpStatus.UNPROCESSABLE_ENTITY]: 'VALIDATION_ERROR',
    [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
    [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_ERROR',
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
    private readonly logger = new Logger(ApiExceptionFilter.name);

    catch(exception: unknown, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse<Response>();
        const request = ctx.getRequest<RequestWithId>();
        const requestId = request?.requestId || null;

        let status = HttpStatus.INTERNAL_SERVER_ERROR;
        let code = 'INTERNAL_ERROR';
        let message = 'An unexpected error occurred.';
        let details: unknown = null;

        if (exception instanceof HttpException) {
            status = exception.getStatus();
            code = STATUS_TO_CODE[status] || `HTTP_${status}`;
            const exceptionResponse = exception.getResponse();

            if (typeof exceptionResponse === 'string') {
                message = exceptionResponse;
            } else if (exceptionResponse && typeof exceptionResponse === 'object') {
                const body = exceptionResponse as Record<string, any>;
                if (typeof body.code === 'string') {
                    code = body.code;
                }
                if (Array.isArray(body.message)) {
                    message = 'Validation failed.';
                    details = body.message;
                    code = 'VALIDATION_ERROR';
                } else if (typeof body.message === 'string') {
                    message = body.message;
                } else if (typeof body.error === 'string') {
                    message = body.error;
                }
            }
        } else if (exception instanceof Error) {
            this.logger.error(`[${requestId}] Unhandled exception: ${exception.message}`, exception.stack);
        }

        response.status(status).json({
            error: {
                code,
                message,
                requestId,
                details,
            },
        });
    }
}
