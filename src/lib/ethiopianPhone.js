// Ethiopian phone number helper.
// Mobile numbers are 9 digits and start with 9 (Ethio Telecom) or 7 (Safaricom Ethiopia).
// Users type them many ways: 0911234567, 911234567, +251911234567, 251911234567.
// We turn all of these into one standard form: +251911234567.

export function normalizeEthiopianPhone(input) {
  if (typeof input !== "string") return null;

  // Remove spaces, dashes, brackets
  let digits = input.replace(/[\s\-().]/g, "");

  if (digits.startsWith("+251")) digits = digits.slice(4);
  else if (digits.startsWith("00251")) digits = digits.slice(5);
  else if (digits.startsWith("251")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);

  // What is left must be exactly 9 digits starting with 9 or 7
  if (!/^[79]\d{8}$/.test(digits)) return null;

  return "+251" + digits;
}
