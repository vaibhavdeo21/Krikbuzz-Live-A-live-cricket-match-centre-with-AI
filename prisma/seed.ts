import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const devPassword = 'Password123!';
  const passwordHash = await bcrypt.hash(devPassword, 12);

  await prisma.user.upsert({
    where: { email: 'fan@krikbuzz.local' },
    update: {},
    create: {
      name: 'Demo Fan',
      email: 'fan@krikbuzz.local',
      passwordHash,
      role: 'fan',
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@krikbuzz.local' },
    update: {},
    create: {
      name: 'Demo Admin',
      email: 'admin@krikbuzz.local',
      passwordHash,
      role: 'admin',
    },
  });

  console.log('Seeded development users: fan@krikbuzz.local, admin@krikbuzz.local');
}

main()
  .catch((error) => {
    console.error('Failed to seed database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
