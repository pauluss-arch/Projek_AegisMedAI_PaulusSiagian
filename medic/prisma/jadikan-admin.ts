import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

async function main() {
  const email = process.argv[2]?.trim();
  if (!email) {
    console.error('Penggunaan: npx tsx prisma/jadikan-admin.ts <email>');
    process.exit(1);
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL tidak ditemukan pada environment.');
    process.exit(1);
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    const user = await prisma.user.update({
      where: { email },
      data: { role: 'ADMIN' },
      select: { id: true, email: true, role: true },
    });
    console.log(`Berhasil memperbarui role menjadi ${user.role} untuk ${user.email} (id: ${user.id}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Gagal menjadikan user sebagai ADMIN:', err);
  process.exit(1);
});
