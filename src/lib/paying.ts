/** Who counts as a PAYING customer: someone who has ever paid in, OR whose
 *  account holds money now (the owner's rule, 2026-12-16). The second half
 *  catches an account with only a profit entry and no deposit entry: money is
 *  there, so it must not hide under Non-paying. One definition for the All
 *  Customers filter and every "Paying customers" figure, so they always agree.
 *  Rounded to the taka, so a leftover fraction of profit is not a balance.
 *  Pure function — safe in client and server components alike. */
export const isPaying = (p: { totalPaid: number; totalBalance: number }): boolean =>
  p.totalPaid > 0 || Math.round(p.totalBalance) > 0;
