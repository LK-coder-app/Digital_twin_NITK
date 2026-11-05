const { PrismaClient } = require('E:/Digital_Twin/Digital_twin_dev/backend/node_modules/@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: 'postgresql://postgres:postgres@192.168.0.21:5432/Digital_twin_dev_11?schema=public' } }
});

async function main() {
  const topologies = await prisma.topology.findMany();
  console.log('Topologies:', topologies.map(t => ({ id: t.id, name: t.name })));

  const sensors = await prisma.sensor.findMany({ select: { id: true, type: true, name: true, customName: true, unit: true } });
  console.log('Sensors count:', sensors.length);
  console.log('Unique sensor types:', [...new Set(sensors.map(s => `${s.type} | name: ${s.name} | custom: ${s.customName}`))]);

  const nodes = await prisma.node.findMany({ select: { id: true, label: true, type: true, customName: true } });
  console.log('Unique nodes:', [...new Set(nodes.map(n => `${n.type} | ${n.label} | ${n.customName}`))]);
}
main().catch(console.error).finally(() => prisma.$disconnect());

