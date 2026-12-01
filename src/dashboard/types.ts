import { DealStatus } from '@prisma/client';

export interface DashboardStatsResponse {
  activeDeals: number;
  carsInStock: number;
  totalClients: number;
  monthlyPayments: string;
}

export interface DashboardRecentDealsResponse {
  id: string;
  contractNumber: string;
  contractDate: Date;
  clientName: string;
  carMake: string;
  carModel: string;
  carYear: number;
  amount: string;
  remainder: string;
  status: DealStatus;
}
