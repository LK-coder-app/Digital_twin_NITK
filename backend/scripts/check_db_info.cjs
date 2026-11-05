require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });
const { Client } = require('pg');

async function check() {
  const c1 = new Client({ connectionString: process.env.DATABASE_URL });
  await c1.connect();
  console.log('=== Digital_twin_dev_11 Tables ===');
  const res1 = await c1.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
  console.log(res1.rows.map(r => r.table_name));

  const topologies = await c1.query("SELECT * FROM topologies LIMIT 10");
  console.log('\nTopologies:\n', topologies.rows);

  const nodes = await c1.query("SELECT DISTINCT type, label FROM nodes LIMIT 50");
  console.log('\nSample Nodes:\n', nodes.rows);

  const sensors = await c1.query("SELECT DISTINCT type, name, unit FROM sensors");
  console.log('\nSensors in sensors table:\n', sensors.rows);

  await c1.end();

  const c2 = new Client({ connectionString: process.env.DIGITAL_TWIN_DB_URL });
  await c2.connect();
  console.log('\n=== Digital_twin (Telemetry) Tables ===');
  const res2 = await c2.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
  console.log(res2.rows.map(r => r.table_name));

  try {
    const testbeds = await c2.query('SELECT DISTINCT "Testbed" FROM "Testbeds"');
    console.log('\nTestbeds in Testbeds table:', testbeds.rows);
  } catch (e) {
    console.log('Error querying Testbeds:', e.message);
  }

  try {
    const subtestbeds = await c2.query('SELECT DISTINCT "Subtestbed" FROM "Testbeds"');
    console.log('\nSubtestbeds in Testbeds table:', subtestbeds.rows);
  } catch (e) {
    console.log('Error querying Subtestbeds:', e.message);
  }

  try {
    const devices = await c2.query('SELECT DISTINCT "Device" FROM "Testbeds"');
    console.log('\nDevices in Testbeds table:', devices.rows);
  } catch (e) {
    console.log('Error querying Devices:', e.message);
  }

  try {
    const parameters = await c2.query('SELECT DISTINCT "Parameter" FROM "Testbeds" LIMIT 100');
    console.log('\nParameters in Testbeds table:', parameters.rows);
  } catch (e) {
    console.log('Error querying Parameters:', e.message);
  }

  await c2.end();
}

check().catch(console.error);
