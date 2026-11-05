const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function check() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  const topos = await c.query('SELECT * FROM topologies WHERE id IN (15, 16, 17, 18)');
  console.log('Topologies 15-18:\n', JSON.stringify(topos.rows, null, 2));

  const nodes = await c.query('SELECT * FROM nodes WHERE topology_id IN (15, 16, 17, 18)');
  console.log('\nNodes for 15-18:\n', JSON.stringify(nodes.rows, null, 2));

  const nodeIds = nodes.rows.map(n => n.id);
  if (nodeIds.length > 0) {
    const sensors = await c.query('SELECT * FROM sensors WHERE node_id = ANY($1)', [nodeIds]);
    console.log('\nSensors for 15-18:\n', JSON.stringify(sensors.rows, null, 2));
  }

  await c.end();
}
check().catch(console.error);

