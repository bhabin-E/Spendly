import { AccountType } from '../generated/prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const MIN_SMS_HISTORY_MINUTES = 60;
const MAX_SMS_HISTORY_MINUTES = 90 * 24 * 60;

export class CreateAccountDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  name!: string;

  @IsEnum(AccountType)
  type!: AccountType;

  @IsOptional()
  @IsString()
  bankId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}$/)
  last4?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,12}(\.\d{1,2})?$/)
  openingBalance?: string;

  @IsOptional()
  @IsBoolean()
  smsScanningEnabled?: boolean;

  @IsOptional()
  @IsIn(['SINCE_LAST_SCAN', 'ROLLING_WINDOW'])
  smsScanMode?: 'SINCE_LAST_SCAN' | 'ROLLING_WINDOW';

  @IsOptional()
  @IsInt()
  @Min(MIN_SMS_HISTORY_MINUTES)
  @Max(MAX_SMS_HISTORY_MINUTES)
  smsHistoryMinutes?: number;

  @IsOptional()
  @IsBoolean()
  skipInitialSmsScan?: boolean;
}

export class UpdateAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}$/)
  last4?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{1,12}(\.\d{1,2})?$/)
  openingBalance?: string;

  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;

  @IsOptional()
  @IsBoolean()
  smsScanningEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  restartSmsScan?: boolean;

  @IsOptional()
  @IsIn(['SINCE_LAST_SCAN', 'ROLLING_WINDOW'])
  smsScanMode?: 'SINCE_LAST_SCAN' | 'ROLLING_WINDOW';

  @IsOptional()
  @IsInt()
  @Min(MIN_SMS_HISTORY_MINUTES)
  @Max(MAX_SMS_HISTORY_MINUTES)
  smsHistoryMinutes?: number;

  @IsOptional()
  @IsDateString()
  smsLastScannedAt?: string;
}
