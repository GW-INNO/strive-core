// src/common/dto/pagination.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class PaginationQueryDto {
    @ApiPropertyOptional({ description: 'Opaque cursor for fetching the next page' })
    @IsString()
    @IsOptional()
    cursor?: string;

    @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    @IsOptional()
    limit?: number = 25;
}

export class PaginationMetaDto {
    @ApiProperty({ nullable: true, example: null })
    nextCursor: string | null;

    @ApiProperty({ example: false })
    hasMore: boolean;

    @ApiPropertyOptional({ example: 42 })
    total?: number;
}

export interface PaginatedResponse<T> {
    data: T[];
    meta: PaginationMetaDto;
}

/**
 * Converts a `limit + 1` query result into a standard `{ data, meta }` envelope.
 */
export function buildPaginatedResponse<T extends { id: string }>(
    rows: T[],
    limit: number,
    total?: number,
): PaginatedResponse<T> {
    const safeLimit = Math.min(Math.max(limit || 25, 1), 100);
    const hasMore = rows.length > safeLimit;
    const data = hasMore ? rows.slice(0, safeLimit) : rows;
    const nextCursor = hasMore && data.length > 0 ? data[data.length - 1].id : null;

    return {
        data,
        meta: {
            nextCursor,
            hasMore,
            ...(total !== undefined ? { total } : {}),
        },
    };
}
