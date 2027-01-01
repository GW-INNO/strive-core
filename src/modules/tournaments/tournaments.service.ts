// src/modules/tournaments/tournaments.service.ts
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Role, TournamentEntryStatus, TournamentRules, TournamentStatus, TournamentType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResponse } from '../../common/dto/pagination.dto';
import {
    CreateDivisionDto,
    CreateEntryDto,
    CreateTournamentDto,
    ListTournamentsQueryDto,
    RecordScoreDto,
    TargetDrawDto,
    UpdateTournamentDto,
} from './dto/tournament.dto';
import { assignTargetsRoundRobin, rankQualificationStandings, scoreArrowEnd } from './tournaments.scoring';

export interface TournamentViewer {
    userId?: string;
    isGlobalAdmin?: boolean;
    roles?: string[];
}

@Injectable()
export class TournamentsService {
    constructor(private readonly prisma: PrismaService) {}

    private ensureTenantId(tenantId?: string) {
        if (!tenantId) {
            throw new BadRequestException('X-Tenant-ID or X-Tenant-Slug header is required.');
        }
    }

    private isStaff(viewer: TournamentViewer): boolean {
        return (
            viewer.isGlobalAdmin === true ||
            (viewer.roles || []).some((r) => ([Role.ORG_ADMIN, Role.MANAGER, Role.TRAINER] as string[]).includes(r))
        );
    }

    async listTournaments(tenantId: string, query: ListTournamentsQueryDto, viewer: TournamentViewer = {}) {
        this.ensureTenantId(tenantId);
        const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);
        const staff = this.isStaff(viewer);
        const includeDrafts = staff && query.includeDrafts === 'true';

        const rows = await this.prisma.tournament.findMany({
            where: {
                tenantId,
                ...(query.status ? { status: query.status } : {}),
                ...(!includeDrafts ? { status: query.status ?? { not: TournamentStatus.DRAFT }, isPublic: true } : {}),
            },
            include: {
                divisions: { orderBy: { createdAt: 'asc' } },
                _count: { select: { entries: true } },
            },
            orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
            take: limit + 1,
            ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        });

        return buildPaginatedResponse(rows, limit);
    }

    async getTournament(tenantId: string, id: string, viewer: TournamentViewer = {}) {
        this.ensureTenantId(tenantId);
        const tournament = await this.prisma.tournament.findFirst({
            where: { id, tenantId },
            include: {
                divisions: { orderBy: { createdAt: 'asc' } },
                entries: {
                    include: {
                        division: true,
                        membership: {
                            include: {
                                user: { select: { id: true, firstName: true, lastName: true, email: true } },
                            },
                        },
                        scores: { orderBy: { endNumber: 'asc' } },
                    },
                    orderBy: [{ targetAssignment: 'asc' }, { createdAt: 'asc' }],
                },
            },
        });

        if (!tournament) throw new NotFoundException('Tournament not found.');
        if (tournament.status === TournamentStatus.DRAFT && !this.isStaff(viewer)) {
            throw new NotFoundException('Tournament not found.');
        }

        return tournament;
    }

    async createTournament(tenantId: string, dto: CreateTournamentDto) {
        this.ensureTenantId(tenantId);
        return this.prisma.tournament.create({
            data: {
                tenantId,
                name: dto.name.trim(),
                code: dto.code?.trim() || null,
                type: dto.type ?? TournamentType.OUTDOOR_TARGET,
                rules: dto.rules ?? TournamentRules.WA,
                venue: dto.venue?.trim() || null,
                startDate: new Date(dto.startDate),
                endDate: dto.endDate ? new Date(dto.endDate) : null,
                registrationDeadline: dto.registrationDeadline ? new Date(dto.registrationDeadline) : null,
                status: dto.status ?? TournamentStatus.DRAFT,
                isPublic: dto.isPublic ?? true,
                entryFee: dto.entryFee !== undefined ? dto.entryFee : null,
            },
            include: { divisions: true, _count: { select: { entries: true } } },
        });
    }

    async updateTournament(tenantId: string, id: string, dto: UpdateTournamentDto) {
        this.ensureTenantId(tenantId);
        const existing = await this.prisma.tournament.findFirst({ where: { id, tenantId } });
        if (!existing) throw new NotFoundException('Tournament not found.');

        return this.prisma.tournament.update({
            where: { id },
            data: {
                ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
                ...(dto.code !== undefined ? { code: dto.code?.trim() || null } : {}),
                ...(dto.type !== undefined ? { type: dto.type } : {}),
                ...(dto.rules !== undefined ? { rules: dto.rules } : {}),
                ...(dto.venue !== undefined ? { venue: dto.venue?.trim() || null } : {}),
                ...(dto.startDate !== undefined ? { startDate: new Date(dto.startDate) } : {}),
                ...(dto.endDate !== undefined ? { endDate: dto.endDate ? new Date(dto.endDate) : null } : {}),
                ...(dto.registrationDeadline !== undefined
                    ? { registrationDeadline: dto.registrationDeadline ? new Date(dto.registrationDeadline) : null }
                    : {}),
                ...(dto.status !== undefined ? { status: dto.status } : {}),
                ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
                ...(dto.entryFee !== undefined ? { entryFee: dto.entryFee } : {}),
            },
            include: { divisions: true, _count: { select: { entries: true } } },
        });
    }

    async deleteTournament(tenantId: string, id: string) {
        this.ensureTenantId(tenantId);
        const existing = await this.prisma.tournament.findFirst({ where: { id, tenantId } });
        if (!existing) throw new NotFoundException('Tournament not found.');
        await this.prisma.tournament.delete({ where: { id } });
        return { deleted: true, id };
    }

    async addDivision(tenantId: string, tournamentId: string, dto: CreateDivisionDto) {
        this.ensureTenantId(tenantId);
        const tournament = await this.prisma.tournament.findFirst({ where: { id: tournamentId, tenantId } });
        if (!tournament) throw new NotFoundException('Tournament not found.');

        return this.prisma.tournamentDivision.create({
            data: {
                tournamentId,
                label: dto.label.trim(),
                bowDivision: dto.bowDivision.trim().toUpperCase(),
                ageClass: dto.ageClass.trim().toUpperCase(),
                gender: dto.gender?.trim().toUpperCase() || null,
                distanceMeters: dto.distanceMeters ?? 70,
                targetFaceCm: dto.targetFaceCm ?? 122,
                endsCount: dto.endsCount ?? 6,
                arrowsPerEnd: dto.arrowsPerEnd ?? 6,
            },
        });
    }

    async addEntry(tenantId: string, tournamentId: string, dto: CreateEntryDto, viewer: TournamentViewer = {}) {
        this.ensureTenantId(tenantId);
        const tournament = await this.prisma.tournament.findFirst({ where: { id: tournamentId, tenantId } });
        if (!tournament) throw new NotFoundException('Tournament not found.');

        const division = await this.prisma.tournamentDivision.findFirst({
            where: { id: dto.divisionId, tournamentId },
        });
        if (!division) throw new NotFoundException('Division not found in this tournament.');

        let membershipId: string | null = null;
        if (viewer.userId && !dto.guestName) {
            const mem = await this.prisma.membership.findUnique({
                where: { userId_tenantId: { userId: viewer.userId, tenantId } },
                select: { id: true },
            });
            membershipId = mem?.id || null;
        }

        if (!membershipId && !dto.guestName?.trim()) {
            throw new BadRequestException('guestName is required when registering without a club membership.');
        }

        const isStaff = this.isStaff(viewer);
        return this.prisma.tournamentEntry.create({
            data: {
                tournamentId,
                divisionId: dto.divisionId,
                membershipId,
                guestName: dto.guestName?.trim() || null,
                clubOrSchool: dto.clubOrSchool?.trim() || null,
                email: dto.email?.trim() || null,
                phone: dto.phone?.trim() || null,
                bibNumber: dto.bibNumber?.trim() || null,
                status: isStaff && dto.status ? dto.status : TournamentEntryStatus.CONFIRMED,
            },
            include: {
                division: true,
                membership: {
                    include: { user: { select: { firstName: true, lastName: true, email: true } } },
                },
            },
        });
    }

    async drawTargets(tenantId: string, tournamentId: string, dto: TargetDrawDto) {
        this.ensureTenantId(tenantId);
        const tournament = await this.prisma.tournament.findFirst({ where: { id: tournamentId, tenantId } });
        if (!tournament) throw new NotFoundException('Tournament not found.');

        const entries = await this.prisma.tournamentEntry.findMany({
            where: {
                tournamentId,
                status: { not: TournamentEntryStatus.SCRATCHED },
                ...(dto.divisionId ? { divisionId: dto.divisionId } : {}),
            },
            select: { id: true, clubOrSchool: true },
        });

        const assignments = assignTargetsRoundRobin(entries, dto.archersPerTarget ?? 4);
        await this.prisma.$transaction(
            assignments.map((a) =>
                this.prisma.tournamentEntry.update({
                    where: { id: a.entryId },
                    data: { targetAssignment: a.targetAssignment },
                }),
            ),
        );

        return { assigned: assignments.length, assignments };
    }

    async recordScore(tenantId: string, tournamentId: string, dto: RecordScoreDto) {
        this.ensureTenantId(tenantId);
        const entry = await this.prisma.tournamentEntry.findFirst({
            where: { id: dto.entryId, tournamentId, tournament: { tenantId } },
        });
        if (!entry) throw new NotFoundException('Tournament entry not found.');

        const scored = scoreArrowEnd(dto.arrows);
        return this.prisma.qualificationScore.upsert({
            where: {
                entryId_endNumber: {
                    entryId: dto.entryId,
                    endNumber: dto.endNumber,
                },
            },
            update: {
                arrows: scored.normalizedArrows,
                endTotal: scored.endTotal,
                goldsCount: scored.goldsCount,
                xCount: scored.xCount,
                recordedAt: new Date(),
            },
            create: {
                entryId: dto.entryId,
                endNumber: dto.endNumber,
                arrows: scored.normalizedArrows,
                endTotal: scored.endTotal,
                goldsCount: scored.goldsCount,
                xCount: scored.xCount,
            },
        });
    }

    async getStandings(tenantId: string, tournamentId: string, divisionId?: string) {
        this.ensureTenantId(tenantId);
        const tournament = await this.prisma.tournament.findFirst({
            where: { id: tournamentId, tenantId },
            include: { divisions: true },
        });
        if (!tournament) throw new NotFoundException('Tournament not found.');

        const entries = await this.prisma.tournamentEntry.findMany({
            where: {
                tournamentId,
                status: { not: TournamentEntryStatus.SCRATCHED },
                ...(divisionId ? { divisionId } : {}),
            },
            include: {
                division: true,
                membership: { include: { user: { select: { firstName: true, lastName: true } } } },
                scores: { orderBy: { endNumber: 'asc' } },
            },
        });

        const rows = entries.map((e) => {
            const totalScore = e.scores.reduce((sum, s) => sum + s.endTotal, 0);
            const goldsCount = e.scores.reduce((sum, s) => sum + s.goldsCount, 0);
            const xCount = e.scores.reduce((sum, s) => sum + s.xCount, 0);
            const archerName = e.guestName
                || `${e.membership?.user?.firstName || ''} ${e.membership?.user?.lastName || ''}`.trim()
                || 'Archer';
            return {
                entryId: e.id,
                archerName,
                clubOrSchool: e.clubOrSchool || '—',
                divisionId: e.divisionId,
                divisionLabel: e.division.label,
                targetAssignment: e.targetAssignment,
                bibNumber: e.bibNumber,
                endsShot: e.scores.length,
                totalScore,
                goldsCount,
                xCount,
            };
        });

        const ranked = rankQualificationStandings(rows);
        return {
            tournament: { id: tournament.id, name: tournament.name, status: tournament.status, rules: tournament.rules },
            standings: ranked,
        };
    }
}
