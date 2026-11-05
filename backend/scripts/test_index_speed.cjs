const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function testIndexSpeed() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  const t0 = Date.now();
  // Using created_at DESC with the index!
  const res = await c.query('SELECT value, created_at FROM sensor_readings WHERE sensor_id = 322 ORDER BY sensor_id, created_at DESC LIMIT 1');
  const t1 = Date.now();

  console.log('Query with index (sensor_id, created_at DESC):', (t1 - t0) + 'ms', res.rows);

  await c.end();
}

testIndexSpeed().catch(console.error);

