import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";
import { ENV } from "../env.js";

const adapter = new PrismaPg({
  connectionString: ENV.DATABASE_URL,
});

export const basePrisma = new PrismaClient({ adapter });
