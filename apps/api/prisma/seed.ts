import { PrismaClient, UserRole } from '@prisma/client';
import { createHash } from 'node:crypto';

const prisma = new PrismaClient();

async function main() {
  const merchant = await prisma.merchant.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: { name: 'Demo Merchant' },
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Demo Merchant',
    },
  });

  const demoApiKey = process.env.PAYFLUX_DEMO_API_KEY ?? 'demo-payflux-key';
  const keyHash = createHash('sha256').update(demoApiKey).digest('hex');
  await prisma.apiKey.upsert({
    where: { keyHash },
    update: { revokedAt: null, label: 'local dashboard' },
    create: { merchantId: merchant.id, keyHash, label: 'local dashboard' },
  });

  await prisma.user.createMany({
    data: [
      { merchantId: merchant.id, role: UserRole.MERCHANT, passwordHash: 'demo-only-not-a-password' },
      { merchantId: merchant.id, role: UserRole.OPS, passwordHash: 'demo-only-not-a-password' },
      { merchantId: merchant.id, role: UserRole.FINANCE, passwordHash: 'demo-only-not-a-password' },
      { role: UserRole.ADMIN, passwordHash: 'demo-only-not-a-password' },
    ],
    skipDuplicates: true,
  });

  await prisma.provider.createMany({
    data: [
      { name: 'sim-a', capabilities: { currencies: ['INR'], methods: ['SIM_UPI'] } },
      { name: 'sim-b', capabilities: { currencies: ['INR'], methods: ['SIM_UPI'] } },
    ],
    skipDuplicates: true,
  });

  await prisma.routingPolicy.upsert({
    where: { version: 1 },
    update: {},
    create: {
      version: 1,
      weights: { 'sim-a': 0.5, 'sim-b': 0.5 },
      createdBy: '00000000-0000-0000-0000-000000000001',
    },
  });

  console.log('PayFlux seed complete');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
