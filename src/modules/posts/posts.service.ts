// src/modules/posts/posts.service.ts
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MembershipStatus, PostType, Role } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResponse } from '../../common/dto/pagination.dto';
import { CreatePostDto, ListPostsQueryDto, UpdatePostDto } from './dto/post.dto';

export interface PostViewerContext {
    userId?: string;
    isGlobalAdmin?: boolean;
    roles?: string[];
    isActiveMember?: boolean;
}

@Injectable()
export class PostsService {
    constructor(private readonly prisma: PrismaService) {}

    private ensureTenantId(tenantId?: string) {
        if (!tenantId) {
            throw new BadRequestException('X-Tenant-ID or X-Tenant-Slug header is required.');
        }
    }

    async listPosts(tenantId: string, query: ListPostsQueryDto, viewer: PostViewerContext = {}) {
        this.ensureTenantId(tenantId);

        const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);
        const isStaff =
            viewer.isGlobalAdmin ||
            (viewer.roles || []).some((r) => ([Role.ORG_ADMIN, Role.MANAGER, Role.TRAINER] as string[]).includes(r));
        const canSeeMemberOnly = isStaff || viewer.isActiveMember === true;
        const includeDrafts = isStaff && query.includeDrafts === 'true';

        const where: any = {
            tenantId,
            ...(query.type ? { type: query.type } : {}),
            ...(!includeDrafts ? { isPublished: true } : {}),
            ...(!canSeeMemberOnly ? { isPublic: true } : {}),
        };

        const rows = await this.prisma.post.findMany({
            where,
            include: {
                author: {
                    select: { id: true, firstName: true, lastName: true },
                },
            },
            orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
            take: limit + 1,
            ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        });

        return buildPaginatedResponse(rows, limit);
    }

    async getPostById(tenantId: string, postId: string, viewer: PostViewerContext = {}) {
        this.ensureTenantId(tenantId);

        const post = await this.prisma.post.findFirst({
            where: { id: postId, tenantId },
            include: {
                author: {
                    select: { id: true, firstName: true, lastName: true },
                },
            },
        });

        if (!post) {
            throw new NotFoundException('Post not found.');
        }

        const isStaff =
            viewer.isGlobalAdmin ||
            (viewer.roles || []).some((r) => ([Role.ORG_ADMIN, Role.MANAGER, Role.TRAINER] as string[]).includes(r));

        if (!post.isPublished && !isStaff) {
            throw new NotFoundException('Post not found.');
        }

        if (!post.isPublic && !isStaff && !viewer.isActiveMember) {
            throw new ForbiddenException('Club membership required to view this notice.');
        }

        return post;
    }

    async createPost(tenantId: string, authorId: string, dto: CreatePostDto) {
        this.ensureTenantId(tenantId);

        const isPublished = dto.isPublished ?? true;
        return this.prisma.post.create({
            data: {
                tenantId,
                authorId,
                type: dto.type ?? PostType.NOTICE,
                title: dto.title.trim(),
                summary: dto.summary?.trim() || null,
                body: dto.body,
                coverImage: dto.coverImage?.trim() || null,
                isPublic: dto.isPublic ?? true,
                isPublished,
                pinned: dto.pinned ?? false,
                publishedAt: isPublished ? new Date() : null,
            },
            include: {
                author: {
                    select: { id: true, firstName: true, lastName: true },
                },
            },
        });
    }

    async updatePost(tenantId: string, postId: string, dto: UpdatePostDto) {
        this.ensureTenantId(tenantId);

        const existing = await this.prisma.post.findFirst({
            where: { id: postId, tenantId },
        });
        if (!existing) {
            throw new NotFoundException('Post not found.');
        }

        const nextPublished = dto.isPublished !== undefined ? dto.isPublished : existing.isPublished;
        const publishedAt =
            nextPublished && !existing.publishedAt ? new Date() : !nextPublished ? null : existing.publishedAt;

        return this.prisma.post.update({
            where: { id: postId },
            data: {
                ...(dto.type !== undefined ? { type: dto.type } : {}),
                ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
                ...(dto.summary !== undefined ? { summary: dto.summary?.trim() || null } : {}),
                ...(dto.body !== undefined ? { body: dto.body } : {}),
                ...(dto.coverImage !== undefined ? { coverImage: dto.coverImage?.trim() || null } : {}),
                ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
                ...(dto.isPublished !== undefined ? { isPublished: dto.isPublished, publishedAt } : {}),
                ...(dto.pinned !== undefined ? { pinned: dto.pinned } : {}),
            },
            include: {
                author: {
                    select: { id: true, firstName: true, lastName: true },
                },
            },
        });
    }

    async deletePost(tenantId: string, postId: string) {
        this.ensureTenantId(tenantId);

        const existing = await this.prisma.post.findFirst({
            where: { id: postId, tenantId },
        });
        if (!existing) {
            throw new NotFoundException('Post not found.');
        }

        await this.prisma.post.delete({ where: { id: postId } });
        return { deleted: true, id: postId };
    }

    async resolveViewerContext(tenantId: string, user: any): Promise<PostViewerContext> {
        if (!user) return {};
        const roles: string[] = user.tenantRoles?.[tenantId] || [];
        let isActiveMember = false;
        if (tenantId && user.id) {
            const mem = await this.prisma.membership.findUnique({
                where: { userId_tenantId: { userId: user.id, tenantId } },
                select: { status: true },
            });
            isActiveMember = mem?.status === MembershipStatus.ACTIVE || mem?.status === MembershipStatus.GRACE_PERIOD;
        }
        return {
            userId: user.id,
            isGlobalAdmin: user.isGlobalAdmin === true,
            roles,
            isActiveMember,
        };
    }
}
