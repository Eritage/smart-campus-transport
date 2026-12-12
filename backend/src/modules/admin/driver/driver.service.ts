import { prisma } from "../../../config/db/index.js";
import { UserRole } from "../../../generated/prisma/client.js";
import { hashValue } from "../../../utils/bcrypt.js";
import { normalizePhone } from "../../../utils/string.js";
import { CreateDriverInput } from "./driver.schema.js";

const driverSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  isActive: true,
  bus: { select: { id: true, label: true, plateNumber: true } },
} as const;

export class DriverService {
  static async createDriver(data: CreateDriverInput) {
    return prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone ? normalizePhone(data.phone) : undefined,
        passwordHash: await hashValue(data.password),
        role: UserRole.DRIVER,
      },
      select: driverSelect,
    });
  }

  static async getDrivers() {
    return prisma.user.findMany({
      where: { role: UserRole.DRIVER },
      select: driverSelect,
      orderBy: { fullName: "asc" },
    });
  }
}
