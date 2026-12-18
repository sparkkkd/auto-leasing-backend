import {
  IsString,
  IsOptional,
  IsDateString,
  IsNumber,
  Min,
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
}
