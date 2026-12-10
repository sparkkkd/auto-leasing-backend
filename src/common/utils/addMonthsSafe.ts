export const addMonthsSafe = (date: Date, months: number): Date => {
  const d = new Date(date);

  const targetMonth = d.getUTCMonth() + months;
  const targetYear = d.getUTCFullYear() + Math.floor(targetMonth / 12);
  const actualMonth = targetMonth % 12;

  const day = d.getUTCDate();

  const daysInTargetMonth = new Date(
    Date.UTC(targetYear, actualMonth + 1, 0),
  ).getUTCDate();
  const targetDay = Math.min(day, daysInTargetMonth);

  return new Date(Date.UTC(targetYear, actualMonth, targetDay));
};
