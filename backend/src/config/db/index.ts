import { basePrisma } from "./client.js";

export const prisma = basePrisma;

export type PrismaTransactionClient = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];
