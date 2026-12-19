import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { LoginDto } from './dto/login.dto';
import { User } from '@prisma/client';
import { PrismaService } from 'prisma/prisma.service';
import type { ExpiresStringValue } from 'src/common/types';
import { AuditLogService } from 'src/audit-log/audit-log.service';
import { JwtRefreshPayload } from 'src/common/types/jwt.type';
import { randomUUID } from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private auditLogService: AuditLogService,
  ) {}

  async validateUser(login: string, password: string): Promise<User> {
    const user = await this.prisma.user.findUnique({
      where: { login, isActive: true },
    });

    if (!user) {
      throw new UnauthorizedException('Неверный логин или пароль');
    }

    const isPasswordValid = await argon2.verify(user.password, password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Неверный логин или пароль');
    }

    return user;
  }

  async login(loginDto: LoginDto, ipAddress?: string, userAgent?: string) {
    const user = await this.validateUser(loginDto.login, loginDto.password);

    const tokens = await this.generateTokens(user.id, user.login);

    await this.saveRefreshToken(user.id, tokens.refreshToken);

    await this.auditLogService.logAuth(
      'LOGIN',
      user.id,
      user.login,
      ipAddress,
      userAgent,
    );

    return {
      user: {
        id: user.id,
        login: user.login,
        name: user.name,
        role: user.role,
      },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refreshTokens(userId: string, refreshToken: string) {
    const tokenRecord = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken, userId },
    });

    if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
      throw new UnauthorizedException('Недействительный refresh token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId, isActive: true },
    });

    if (!user) {
      throw new UnauthorizedException('Пользователь не найден');
    }

    const tokens = await this.generateTokens(user.id, user.login);

    await this.prisma.refreshToken.deleteMany({
      where: { id: tokenRecord.id },
    });
    await this.saveRefreshToken(user.id, tokens.refreshToken);

    return {
      user: {
        id: user.id,
        login: user.login,
        name: user.name,
        role: user.role,
      },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async logout(
    userId: string,
    refreshToken: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    await this.prisma.refreshToken.deleteMany({
      where: { userId, token: refreshToken },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { login: true },
    });
    const login = user?.login || 'unknown';

    await this.auditLogService.logAuth(
      'LOGOUT',
      userId,
      login,
      ipAddress,
      userAgent,
    );
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        login: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });

    return user;
  }

  private async generateTokens(userId: string, login: string) {
    const jwtSecret = this.configService.getOrThrow<string>('JWT_SECRET');
    const accessExpiresIn = this.configService.getOrThrow<string>(
      'JWT_ACCESS_EXPIRES_IN',
    );
    const refreshExpiresIn = this.configService.getOrThrow<string>(
      'JWT_REFRESH_EXPIRES_IN',
    );

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { sub: userId, login },
        {
          secret: jwtSecret,
          expiresIn: accessExpiresIn as ExpiresStringValue,
          jwtid: randomUUID(),
        },
      ),
      this.jwtService.signAsync(
        { sub: userId, login },
        {
          secret: jwtSecret,
          expiresIn: refreshExpiresIn as ExpiresStringValue,
          jwtid: randomUUID(),
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  private async saveRefreshToken(userId: string, token: string) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.refreshToken.upsert({
      where: { token },
      update: { expiresAt, userId },
      create: { token, userId, expiresAt },
    });
  }

  decodeRefreshToken(refreshToken: string) {
    try {
      const jwtSecret = this.configService.getOrThrow<string>('JWT_SECRET');
      const payload = this.jwtService.verify<JwtRefreshPayload>(refreshToken, {
        secret: jwtSecret,
      });
      return payload.sub;
    } catch {
      throw new UnauthorizedException('Недействительный refresh token');
    }
  }
}
