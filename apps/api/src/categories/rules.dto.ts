import { Type } from 'class-transformer';
import { CategoryKind, SmsEventStatus } from '../generated/prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateMerchantRuleDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  pattern!: string;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  @Type(() => Number)
  priority?: number;
}

export class UpdateMerchantRuleDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  pattern?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  @Type(() => Number)
  priority?: number;
}

export class SuggestCategoryDto {
  @IsString()
  @MaxLength(120)
  merchant!: string;

  @IsEnum(CategoryKind)
  kind!: CategoryKind;
}

export class SmsEventInputDto {
  @IsString()
  @Matches(/^[a-fA-F0-9]{64}$/)
  smsHash!: string;

  @IsEnum(SmsEventStatus)
  status!: SmsEventStatus;
}

export class CreateSmsEventsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SmsEventInputDto)
  events!: SmsEventInputDto[];
}

export class SmsEventQueryDto {
  @IsOptional()
  @IsDateString()
  since?: string;
}
