const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function testBatchWithIndex() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  const nodes = await c.query('SELECT * FROM nodes WHERE topology_id = 1');
  const nodeIds = nodes.rows.map(n => n.id);
  const sensors = await c.query('SELECT * FROM sensors WHERE node_id = ANY($1)', [nodeIds]);
  const sensorIds = sensors.rows.map(s => s.id);

  console.log('Testing 56 sensors batch query...');
  const t0 = Date.now();
  const res = await c.query(
    'SELECT DISTINCT ON (sensor_id) sensor_id, value, created_at FROM sensor_readings WHERE sensor_id = ANY($1) ORDER BY sensor_id, created_at DESC',
    [sensorIds]
  );
  const t1 = Date.now();
  console.log('Batch query with index for ALL 56 sensors:', (t1 - t0) + 'ms, rows:', res.rows.length);

  await c.end();
}

testBatchWithIndex().catch(console.error);

