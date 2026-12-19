import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { CreateUserDto, UpdateUserDto } from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { FindAllUsersDto } from './dto/find-all-users.dto';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Injectable()
export class UserService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

  async findAll(query: FindAllUsersDto) {
    const { page = 1, limit = 15, search } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { login: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          login: true,
          name: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        login: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) throw new NotFoundException('Пользователь не найден');
    return user;
  }

  async create(
    createUserDto: CreateUserDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const existingUser = await this.prisma.user.findUnique({
      where: { login: createUserDto.login },
    });

    if (existingUser) {
      throw new ConflictException(
        'Пользователь с таким логином уже существует',
      );
    }

    const hashedPassword = await argon2.hash(createUserDto.password);

    const user = await this.prisma.user.create({
      data: {
        login: createUserDto.login,
        password: hashedPassword,
        name: createUserDto.name,
        role: createUserDto.role || 'MANAGER',
        isActive: true,
      },
      select: {
        id: true,
        login: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'USER',
      entityId: user.id,
      changes: {
        created: {
          login: user.login,
          name: user.name,
          role: user.role,
        },
      },
      summary: { login: user.login },
      ipAddress,
      userAgent,
    });

    return user;
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const oldUser = await this.prisma.user.findUnique({ where: { id } });
    if (!oldUser) throw new NotFoundException('Пользователь не найден');

    if (updateUserDto.login && updateUserDto.login !== oldUser.login) {
      const existingUser = await this.prisma.user.findUnique({
        where: { login: updateUserDto.login },
      });
      if (existingUser) {
        throw new ConflictException(
          'Пользователь с таким логином уже существует',
        );
      }
    }

    if (
      updateUserDto.role &&
      updateUserDto.role !== 'ADMIN' &&
      oldUser.role === 'ADMIN'
    ) {
      const adminCount = await this.prisma.user.count({
        where: { role: 'ADMIN', isActive: true },
      });
      if (adminCount <= 1) {
        throw new BadRequestException(
          'Нельзя изменить роль последнего администратора',
        );
      }
    }

    const updateData: Prisma.UserUpdateInput = { ...updateUserDto };

    if (updateUserDto.password) {
      updateData.password = await argon2.hash(updateUserDto.password);
    }

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        login: true,
        name: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    });

    const changes: Record<string, { old: unknown; new: unknown }> = {};

    if (
      updateUserDto.login !== undefined &&
      this.auditLogService.hasChanged(oldUser.login, updateUserDto.login)
    ) {
      changes.login = { old: oldUser.login, new: updateUserDto.login };
    }

    if (
      updateUserDto.name !== undefined &&
      this.auditLogService.hasChanged(oldUser.name, updateUserDto.name)
    ) {
      changes.name = { old: oldUser.name, new: updateUserDto.name };
    }

    if (
      updateUserDto.role !== undefined &&
      this.auditLogService.hasChanged(oldUser.role, updateUserDto.role)
    ) {
      changes.role = { old: oldUser.role, new: updateUserDto.role };
    }

    if (updateUserDto.password) {
      changes.password = { old: '***', new: '***' };
    }

    await this.auditLogService.log({
      userId,
      action: 'UPDATE',
      entityType: 'USER',
      entityId: id,
      changes: { updated: changes },
      summary: { login: updatedUser.login },
      previousState: {
        login: oldUser.login,
        name: oldUser.name,
        role: oldUser.role,
      },
      ipAddress,
      userAgent,
    });

    return updatedUser;
  }

  async remove(
    id: string,
    currentUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Пользователь не найден');

    if (user.id === currentUserId) {
      throw new BadRequestException(
        'Нельзя деактивировать свой собственный аккаунт',
      );
    }

    if (user.role === 'ADMIN' && user.isActive) {
      const adminCount = await this.prisma.user.count({
        where: { role: 'ADMIN', isActive: true },
      });
      if (adminCount <= 1) {
        throw new BadRequestException(
          'Нельзя деактивировать последнего администратора',
        );
      }
    }

    await this.prisma.user.update({
      where: { id },
      data: { isActive: false },
    });

    await this.auditLogService.logActivation(
      'DEACTIVATE',
      currentUserId,
      user.id,
      user.login,
      ipAddress,
      userAgent,
    );

    return { message: 'Пользователь деактивирован' };
  }

  async activate(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Пользователь не найден');

    await this.prisma.user.update({
      where: { id },
      data: { isActive: true },
    });

    await this.auditLogService.logActivation(
      'ACTIVATE',
      userId,
      user.id,
      user.login,
      ipAddress,
      userAgent,
    );

    return { message: 'Пользователь активирован' };
  }

  async delete(
    id: string,
    currentUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Пользователь не найден');

    if (user.id === currentUserId) {
      throw new BadRequestException('Нельзя удалить свой собственный аккаунт');
    }

    if (user.role === 'ADMIN') {
      const adminCount = await this.prisma.user.count({
        where: { role: 'ADMIN', isActive: true },
      });
      if (adminCount <= 1) {
        throw new BadRequestException(
          'Нельзя удалить последнего администратора',
        );
      }
    }

    await this.auditLogService.log({
      userId: currentUserId,
      action: 'DELETE',
      entityType: 'USER',
      entityId: id,
      changes: { deleted: { id } },
      summary: { login: user.login },
      ipAddress,
      userAgent,
    });

    await this.prisma.user.delete({ where: { id } });
    return { message: 'Пользователь успешно удален' };
  }
}
