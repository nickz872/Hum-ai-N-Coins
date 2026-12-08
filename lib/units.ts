export const INITIAL_TREASURY = 39000000000000000000005n;
export const MAX_UNITS = 10n ** 40n - 1n;
export const DISCLAIMER =
  "Play units only. No cash value. Cannot be exchanged for US dollars or any other currency.";
export const COLORS = [
  "#ff2e88",
  "#2b6bff",
  "#ffd23f",
  "#ff7a1a",
  "#12c7c0",
  "#7b2bff",
] as const;

export function parseUnits(value: unknown): bigint {
  if (typeof value !== "string" || !/^[0-9]{1,40}$/.test(value.trim())) {
    throw new Error(
      "Enter a whole number greater than zero (up to 40 digits).",
    );
  }
  const units = BigInt(value.trim());
  if (units <= 0n || units > MAX_UNITS)
    throw new Error(
      "Enter a whole number greater than zero (up to 40 digits).",
    );
  return units;
}
export function formatUnits(value: string | bigint): string {
  return BigInt(value).toLocaleString("en-US");
}
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
}
