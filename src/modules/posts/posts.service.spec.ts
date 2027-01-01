// src/modules/posts/posts.service.spec.ts
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PostType, Role } from '@prisma/client';
import { PostsService } from './posts.service';

const mockPrisma = {
    post: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
    },
    membership: {
        findUnique: jest.fn(),
    },
};

describe('PostsService', () => {
    let service: PostsService;

    beforeEach(() => {
        jest.clearAllMocks();
        service = new PostsService(mockPrisma as any);
    });

    it('restricts anonymous viewers to published + public posts with cursor envelope', async () => {
        mockPrisma.post.findMany.mockResolvedValue([
            { id: 'p1', title: 'Public Notice' },
            { id: 'p2', title: 'Second' },
        ]);

        const result = await service.listPosts('tenant-1', { limit: 1 });

        expect(mockPrisma.post.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    tenantId: 'tenant-1',
                    isPublished: true,
                    isPublic: true,
                },
                take: 2,
            }),
        );
        expect(result).toEqual({
            data: [{ id: 'p1', title: 'Public Notice' }],
            meta: { nextCursor: 'p1', hasMore: true },
        });
    });

    it('allows active members to see member-only notices', async () => {
        mockPrisma.post.findMany.mockResolvedValue([{ id: 'p1' }]);

        await service.listPosts('tenant-1', {}, { isActiveMember: true });

        expect(mockPrisma.post.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { tenantId: 'tenant-1', isPublished: true },
            }),
        );
    });

    it('allows staff to include drafts', async () => {
        mockPrisma.post.findMany.mockResolvedValue([]);

        await service.listPosts('tenant-1', { includeDrafts: 'true' }, { roles: [Role.ORG_ADMIN] });

        expect(mockPrisma.post.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { tenantId: 'tenant-1' },
            }),
        );
    });

    it('blocks non-members from reading member-only posts', async () => {
        mockPrisma.post.findFirst.mockResolvedValue({
            id: 'p1',
            tenantId: 'tenant-1',
            isPublished: true,
            isPublic: false,
        });

        await expect(service.getPostById('tenant-1', 'p1', {})).rejects.toThrow(ForbiddenException);
    });

    it('creates a post with trimmed title and publishedAt', async () => {
        mockPrisma.post.create.mockResolvedValue({ id: 'p-new', type: PostType.ALERT });

        const res = await service.createPost('tenant-1', 'user-1', {
            type: PostType.ALERT,
            title: '  Rain Delay  ',
            body: 'Range closed until 4 PM.',
        });

        expect(mockPrisma.post.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    tenantId: 'tenant-1',
                    authorId: 'user-1',
                    type: PostType.ALERT,
                    title: 'Rain Delay',
                    isPublished: true,
                    isPublic: true,
                }),
            }),
        );
        expect(res.id).toBe('p-new');
    });

    it('throws NotFoundException when updating missing post', async () => {
        mockPrisma.post.findFirst.mockResolvedValue(null);
        await expect(service.updatePost('tenant-1', 'missing', { title: 'x' })).rejects.toThrow(NotFoundException);
    });
});
