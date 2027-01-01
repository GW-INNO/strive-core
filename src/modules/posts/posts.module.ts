// src/modules/posts/posts.module.ts
import { Module } from '@nestjs/common';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard';

@Module({
    controllers: [PostsController],
    providers: [PostsService, SessionAuthGuard],
    exports: [PostsService],
})
export class PostsModule {}
