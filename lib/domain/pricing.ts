// Prices come from match_seats in PostgreSQL, in integer paise.
export function totalPaise(prices: readonly number[]): number {
  if (prices.length === 0 || prices.some(price => !Number.isSafeInteger(price) || price < 0)) {
    throw new Error("Invalid seat prices");
  }
  const total = prices.reduce((sum, price) => sum + price, 0);
  if (!Number.isSafeInteger(total) || total > 2147483647) throw new Error("Total exceeds the order limit");
  return total;
}
