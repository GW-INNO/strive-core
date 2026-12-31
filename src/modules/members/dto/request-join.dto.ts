// src/modules/members/dto/request-join.dto.ts
import {ApiPropertyOptional} from '@nestjs/swagger';
import {IsObject, IsOptional, IsString, IsUUID} from 'class-validator';

export class RequestJoinDto {
    @ApiPropertyOptional({example: '+94771234567', description: 'Applicant phone number'})
    @IsString()
    @IsOptional()
    phone?: string;

    @ApiPropertyOptional({example: 'uuid-plan-1234', description: 'Optional requested membership plan'})
    @IsUUID()
    @IsOptional()
    planId?: string;

    @ApiPropertyOptional({
        example: {experience: 'Beginner', bowDivision: 'Recurve', notes: 'Interested in weekend sessions'},
        description: 'Key-value responses matching the tenant joinFormConfig JSON definition',
    })
    @IsObject()
    @IsOptional()
    formData?: Record<string, any>;
}
