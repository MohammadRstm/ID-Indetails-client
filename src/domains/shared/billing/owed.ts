/** Half a dollar or less is rounding, as in the API (ProjectBilling.Rounding). */
export const isOwed = (amount: number) => amount > 0.5;
