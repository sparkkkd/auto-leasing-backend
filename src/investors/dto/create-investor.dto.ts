import {
  IsString,
  IsOptional,
  IsEmail,
  IsDateString,
  IsEnum,
  IsArray,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';
import { InvestorType } from '@prisma/client';

export class CreateInvestorDto {
  @IsString()
  @MinLength(1, { message: 'Фамилия обязательна' })
  @MaxLength(50)
  lastName!: string;

  @IsString()
  @MinLength(1, { message: 'Имя обязательно' })
  @MaxLength(50)
  firstName!: string;

  @IsString()
  @MinLength(1, { message: 'Отчество обязательно' })
  @MaxLength(50)
  middleName!: string;

  @IsDateString({}, { message: 'Некорректная дата рождения' })
  birthDate!: string;

  @IsString()
  @MinLength(1, { message: 'Адрес обязателен' })
  @MaxLength(500)
  address!: string;

  @IsString()
  @Matches(/^\d{4}\s?\d{6}$/, {
    message: 'Формат паспорта: 2222 222222',
  })
  passportData!: string;

  @IsString()
  @MinLength(1, { message: 'Кем выдан паспорт — обязательно' })
  @MaxLength(200)
  passportIssuer!: string;

  @IsDateString({}, { message: 'Некорректная дата выдачи паспорта' })
  passportIssueDate!: string;

  @IsString()
  @Matches(/^\d{3}-\d{3}$/, {
    message: 'Формат кода подразделения: 050-022',
  })
  passportCode!: string;

  @IsEnum(InvestorType, { message: 'Недопустимый тип инвестора' })
  type!: InvestorType;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  contactPerson?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Некорректный email' })
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bankDetails?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notes?: string[];
}
