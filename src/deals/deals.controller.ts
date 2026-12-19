import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { DealsService } from './deals.service';
import { CreateDealDto, UpdateDealDto, FindAllDealsDto } from './dto';
import { UserRole } from '@prisma/client';
import { RolesGuard } from 'src/auth/guards';
import { CurrentUser, Roles } from 'src/auth/decorators';
import { OverduePaymentDto } from './dto/overdue-payment.dto';
import { OverdueInvestorPaymentDto } from 'src/investors/dto/overdue-investor-payment.dto';
import { IpAddress } from 'src/common/decorators/ip-address.decorator';
import { UserAgent } from 'src/common/decorators/user-agent.decorator';

@Controller('deals')
@UseGuards(RolesGuard)
export class DealsController {
  constructor(private readonly dealsService: DealsService) {}

  @Get('overdue')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getOverduePayments(): Promise<OverduePaymentDto[]> {
    return this.dealsService.getOverduePayments();
  }

  @Get('active-parties')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getActiveParties() {
    return this.dealsService.getActiveParties();
  }

  @Get(':id/investor-schedules')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getDealInvestorSchedules(@Param('id') id: string) {
    return this.dealsService.getDealInvestorSchedules(id);
  }

  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @Get('overdue-investor-payments')
  getOverdueInvestorPayments(): Promise<OverdueInvestorPaymentDto[]> {
    return this.dealsService.getOverdueInvestorPayments();
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findAll(@Query() query: FindAllDealsDto) {
    return this.dealsService.findAll(query);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findOne(@Param('id') id: string) {
    return this.dealsService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  create(
    @Body() createDealDto: CreateDealDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.dealsService.create(
      createDealDto,
      userId,
      ipAddress,
      userAgent,
    );
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  update(
    @Param('id') id: string,
    @Body() updateDealDto: UpdateDealDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.dealsService.update(
      id,
      updateDealDto,
      userId,
      ipAddress,
      userAgent,
    );
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.dealsService.remove(id, userId, ipAddress, userAgent);
  }
}
