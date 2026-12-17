const pkrFormatter = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: "PKR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatPrice(priceInRupees: number): string {
  return pkrFormatter.format(priceInRupees);
}

/**
 * "1 item", "2 items", "1,200 items". The count uses the same number style
 * as prices. Pass the plural for irregular words ("category", "categories").
 */
export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count.toLocaleString("en-PK")} ${pluralWord(count, singular, plural)}`;
}

/** Just the word: "item" for 1, "items" otherwise. */
export function pluralWord(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return count === 1 ? singular : plural;
}
