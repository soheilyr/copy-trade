import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class addBotSettingDto {
  @ApiProperty({
    description: 'User ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  userId: string;

  @ApiPropertyOptional({ default: false, example: true })
  @IsOptional()
  @IsBoolean()
  tradeEnabled?: boolean;

  @ApiPropertyOptional({ default: 5, example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  defaultLeverage?: number;

  @ApiPropertyOptional({ default: 1.0, example: 1.5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  riskPercent?: number;

  @ApiPropertyOptional({ default: 3, example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxOpenTrades?: number;

  @ApiPropertyOptional({ default: 50, example: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(100)
  maxTotalExposurePercent?: number;

  @ApiPropertyOptional({ default: 20, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(100)
  maxSymbolExposurePercent?: number;

  @ApiPropertyOptional({ default: 1, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  maxEntryDeviationPercent?: number;

  @ApiPropertyOptional({ default: 1.5, example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  minRewardRiskRatio?: number;

  @ApiPropertyOptional({ default: 30, example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  fillTimeoutSeconds?: number;

  @ApiPropertyOptional({
    default: 'ISOLATED',
    enum: ['ISOLATED', 'CROSSED'],
    example: 'ISOLATED',
  })
  @IsOptional()
  @IsString()
  marginType?: string;

  @ApiPropertyOptional({ default: false, example: true })
  @IsOptional()
  @IsBoolean()
  useFixedQuantity?: boolean;

  @ApiPropertyOptional({
    example: 25,
    description: 'Fixed quantity in USDT',
    nullable: true,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  fixedQuantityUsdt?: number;
}
export class editBotSettingDto extends PartialType(addBotSettingDto) {}