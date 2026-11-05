const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function check() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  const count = await c.query('SELECT count(*) FROM sensor_readings WHERE sensor_id IN (SELECT id FROM sensors WHERE node_id IN (SELECT id FROM nodes WHERE topology_id IN (15, 16, 17, 18)))');
  console.log('Readings count for air topologies:', count.rows[0]);

  const sample = await c.query('SELECT * FROM sensor_readings WHERE sensor_id IN (SELECT id FROM sensors WHERE node_id IN (SELECT id FROM nodes WHERE topology_id IN (15, 16, 17, 18))) ORDER BY id DESC LIMIT 5');
  console.log('Sample readings:\n', sample.rows);

  await c.end();
}
check().catch(console.error);

