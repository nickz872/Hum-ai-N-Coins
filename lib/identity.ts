export function normalizeName(input: unknown): {
  fullName: string;
  nameKey: string;
} {
  if (typeof input !== "string") throw new Error("Enter your full name.");
  const fullName = input.trim().replace(/\s+/g, " ");
  if (
    !fullName ||
    fullName.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(fullName)
  ) {
    throw new Error("Enter your full name (up to 100 characters).");
  }
  return { fullName, nameKey: fullName.toLowerCase() };
}
export function validateDob(input: unknown): string {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input))
    throw new Error("Choose a valid date of birth.");
  const date = new Date(`${input}T00:00:00Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== input ||
    input < "1900-01-01" ||
    input > new Date().toISOString().slice(0, 10)
  ) {
    throw new Error("Choose a valid date of birth between 1900 and today.");
  }
  return input;
}
