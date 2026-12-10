import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  MaxLength,
  IsDateString,
} from 'class-validator';
import { DocumentType } from '@prisma/client';
import { Transform } from 'class-transformer';

export class UploadDocumentDto {
  @IsEnum(DocumentType, {
    message:
      'Тип должен быть CLIENT_DOCUMENT, INVESTOR_DOCUMENT, CONTRACT_SCAN, PAYMENT_RECEIPT, PTS, STS, INSURANCE, INVESTMENT_CONTRACT, DCP или OTHER',
  })
  type!: DocumentType;

  @IsOptional()
  @IsString()
  clientId?: string;

  @IsOptional()
  @IsString()
  investorId?: string;

  @IsOptional()
  @IsString()
  dealId?: string;

  @IsOptional()
  @IsString()
  paymentId?: string;

  @IsOptional()
  @IsString()
  carId?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Некорректная дата окончания' })
  expiresAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: 'Комментарий не должен превышать 2000 символов' })
  comments?: string;

  @IsOptional()
  @Transform(({ value }: { value: string | string[] }) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      return value ? [value] : [];
    }
    return [];
  })
  @IsArray()
  @IsString({ each: true, message: 'Каждая заметка должна быть строкой' })
  notes?: string[];
}
