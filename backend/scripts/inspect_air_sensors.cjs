const { Client } = require('pg');
require('dotenv').config({ path: 'E:/Digital_Twin/Digital_twin_dev/backend/.env' });

async function check() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();

  for (const tid of [15, 16, 17, 18]) {
    const topo = await c.query('SELECT * FROM topologies WHERE id = $1', [tid]);
    console.log(`\n=== Topology ${tid}: ${topo.rows[0].name} ===`);
    const nodes = await c.query('SELECT * FROM nodes WHERE topology_id = $1', [tid]);
    for (const n of nodes.rows) {
      console.log(`  Node ${n.id} (${n.node_name}, type=${n.node_type}):`);
      const sensors = await c.query('SELECT * FROM sensors WHERE node_id = $1 ORDER BY id ASC', [n.id]);
      for (const s of sensors.rows) {
        const val = await c.query('SELECT value, created_at FROM sensor_readings WHERE sensor_id = $1 ORDER BY id DESC LIMIT 1', [s.id]);
        const reading = val.rows[0];
        console.log(`    - [Sensor #${s.id}] ${s.sensor_name} (${s.sensor_type}): ${reading ? reading.value : 'NO DATA'}`);
      }
    }
  }

  await c.end();
}
check().catch(console.error);

