import {
  IsString,
  IsOptional,
  IsDateString,
  IsEnum,
  IsArray,
  IsNumber,
  Min,
  MinLength,
  MaxLength,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DealStatus } from '@prisma/client';
import { DealInvestorItemDto } from './deal-investor.dto';

export class CreateDealDto {
  @IsString()
  @MinLength(1, { message: 'Номер договора обязателен' })
  @MaxLength(50)
  contractNumber!: string;

  @IsDateString({}, { message: 'Некорректная дата начала' })
  startDate!: string;

  @IsDateString({}, { message: 'Некорректная дата окончания' })
  endDate!: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Срок должен быть числом' })
  @Min(1, { message: 'Срок должен быть >= 1' })
  term!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Первый взнос должен быть числом' })
  @Min(0, { message: 'Первый взнос не может быть отрицательным' })
  firstPayment!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Ежемесячный платеж должен быть числом' })
  @Min(0, { message: 'Ежемесячный платеж не может быть отрицательным' })
  monthlyPayment!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Итоговая цена машины должна быть числом' })
  @Min(0, { message: 'Итоговая цена машины не может быть отрицательной' })
  finalCarPrice!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Итоговая сумма клиента должна быть числом' })
  @Min(0, { message: 'Итоговая сумма клиента не может быть отрицательной' })
  clientTotalAmount!: number;

  @IsOptional()
  @IsEnum(DealStatus, { message: 'Недопустимый статус' })
  status?: DealStatus;

  @IsString()
  clientId!: string;

  @IsString()
  carId!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Должен быть хотя бы один инвестор' })
  @ValidateNested({ each: true })
  @Type(() => DealInvestorItemDto)
  investors!: DealInvestorItemDto[];

  @IsOptional()
  @IsString()
  contractScanId?: string;

  @IsOptional()
  @IsString()
  investorContractScanId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notes?: string[];
}
