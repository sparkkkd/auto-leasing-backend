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
import { InvestorsService } from './investors.service';
import {
  CreateInvestorDto,
  UpdateInvestorDto,
  FindAllInvestorsDto,
} from './dto';
import { UserRole } from '@prisma/client';
import { RolesGuard } from 'src/auth/guards';
import { CurrentUser, Roles } from 'src/auth/decorators';
import { InvestorPaymentSchedulesDto } from './dto/investor-payment-schedule.dto';
import { DealsService } from 'src/deals/deals.service';
import { UserAgent } from 'src/common/decorators/user-agent.decorator';
import { IpAddress } from 'src/common/decorators/ip-address.decorator';

@Controller('investors')
@UseGuards(RolesGuard)
export class InvestorsController {
  constructor(
    private readonly investorsService: InvestorsService,
    private readonly dealsService: DealsService,
  ) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findAll(@Query() query: FindAllInvestorsDto) {
    return this.investorsService.findAll(query);
  }

  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  @Get(':id/payments/schedule')
  getInvestorPaymentSchedule(
    @Param('id') id: string,
  ): Promise<InvestorPaymentSchedulesDto> {
    return this.dealsService.getInvestorPaymentSchedule(id);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findOne(@Param('id') id: string) {
    return this.investorsService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  create(
    @Body() createInvestorDto: CreateInvestorDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.investorsService.create(
      createInvestorDto,
      userId,
      ipAddress,
      userAgent,
    );
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  update(
    @Param('id') id: string,
    @Body() updateInvestorDto: UpdateInvestorDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.investorsService.update(
      id,
      updateInvestorDto,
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
    return this.investorsService.remove(id, userId, ipAddress, userAgent);
  }
}
