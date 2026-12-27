export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "THB"];

export interface Bill {
  amount: number;
  paidBy: string;
  splitWith: string[];
}

export function settle(bills: Bill[], members: string[]) {
  const balances = new Map(members.map((member) => [member, 0]));
  let total = 0;
  let direct = 0;
  for (const { amount, paidBy, splitWith } of bills) {
    const cents = Math.round(amount * 100);
    if (!Number.isSafeInteger(total + cents) || cents <= 0 || !balances.has(paidBy) ||
        !splitWith.length || new Set(splitWith).size !== splitWith.length ||
        splitWith.some((m) => !balances.has(m))) throw new Error("Invalid expense");
    total += cents;
    balances.set(paidBy, balances.get(paidBy)! + cents);
    // Allocate indivisible minor units in participant order so every bill balances.
    splitWith.forEach((member, i) => {
      const share = Math.floor(cents / splitWith.length) + Number(i < cents % splitWith.length);
      balances.set(member, balances.get(member)! - share);
      if (share && member !== paidBy) direct++;
    });
  }

  const ordered = [...balances].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const debtors = ordered.filter(([, amount]) => amount < 0);
  const creditors = ordered.filter(([, amount]) => amount > 0);
  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amount = Math.min(-debtor[1], creditor[1]);
    transfers.push({ from: debtor[0], to: creditor[0], amount: amount / 100 });
    debtor[1] += amount;
    creditor[1] -= amount;
    if (!debtor[1]) i++;
    if (!creditor[1]) j++;
  }
  return {
    totalSpend: total / 100, direct,
    balances: Object.fromEntries([...balances].map(([name, cents]) => [name, cents / 100])),
    settlementTransfers: transfers,
  };
}
