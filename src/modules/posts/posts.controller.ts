// src/modules/posts/posts.controller.ts
import {
    Body,
    Controller,
    Delete,
    Get,
    Headers,
    HttpStatus,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PostsService } from './posts.service';
import { CreatePostDto, ListPostsQueryDto, UpdatePostDto } from './dto/post.dto';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ApiTenantId } from '../../common/decorators/tenant-header.decorator';

@ApiTags('Posts, Notices & Alerts')
@ApiTenantId()
@Controller('posts')
export class PostsController {
    constructor(
        private readonly postsService: PostsService,
        private readonly sessionAuthGuard: SessionAuthGuard,
    ) {}

    private async tryResolveViewer(req: any, tenantId: string) {
        if (!req.headers?.authorization) {
            return {};
        }
        try {
            const ok = await this.sessionAuthGuard.canActivate({
                switchToHttp: () => ({ getRequest: () => req }),
            } as any);
            if (ok && req.user) {
                return this.postsService.resolveViewerContext(tenantId, req.user);
            }
        } catch {
            // Treat invalid/expired token on public read as anonymous visitor
        }
        return {};
    }

    @Get()
    @ApiOperation({ summary: 'List posts, notices, alerts, and blogs (cursor-paginated)' })
    @ApiResponse({ status: HttpStatus.OK, description: 'Returns { data, meta } envelope.' })
    async listPosts(
        @Headers('x-tenant-id') tenantId: string,
        @Query() query: ListPostsQueryDto,
        @Req() req: any,
    ) {
        const resolvedTenantId = tenantId || req.tenantId;
        const viewer = await this.tryResolveViewer(req, resolvedTenantId);
        return this.postsService.listPosts(resolvedTenantId, query, viewer);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a single post/notice by ID' })
    async getPostById(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Req() req: any,
    ) {
        const resolvedTenantId = tenantId || req.tenantId;
        const viewer = await this.tryResolveViewer(req, resolvedTenantId);
        return this.postsService.getPostById(resolvedTenantId, id, viewer);
    }

    @Post()
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER', 'TRAINER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Create a notice, alert, blog, or news post' })
    @ApiResponse({ status: HttpStatus.CREATED, description: 'Post created.' })
    async createPost(
        @Headers('x-tenant-id') tenantId: string,
        @CurrentUser() user: any,
        @Body() dto: CreatePostDto,
        @Req() req: any,
    ) {
        const resolvedTenantId = tenantId || req.tenantId;
        return this.postsService.createPost(resolvedTenantId, user.id, dto);
    }

    @Patch(':id')
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER', 'TRAINER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Update a post, notice, alert, or blog' })
    async updatePost(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Body() dto: UpdatePostDto,
        @Req() req: any,
    ) {
        const resolvedTenantId = tenantId || req.tenantId;
        return this.postsService.updatePost(resolvedTenantId, id, dto);
    }

    @Delete(':id')
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Delete a post/notice' })
    async deletePost(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Req() req: any,
    ) {
        const resolvedTenantId = tenantId || req.tenantId;
        return this.postsService.deletePost(resolvedTenantId, id);
    }
}
