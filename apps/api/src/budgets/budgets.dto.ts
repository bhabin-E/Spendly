import { Type } from 'class-transformer';
import { BudgetPeriod } from '../generated/prisma/client';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CreateBudgetDto {
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsEnum(BudgetPeriod)
  period!: BudgetPeriod;

  @IsString()
  @Matches(/^(?!0+(?:\.0{1,2})?$)\d{1,12}(?:\.\d{1,2})?$/)
  amount!: string;

  @IsDateString()
  startDate!: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(100, { each: true })
  @Type(() => Number)
  alertAt?: number[];
}

export class UpdateBudgetDto {
  @IsOptional()
  @IsString()
  @Matches(/^(?!0+(?:\.0{1,2})?$)\d{1,12}(?:\.\d{1,2})?$/)
  amount?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(100, { each: true })
  @Type(() => Number)
  alertAt?: number[];
}
