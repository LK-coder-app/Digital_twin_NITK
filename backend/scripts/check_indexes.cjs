const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function checkIndex() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  const count = await c.query('SELECT count(*) FROM sensor_readings');
  console.log('Total sensor_readings:', count.rows[0].count);

  const indexes = await c.query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'sensor_readings'");
  console.log('Indexes on sensor_readings:\n', indexes.rows);

  await c.end();
}

checkIndex().catch(console.error);

