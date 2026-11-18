import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function standardizeWaterTankNames() {
  console.log('Standardizing Water Test Bed Node Names...');

  // Topology 1 (Star)
  await prisma.node.update({ where: { id: 12 }, data: { nodeName: 'Tank-1' } });
  await prisma.node.update({ where: { id: 9 }, data: { nodeName: 'Tank-2' } });
  await prisma.node.update({ where: { id: 13 }, data: { nodeName: 'Tank-3' } });
  await prisma.node.update({ where: { id: 5 }, data: { nodeName: 'Tank-4' } });
  await prisma.node.update({ where: { id: 17 }, data: { nodeName: 'Central Tank' } });
  await prisma.node.update({ where: { id: 14 }, data: { nodeName: 'Pump-1' } });
  await prisma.node.update({ where: { id: 10 }, data: { nodeName: 'Pump-2' } });
  console.log('Topology 1 (Star) standardized.');

  // Topology 5 (Line)
  await prisma.node.update({ where: { id: 39 }, data: { nodeName: 'Tank-1' } });
  await prisma.node.update({ where: { id: 36 }, data: { nodeName: 'Tank-2' } });
  await prisma.node.update({ where: { id: 40 }, data: { nodeName: 'Tank-3' } });
  await prisma.node.update({ where: { id: 38 }, data: { nodeName: 'Tank-4' } });
  await prisma.node.update({ where: { id: 42 }, data: { nodeName: 'Central Tank' } });
  await prisma.node.update({ where: { id: 37 }, data: { nodeName: 'Pump-1' } });
  console.log('Topology 5 (Line) standardized.');

  // Topology 6 (Bus)
  await prisma.node.update({ where: { id: 43 }, data: { nodeName: 'Tank-1' } });
  await prisma.node.update({ where: { id: 44 }, data: { nodeName: 'Tank-2' } });
  await prisma.node.update({ where: { id: 45 }, data: { nodeName: 'Tank-3' } });
  await prisma.node.update({ where: { id: 46 }, data: { nodeName: 'Tank-4' } });
  await prisma.node.update({ where: { id: 48 }, data: { nodeName: 'Central Tank' } });
  await prisma.node.update({ where: { id: 47 }, data: { nodeName: 'Pump-1' } });
  console.log('Topology 6 (Bus) standardized.');

  console.log('All water test bed node names successfully standardized to Tank-1, Tank-2, Tank-3, Tank-4, Central Tank, Pump-1, Pump-2!');
}

standardizeWaterTankNames()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
