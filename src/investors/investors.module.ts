import { Module } from '@nestjs/common';
import { InvestorsService } from './investors.service';
import { InvestorsController } from './investors.controller';
import { DealsService } from 'src/deals/deals.service';

@Module({
  controllers: [InvestorsController],
  providers: [InvestorsService, DealsService],
  exports: [InvestorsService],
})
export class InvestorsModule {}
