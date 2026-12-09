export class OverduePaymentDto {
  dealId!: string;
  dealContractNumber!: string;
  clientId!: string;
  clientName!: string;
  clientPhone!: string;
  nextPaymentDate!: Date;
  monthlyPayment!: number;
  status!: 'warning' | 'critical' | 'overdue';
  daysUntilDue!: number;
  currentMonth!: number;
}
