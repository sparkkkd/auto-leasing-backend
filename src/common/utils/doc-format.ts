import { rubles } from 'rubles';

export const formatMoney = (value: number | string): string =>
  new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));

export const formatMoneyToWords = (value: number | string): string => {
  const num = Number(value);
  const words = rubles(num);
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const formatDateRu = (date: Date | string): string => {
  const d = new Date(date);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
};

export const plural = (
  n: number,
  one: string,
  few: string,
  many: string,
): string => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
};

export const formatPassport = (raw: string): string => {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  return raw || '';
};

export const formatPhone = (raw: string): string => {
  let d = (raw || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1);
  if (d.length === 11 && d.startsWith('7')) {
    return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9, 11)}`;
  }
  return raw || '';
};

export const formatShortName = (
  last: string,
  first: string,
  middle?: string,
): string => {
  const initials = [first, middle]
    .filter(Boolean)
    .map((n) => `${n?.charAt(0).toUpperCase()}.`)
    .join('');
  return `${last} ${initials}`.trim();
};
