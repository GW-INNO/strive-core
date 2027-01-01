// src/modules/tournaments/dto/tournament.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TournamentEntryStatus, TournamentRules, TournamentStatus, TournamentType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
    IsArray,
    IsBoolean,
    IsDateString,
    IsEnum,
    IsInt,
    IsNotEmpty,
    IsNumber,
    IsOptional,
    IsString,
    Max,
    Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateTournamentDto {
    @ApiProperty({ example: 'Colombo Archery Classic 2027 — Stage 01' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiPropertyOptional({ example: 'CAC-2027-S1' })
    @IsString()
    @IsOptional()
    code?: string;

    @ApiPropertyOptional({ enum: TournamentType, default: TournamentType.OUTDOOR_TARGET })
    @IsEnum(TournamentType)
    @IsOptional()
    type?: TournamentType = TournamentType.OUTDOOR_TARGET;

    @ApiPropertyOptional({ enum: TournamentRules, default: TournamentRules.WA })
    @IsEnum(TournamentRules)
    @IsOptional()
    rules?: TournamentRules = TournamentRules.WA;

    @ApiPropertyOptional({ example: 'Rajagiriya Outdoor Range' })
    @IsString()
    @IsOptional()
    venue?: string;

    @ApiProperty({ example: '2027-02-14T08:00:00Z' })
    @IsDateString()
    startDate: string;

    @ApiPropertyOptional({ example: '2027-02-15T17:00:00Z' })
    @IsDateString()
    @IsOptional()
    endDate?: string;

    @ApiPropertyOptional({ example: '2027-02-10T23:59:59Z' })
    @IsDateString()
    @IsOptional()
    registrationDeadline?: string;

    @ApiPropertyOptional({ enum: TournamentStatus, default: TournamentStatus.DRAFT })
    @IsEnum(TournamentStatus)
    @IsOptional()
    status?: TournamentStatus = TournamentStatus.DRAFT;

    @ApiPropertyOptional({ default: true })
    @IsBoolean()
    @IsOptional()
    isPublic?: boolean = true;

    @ApiPropertyOptional({ example: 1500 })
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @IsOptional()
    entryFee?: number;
}

export class UpdateTournamentDto {
    @ApiPropertyOptional() @IsString() @IsOptional() name?: string;
    @ApiPropertyOptional() @IsString() @IsOptional() code?: string;
    @ApiPropertyOptional({ enum: TournamentType }) @IsEnum(TournamentType) @IsOptional() type?: TournamentType;
    @ApiPropertyOptional({ enum: TournamentRules }) @IsEnum(TournamentRules) @IsOptional() rules?: TournamentRules;
    @ApiPropertyOptional() @IsString() @IsOptional() venue?: string;
    @ApiPropertyOptional() @IsDateString() @IsOptional() startDate?: string;
    @ApiPropertyOptional() @IsDateString() @IsOptional() endDate?: string;
    @ApiPropertyOptional() @IsDateString() @IsOptional() registrationDeadline?: string;
    @ApiPropertyOptional({ enum: TournamentStatus }) @IsEnum(TournamentStatus) @IsOptional() status?: TournamentStatus;
    @ApiPropertyOptional() @IsBoolean() @IsOptional() isPublic?: boolean;
    @ApiPropertyOptional() @Type(() => Number) @IsNumber() @Min(0) @IsOptional() entryFee?: number;
}

export class CreateDivisionDto {
    @ApiProperty({ example: '70m Recurve Senior Men' })
    @IsString()
    @IsNotEmpty()
    label: string;

    @ApiProperty({ example: 'OL', description: 'OL=Recurve, CO=Compound, BB=Barebow' })
    @IsString()
    @IsNotEmpty()
    bowDivision: string;

    @ApiProperty({ example: 'SENIOR', description: 'U10, U12, U14, U17, U20, SENIOR, MASTER_40, NOVICE' })
    @IsString()
    @IsNotEmpty()
    ageClass: string;

    @ApiPropertyOptional({ example: 'M' })
    @IsString()
    @IsOptional()
    gender?: string;

    @ApiPropertyOptional({ default: 70 })
    @Type(() => Number)
    @IsInt()
    @Min(5)
    @Max(90)
    @IsOptional()
    distanceMeters?: number = 70;

    @ApiPropertyOptional({ default: 122 })
    @Type(() => Number)
    @IsInt()
    @IsOptional()
    targetFaceCm?: number = 122;

    @ApiPropertyOptional({ default: 6 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(24)
    @IsOptional()
    endsCount?: number = 6;

    @ApiPropertyOptional({ default: 6 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(12)
    @IsOptional()
    arrowsPerEnd?: number = 6;
}

export class CreateEntryDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    divisionId: string;

    @ApiPropertyOptional({ description: 'For guest / external school archers' })
    @IsString()
    @IsOptional()
    guestName?: string;

    @ApiPropertyOptional({ example: 'CAS Archery Club' })
    @IsString()
    @IsOptional()
    clubOrSchool?: string;

    @ApiPropertyOptional() @IsString() @IsOptional() email?: string;
    @ApiPropertyOptional() @IsString() @IsOptional() phone?: string;
    @ApiPropertyOptional() @IsString() @IsOptional() bibNumber?: string;
    @ApiPropertyOptional({ enum: TournamentEntryStatus }) @IsEnum(TournamentEntryStatus) @IsOptional() status?: TournamentEntryStatus;
}

export class RecordScoreDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    entryId: string;

    @ApiProperty({ example: 1 })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(30)
    endNumber: number;

    @ApiProperty({ example: ['X', '10', '9', '9', '8', '7'] })
    @IsArray()
    @IsString({ each: true })
    arrows: string[];
}

export class TargetDrawDto {
    @ApiPropertyOptional({ description: 'Restrict draw to a specific division' })
    @IsString()
    @IsOptional()
    divisionId?: string;

    @ApiPropertyOptional({ default: 4, description: 'Archers per target (A-D = 4)' })
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(6)
    @IsOptional()
    archersPerTarget?: number = 4;
}

export class ListTournamentsQueryDto extends PaginationQueryDto {
    @ApiPropertyOptional({ enum: TournamentStatus })
    @IsEnum(TournamentStatus)
    @IsOptional()
    status?: TournamentStatus;

    @ApiPropertyOptional({ description: 'Staff only: include DRAFT tournaments' })
    @IsString()
    @IsOptional()
    includeDrafts?: string;
}
