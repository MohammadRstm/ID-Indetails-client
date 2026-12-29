/** One amount per currency (costs come per source: materials, labour, expenses). */
export const perCurrency = (amounts: { currency: string; amount: number }[]) =>
    [...amounts.reduce((m, a) => m.set(a.currency, (m.get(a.currency) ?? 0) + a.amount), new Map<string, number>())].map(([currency, amount]) => ({ currency, amount }));
