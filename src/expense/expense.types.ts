import { ExpenseType, Prisma } from '@prisma/client';

export interface ExpenseListResponse {
  id: string;
  type: ExpenseType;
  amount: Prisma.Decimal;
  comments: string | null;
  createdAt: Date;

  car: {
    make: string;
    model: string;
    year: number;
    licensePlate: string | null;
    vin: string | null;
  } | null;

  author: {
    name: string;
  } | null;
}

export interface ExpenseResponse {
  id: string;
  type: ExpenseType;
  amount: Prisma.Decimal;
  comments: string | null;
  notes: string[];
  createdAt: Date;

  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    licensePlate: string | null;
    vin: string | null;
    color: string | null;
  } | null;

  author: {
    name: string;
  } | null;
}
