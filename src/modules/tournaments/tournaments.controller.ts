// src/modules/tournaments/tournaments.controller.ts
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
import { TournamentsService } from './tournaments.service';
import {
    CreateDivisionDto,
    CreateEntryDto,
    CreateTournamentDto,
    ListTournamentsQueryDto,
    RecordScoreDto,
    TargetDrawDto,
    UpdateTournamentDto,
} from './dto/tournament.dto';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ApiTenantId } from '../../common/decorators/tenant-header.decorator';

@ApiTags('Tournaments (Ianseo-aligned)')
@ApiTenantId()
@Controller('tournaments')
export class TournamentsController {
    constructor(
        private readonly tournamentsService: TournamentsService,
        private readonly sessionAuthGuard: SessionAuthGuard,
    ) {}

    private async tryResolveViewer(req: any, tenantId: string) {
        if (!req.headers?.authorization) return {};
        try {
            const ok = await this.sessionAuthGuard.canActivate({
                switchToHttp: () => ({ getRequest: () => req }),
            } as any);
            if (ok && req.user) {
                return {
                    userId: req.user.id,
                    isGlobalAdmin: req.user.isGlobalAdmin === true,
                    roles: req.user.tenantRoles?.[tenantId] || [],
                };
            }
        } catch {
            // Anonymous on invalid token for public endpoints
        }
        return {};
    }

    @Get()
    @ApiOperation({ summary: 'List tournaments (cursor-paginated)' })
    @ApiResponse({ status: HttpStatus.OK, description: 'Returns { data, meta } envelope.' })
    async listTournaments(
        @Headers('x-tenant-id') tenantId: string,
        @Query() query: ListTournamentsQueryDto,
        @Req() req: any,
    ) {
        const resolved = tenantId || req.tenantId;
        const viewer = await this.tryResolveViewer(req, resolved);
        return this.tournamentsService.listTournaments(resolved, query, viewer);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get tournament details, divisions, entries, and scores' })
    async getTournament(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Req() req: any,
    ) {
        const resolved = tenantId || req.tenantId;
        const viewer = await this.tryResolveViewer(req, resolved);
        return this.tournamentsService.getTournament(resolved, id, viewer);
    }

    @Get(':id/standings')
    @ApiOperation({ summary: 'Get Ianseo-ranked qualification standings (Total -> 10+X -> X)' })
    async getStandings(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Query('divisionId') divisionId: string | undefined,
        @Req() req: any,
    ) {
        return this.tournamentsService.getStandings(tenantId || req.tenantId, id, divisionId);
    }

    @Post()
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER', 'TRAINER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Create a tournament' })
    async createTournament(
        @Headers('x-tenant-id') tenantId: string,
        @Body() dto: CreateTournamentDto,
        @Req() req: any,
    ) {
        return this.tournamentsService.createTournament(tenantId || req.tenantId, dto);
    }

    @Patch(':id')
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER', 'TRAINER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Update tournament details or status' })
    async updateTournament(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Body() dto: UpdateTournamentDto,
        @Req() req: any,
    ) {
        return this.tournamentsService.updateTournament(tenantId || req.tenantId, id, dto);
    }

    @Delete(':id')
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Delete a tournament' })
    async deleteTournament(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Req() req: any,
    ) {
        return this.tournamentsService.deleteTournament(tenantId || req.tenantId, id);
    }

    @Post(':id/divisions')
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER', 'TRAINER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Add a bow/age division to a tournament' })
    async addDivision(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Body() dto: CreateDivisionDto,
        @Req() req: any,
    ) {
        return this.tournamentsService.addDivision(tenantId || req.tenantId, id, dto);
    }

    @Post(':id/entries')
    @ApiOperation({ summary: 'Register an archer or school guest entry in a tournament' })
    async addEntry(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Body() dto: CreateEntryDto,
        @Req() req: any,
    ) {
        const resolved = tenantId || req.tenantId;
        const viewer = await this.tryResolveViewer(req, resolved);
        return this.tournamentsService.addEntry(resolved, id, dto, viewer);
    }

    @Post(':id/targets/draw')
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER', 'TRAINER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Run Ianseo-style round-robin target draw mixing clubs/schools' })
    async drawTargets(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Body() dto: TargetDrawDto,
        @Req() req: any,
    ) {
        return this.tournamentsService.drawTargets(tenantId || req.tenantId, id, dto);
    }

    @Post(':id/scores')
    @UseGuards(SessionAuthGuard, RolesGuard)
    @Roles('ORG_ADMIN', 'MANAGER', 'TRAINER')
    @ApiBearerAuth('Bearer-auth')
    @ApiOperation({ summary: 'Record or update a qualification end score (arrow-by-arrow)' })
    async recordScore(
        @Headers('x-tenant-id') tenantId: string,
        @Param('id') id: string,
        @Body() dto: RecordScoreDto,
        @Req() req: any,
    ) {
        return this.tournamentsService.recordScore(tenantId || req.tenantId, id, dto);
    }
}
