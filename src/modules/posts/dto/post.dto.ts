// src/modules/posts/dto/post.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PostType } from '@prisma/client';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreatePostDto {
    @ApiProperty({ enum: PostType, example: PostType.NOTICE })
    @IsEnum(PostType)
    @IsOptional()
    type?: PostType = PostType.NOTICE;

    @ApiProperty({ example: 'Weekend Range Maintenance' })
    @IsString()
    @IsNotEmpty()
    title: string;

    @ApiPropertyOptional({ example: '70m lanes closed Saturday 8–10 AM.' })
    @IsString()
    @IsOptional()
    summary?: string;

    @ApiProperty({ example: 'Please note that lanes 1–4 will be closed for target butt replacement...' })
    @IsString()
    @IsNotEmpty()
    body: string;

    @ApiPropertyOptional({ example: 'https://archery-club-site-production.up.railway.app/hero_bg.jpg' })
    @IsString()
    @IsOptional()
    coverImage?: string;

    @ApiPropertyOptional({ default: true, description: 'Visible to logged-out public visitors (e.g. archery.lk)' })
    @IsBoolean()
    @IsOptional()
    isPublic?: boolean = true;

    @ApiPropertyOptional({ default: true })
    @IsBoolean()
    @IsOptional()
    isPublished?: boolean = true;

    @ApiPropertyOptional({ default: false })
    @IsBoolean()
    @IsOptional()
    pinned?: boolean = false;
}

export class UpdatePostDto {
    @ApiPropertyOptional({ enum: PostType })
    @IsEnum(PostType)
    @IsOptional()
    type?: PostType;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    title?: string;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    summary?: string;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    body?: string;

    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    coverImage?: string;

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    isPublic?: boolean;

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    isPublished?: boolean;

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    pinned?: boolean;
}

export class ListPostsQueryDto extends PaginationQueryDto {
    @ApiPropertyOptional({ enum: PostType })
    @IsEnum(PostType)
    @IsOptional()
    type?: PostType;

    @ApiPropertyOptional({ description: 'Staff only: include unpublished drafts' })
    @IsString()
    @IsOptional()
    includeDrafts?: string;
}
