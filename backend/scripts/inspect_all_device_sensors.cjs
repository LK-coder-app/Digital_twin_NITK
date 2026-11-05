const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function inspect() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  for (const tid of [15, 16, 17, 18]) {
    const topo = await c.query('SELECT * FROM topologies WHERE id = $1', [tid]);
    console.log('\n======================================================');
    console.log(`TOPOLOGY ${tid}: ${topo.rows[0].name}`);
    console.log('======================================================');
    const nodes = await c.query('SELECT * FROM nodes WHERE topology_id = $1', [tid]);
    for (const n of nodes.rows) {
      console.log(`  Node ${n.id}: ${n.node_name} (type: ${n.node_type})`);
      const sensors = await c.query('SELECT * FROM sensors WHERE node_id = $1 ORDER BY id ASC', [n.id]);
      for (const s of sensors.rows) {
        const val = await c.query('SELECT value, created_at FROM sensor_readings WHERE sensor_id = $1 ORDER BY created_at DESC LIMIT 1', [s.id]);
        const reading = val.rows[0];
        console.log(`    - id=${s.id}, name="${s.sensor_name}", type="${s.sensor_type}", unit="${s.unit}", val=${reading ? reading.value : 'NIL'}`);
      }
    }
  }

  await c.end();
}

inspect().catch(console.error);

