import {
  IsString,
  IsOptional,
  IsDateString,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class DealInvestorItemDto {
  @IsString()
  investorId!: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Сумма инвестора должна быть числом' })
  @Min(0, { message: 'Сумма инвестора не может быть отрицательной' })
  investorTotalAmount!: number;

  @IsOptional()
  @IsDateString({}, { message: 'Некорректная дата первого платежа' })
  investorFirstPaymentDate?: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Процент наценки должен быть числом' })
  @Min(0, { message: 'Процент наценки не может быть отрицательным' })
  @Max(100, { message: 'Процент наценки не может быть больше 100' })
  investorMarkupPercent!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Наценка должна быть числом' })
  @Min(0, { message: 'Наценка не может меньше отрицательной' })
  investorMarkup!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Итоговая сумма должна быть числом' })
  @Min(0, { message: 'Сумма инвестору не может меньше отрицательной' })
  investorTotalReturn!: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Ежемесячный платеж должен быть числом' })
  @Min(0, {
    message: 'Ежемесячный платеж инвестору не может быть меньше отрицательным',
  })
  investorMonthlyPayment!: number;
}
