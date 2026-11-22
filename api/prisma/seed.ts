// Sample packages until REQ-011 is signed (design T6). They are marked isSample, and the web app shows a
// "sample" badge on them. No limits are enforced in REQ-001. Running the seed again is safe.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SAMPLE_PACKAGES = [
  { code: 'sample-small', name: 'Sample Small', sortOrder: 1 },
  { code: 'sample-medium', name: 'Sample Medium', sortOrder: 2 },
  { code: 'sample-large', name: 'Sample Large', sortOrder: 3 },
];

async function main() {
  for (const p of SAMPLE_PACKAGES) {
    await prisma.package.upsert({ where: { code: p.code }, update: { ...p, isSample: true }, create: { ...p, isSample: true } });
  }
  console.log(`Seeded ${SAMPLE_PACKAGES.length} sample packages.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
