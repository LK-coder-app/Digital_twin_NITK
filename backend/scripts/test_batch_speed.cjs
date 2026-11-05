const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function testQuery() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  const t0 = Date.now();
  const topo = await c.query('SELECT * FROM topologies WHERE id = 1');
  const nodes = await c.query('SELECT * FROM nodes WHERE topology_id = 1');
  const nodeIds = nodes.rows.map(n => n.id);
  const sensors = await c.query('SELECT * FROM sensors WHERE node_id = ANY($1)', [nodeIds]);
  const sensorIds = sensors.rows.map(s => s.id);

  console.log('Sensors count for topology 1:', sensorIds.length);

  const t1 = Date.now();
  // Single query for all latest sensor readings
  const readings = await c.query(
    'SELECT DISTINCT ON (sensor_id) sensor_id, value, created_at FROM sensor_readings WHERE sensor_id = ANY($1) ORDER BY sensor_id, id DESC',
    [sensorIds]
  );
  const t2 = Date.now();

  console.log('Fetch nodes & sensors:', (t1 - t0) + 'ms');
  console.log('Single batch query for all readings:', (t2 - t1) + 'ms, count=' + readings.rows.length);
  console.log('Total time:', (t2 - t0) + 'ms');
  await c.end();
}

testQuery().catch(console.error);

