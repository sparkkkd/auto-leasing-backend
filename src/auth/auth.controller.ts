import {
  Controller,
  Post,
  Body,
  Get,
  Res,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { CurrentUser, Public } from './decorators';

import type { Response, Request } from 'express';
import type { AuthenticatedRequest, CookieRequest } from 'src/common/types';
import { IpAddress } from 'src/common/decorators/ip-address.decorator';
import { UserAgent } from 'src/common/decorators/user-agent.decorator';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

interface DangerResetPayload {
  sub: string;
  role: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  @Public()
  @Post('login')
  async login(
    @Body() loginDto: LoginDto,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(loginDto, ipAddress, userAgent);

    if ('isDangerAccount' in result && result.isDangerAccount) {
      return result;
    }

    response.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  @Public()
  @Post('refresh')
  async refreshTokens(
    @Req() request: CookieRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.refreshToken;

    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token not found');
    }

    try {
      const userId = this.authService.decodeRefreshToken(refreshToken);

      const result = await this.authService.refreshTokens(userId, refreshToken);

      response.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return {
        user: result.user,
        accessToken: result.accessToken,
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Неизвестная ошибка';
      console.error('Refresh error:', message);
      throw new UnauthorizedException('Недействительный refresh token');
    }
  }

  @Post('logout')
  async logout(
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.refreshToken;

    if (refreshToken) {
      await this.authService.logout(userId, refreshToken, ipAddress, userAgent);
    }

    response.clearCookie('refreshToken');

    return { message: 'Выход выполнен успешно' };
  }

  @Get('me')
  async getMe(@CurrentUser('id') userId: string) {
    return this.authService.getMe(userId);
  }

  @Public()
  @Post('reset-all')
  async resetAll(@Body() body: { dangerToken: string }) {
    if (!body.dangerToken) {
      throw new UnauthorizedException('Токен сброса не предоставлен');
    }

    try {
      const jwtSecret = this.configService.getOrThrow<string>('JWT_SECRET');
      const payload = this.jwtService.verify<DangerResetPayload>(
        body.dangerToken,
        {
          secret: jwtSecret,
        },
      );

      if (payload.role !== 'DANGER') {
        throw new UnauthorizedException('Недостаточно прав');
      }
    } catch {
      throw new UnauthorizedException(
        'Недействительный или просроченный токен сброса',
      );
    }

    return this.authService.resetData();
  }
}
