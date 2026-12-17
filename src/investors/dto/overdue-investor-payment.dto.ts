export class OverdueInvestorPaymentDto {
  dealId!: string;
  dealContractNumber!: string;
  investorId!: string;
  investorName!: string;
  investorContactPerson?: string | null;
  investorPhone?: string | null;
  nextPaymentDate!: Date;
  monthlyPayment!: number;
  status!: 'warning' | 'critical' | 'overdue';
  daysUntilDue!: number;
  currentMonth!: number;
}
