const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function testParallelIndex() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  const nodes = await c.query('SELECT * FROM nodes WHERE topology_id = 1');
  const nodeIds = nodes.rows.map(n => n.id);
  const sensors = await c.query('SELECT * FROM sensors WHERE node_id = ANY($1)', [nodeIds]);
  const sensorIds = sensors.rows.map(s => s.id);

  console.log('Testing 56 sensors with parallel index backward scans...');
  const t0 = Date.now();
  // Run in batches of 10 or parallel
  const results = await Promise.all(
    sensorIds.map(async (sid) => {
      const res = await c.query(
        'SELECT sensor_id, value, created_at FROM sensor_readings WHERE sensor_id = $1 ORDER BY sensor_id, created_at DESC LIMIT 1',
        [sid]
      );
      return res.rows[0];
    })
  );
  const t1 = Date.now();
  console.log('Total time for all 56 sensors:', (t1 - t0) + 'ms, rows retrieved:', results.filter(Boolean).length);

  await c.end();
}

testParallelIndex().catch(console.error);

