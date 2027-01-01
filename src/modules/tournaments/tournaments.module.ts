// src/modules/tournaments/tournaments.module.ts
import { Module } from '@nestjs/common';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from './tournaments.service';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard';

@Module({
    controllers: [TournamentsController],
    providers: [TournamentsService, SessionAuthGuard],
    exports: [TournamentsService],
})
export class TournamentsModule {}
