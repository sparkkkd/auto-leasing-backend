import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { Roles } from 'src/auth/decorators';
import { UserRole } from '@prisma/client';
import { RolesGuard } from 'src/auth/guards';

@Controller('dashboard')
@UseGuards(RolesGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('stats')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getStats() {
    return this.dashboardService.getStats();
  }

  @Get('recent-deals')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getRecentDeals() {
    return this.dashboardService.getRecentDeals();
  }

  @Get('recent-activity')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getRecentActivity() {
    return this.dashboardService.getRecentActivity();
  }
}
