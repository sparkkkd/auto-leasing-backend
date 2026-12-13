import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @MinLength(5, { message: 'Некорректный логин' })
  @MaxLength(20, { message: 'Некорректный логин' })
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'Логин может содержать только латинские буквы, цифры, _ и -',
  })
  @Transform(({ value }: { value: string }) => value?.replace(/\s+/g, ''))
  login!: string;

  @IsString()
  @MinLength(6, { message: 'Пароль должен состоять из минимум 6 символов' })
  password!: string;
}
