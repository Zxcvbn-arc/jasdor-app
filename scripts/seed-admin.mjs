import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
const name = (process.env.ADMIN_NAME || "Owner").trim();

if (!email || !password || password.length < 8) {
  console.error(
    "Pemakaian: ADMIN_EMAIL=admin@contoh.com ADMIN_PASSWORD=minimal8karakter node scripts/seed-admin.mjs"
  );
  process.exit(1);
}

const salt = randomBytes(16).toString("hex");
const derived = scryptSync(password, salt, 64).toString("hex");
const passwordHash = `scrypt:${salt}:${derived}`;

const prisma = new PrismaClient();

try {
  await prisma.admin.upsert({
    where: { email },
    update: { name, passwordHash, isActive: true },
    create: { email, name, passwordHash, isActive: true },
  });

  await prisma.setting.upsert({
    where: { settingKey: "markup_percent" },
    update: {},
    create: { settingKey: "markup_percent", settingValue: process.env.DEFAULT_MARKUP_PERCENT || "15" },
  });

  await prisma.setting.upsert({
    where: { settingKey: "qris_fee_bps" },
    update: {},
    create: { settingKey: "qris_fee_bps", settingValue: process.env.QRIS_FEE_BPS || "5" },
  });

  console.log(`Admin siap: ${email}`);
} finally {
  await prisma.$disconnect();
}
