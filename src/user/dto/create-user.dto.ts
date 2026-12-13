import {
  IsString,
  MinLength,
  IsOptional,
  IsEnum,
  MaxLength,
  Matches,
} from 'class-validator';
import { UserRole } from '@prisma/client';
import { Transform } from 'class-transformer';

export class CreateUserDto {
  @IsString()
  @MinLength(5, { message: 'Логин должен содержать минимум 5 символов' })
  @MaxLength(20, { message: 'Логин не может быть длиннее 20 символов' })
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'Логин может содержать только латинские буквы, цифры, _ и -',
  })
  @Transform(({ value }: { value: string }) => value?.replace(/\s+/g, ''))
  login!: string;

  @IsString()
  @MinLength(6, { message: 'Пароль должен состоять минимум из 6 символов' })
  password!: string;

  @IsString()
  @MinLength(1, { message: 'Имя обязательно' })
  name!: string;

  @IsOptional()
  @IsEnum(UserRole, { message: 'Роль должна быть ADMIN, MANAGER или VIEWER' })
  role?: UserRole;
}
