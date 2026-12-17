export class InvestorPaymentScheduleItem {
  id!: string;
  month!: number;
  dueDate!: Date;
  status!: 'paid' | 'pending' | 'overdue';
  paymentId?: string;
  paidAt?: Date;
  amount!: number;
}

export class InvestorPaymentScheduleDto {
  dealId!: string;
  dealStatus!: string;
  dealContractNumber!: string;
  investorName!: string;
  monthlyPayment!: number;
  term!: number;
  startDate!: Date;
  endDate!: Date;
  payments!: InvestorPaymentScheduleItem[];
}

export class InvestorPaymentSchedulesDto {
  investorId!: string;
  investorName!: string;
  schedules!: InvestorPaymentScheduleDto[];
}
