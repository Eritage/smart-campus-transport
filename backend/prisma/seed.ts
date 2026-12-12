import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, StopType, UserRole } from "../src/generated/prisma/client.js";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

/**
 * NOTE: coordinates are approximate placeholders around the OAU campus.
 * Walk to each stop with a phone and replace them with real readings before a live pilot.
 */
const stops = [
  { name: "Main Gate", code: "GATE", type: StopType.GATE, latitude: 7.4826, longitude: 4.5583, fare: 150 },
  { name: "Moremi Hall", code: "MOREMI", type: StopType.CAMPUS, latitude: 7.5155, longitude: 4.5225, fare: 100 },
  { name: "Awolowo Hall", code: "AWO", type: StopType.CAMPUS, latitude: 7.5182, longitude: 4.5196, fare: 100 },
  { name: "Student Union Building", code: "SUB", type: StopType.CAMPUS, latitude: 7.5196, longitude: 4.5251, fare: 100 },
  { name: "Oduduwa Hall", code: "ODUDUWA", type: StopType.CAMPUS, latitude: 7.5208, longitude: 4.5272, fare: 100 },
  { name: "ETF Hall", code: "ETF", type: StopType.CAMPUS, latitude: 7.5223, longitude: 4.5236, fare: 100 },
  { name: "Faculty of Technology", code: "TECH", type: StopType.CAMPUS, latitude: 7.5247, longitude: 4.5295, fare: 100 },
  { name: "Angola Hall", code: "ANGOLA", type: StopType.CAMPUS, latitude: 7.5139, longitude: 4.5281, fare: 100 },
];

const DEMO_PASSWORD = "Password123!";

const main = async () => {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await prisma.systemSetting.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  await prisma.user.upsert({
    where: { email: "admin@campustransport.test" },
    update: {},
    create: {
      fullName: "Transport Coordinator",
      email: "admin@campustransport.test",
      passwordHash,
      role: UserRole.ADMIN,
    },
  });

  const stopRecords = [];
  for (const stop of stops) {
    stopRecords.push(
      await prisma.busStop.upsert({ where: { code: stop.code }, update: stop, create: stop })
    );
  }
  const stopByCode = Object.fromEntries(stopRecords.map((stop) => [stop.code, stop]));

  const buses = [
    { label: "BUS-01", plateNumber: "OAU-101-OS", capacity: 18, driver: "Adeyemi Tunde", email: "driver1@campustransport.test", at: "GATE" },
    { label: "BUS-02", plateNumber: "OAU-102-OS", capacity: 18, driver: "Okafor Chidi", email: "driver2@campustransport.test", at: "SUB" },
    { label: "BUS-03", plateNumber: "OAU-103-OS", capacity: 14, driver: "Bello Aisha", email: "driver3@campustransport.test", at: "ANGOLA" },
  ];

  for (const bus of buses) {
    const driver = await prisma.user.upsert({
      where: { email: bus.email },
      update: {},
      create: { fullName: bus.driver, email: bus.email, passwordHash, role: UserRole.DRIVER },
    });
    const start = stopByCode[bus.at];
    await prisma.bus.upsert({
      where: { label: bus.label },
      update: {},
      create: {
        label: bus.label,
        plateNumber: bus.plateNumber,
        capacity: bus.capacity,
        driverId: driver.id,
        latitude: start.latitude,
        longitude: start.longitude,
        lastLocationAt: new Date(),
      },
    });
  }

  console.log("Seed complete.");
  console.log(`Admin:   admin@campustransport.test / ${DEMO_PASSWORD}`);
  console.log(`Drivers: driver1..3@campustransport.test / ${DEMO_PASSWORD}`);
};

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
