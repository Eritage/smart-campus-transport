import bcrypt from "bcryptjs";

export const hashValue = (value: string, saltRounds = 10) =>
  bcrypt.hash(value, saltRounds);

export const compareValue = (value: string, hashedValue: string) =>
  bcrypt.compare(value, hashedValue).catch(() => false);
