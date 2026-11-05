require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });
const { Client } = require('pg');

async function check() {
  const c1 = new Client({ connectionString: process.env.DATABASE_URL });
  await c1.connect();
  const topologies = await c1.query("SELECT * FROM topologies");
  console.log('=== Topologies in Digital_twin_dev_11 ===');
  topologies.rows.forEach(t => console.log(JSON.stringify(t)));

  const ccols = await c1.query("SELECT column_name FROM information_schema.columns WHERE table_name='nodes'");
  console.log('\nNode columns:', ccols.rows.map(r => r.column_name));

  const cnodes = await c1.query("SELECT * FROM nodes WHERE topology_id IN (SELECT id FROM topologies WHERE name ILIKE '%air%') LIMIT 10");
  console.log('\nAir Quality Nodes:', cnodes.rows);

  await c1.end();

  const c2 = new Client({ connectionString: process.env.DIGITAL_TWIN_DB_URL });
  await c2.connect();
  try {
    const testbeds = await c2.query('SELECT DISTINCT "Testbed" FROM "Testbeds"');
    console.log('\nTestbeds in Telemetry DB:', testbeds.rows);
  } catch (e) {
    console.log('Error:', e.message);
  }

  try {
    const subtestbeds = await c2.query('SELECT DISTINCT "Subtestbed" FROM "Testbeds"');
    console.log('\nSubtestbeds in Telemetry DB:', subtestbeds.rows);
  } catch (e) {
    console.log('Error:', e.message);
  }

  try {
    const airRows = await c2.query('SELECT DISTINCT "Testbed", "Subtestbed", "Device", "Parameter" FROM "Testbeds" WHERE "Testbed" ILIKE \'%air%\' OR "Subtestbed" ILIKE \'%air%\' OR "Testbed" ILIKE \'%door%\' OR "Subtestbed" ILIKE \'%door%\'');
    console.log('\nAir/Door rows in Testbeds table:', airRows.rows);
  } catch(e) {
    console.log('Error airRows:', e.message);
  }

  await c2.end();
}

check().catch(console.error);

