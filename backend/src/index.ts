import express from 'express';
import cors from 'cors';
import { prisma } from './lib/prisma';
import fs from 'fs';
import path from 'path';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.routes';
import bcrypt from 'bcrypt';
import { twinEngine } from './services/twin.service';
import { alertEngine } from './services/alert.service';
import { initMqttService } from './services/mqtt.service';
import { hydroTwinEngine } from './services/hydro-twin.service';
import { hydroAlertEngine } from './services/hydro-alert.service';
import hydroAiRoutes from './routes/hydro-ai.routes';
import hydroCvRoutes from './routes/hydro-cv.routes';
import { hydroCameraCvService } from './services/hydro-camera-cv.service';
import { LineCoordinatorAgent } from './agents/Line-Coordinator.agent';
import { BusCoordinatorAgent } from './agents/Bus-Coordinator.agent';
import { StarCoordinatorAgent } from './agents/Star-Coordinator.agent';
import { testbedSyncService } from './services/testbed-sync.service';

// Sync admin, operator, and viewer credentials from .env
async function syncAdminUser() {
  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'password123';
  
  try {
    // Admin
    const adminHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.upsert({
      where: { username: adminUsername },
      update: { passwordHash: adminHash, role: 'admin', name: 'System Administrator' },
      create: { username: adminUsername, passwordHash: adminHash, role: 'admin', name: 'System Administrator' }
    });
    console.log(`User '${adminUsername}' (admin) synced`);

    // Operator
    const operatorHash = await bcrypt.hash('operator123', 10);
    await prisma.user.upsert({
      where: { username: 'operator' },
      update: { passwordHash: operatorHash, role: 'operator', name: 'Field Operator' },
      create: { username: 'operator', passwordHash: operatorHash, role: 'operator', name: 'Field Operator' }
    });
    console.log(`User 'operator' synced`);

    // Viewer
    const viewerHash = await bcrypt.hash('viewer123', 10);
    await prisma.user.upsert({
      where: { username: 'viewer' },
      update: { passwordHash: viewerHash, role: 'viewer', name: 'Dashboard Viewer' },
      create: { username: 'viewer', passwordHash: viewerHash, role: 'viewer', name: 'Dashboard Viewer' }
    });
    console.log(`User 'viewer' synced`);
    
  } catch (error) {
    console.error('Failed to sync users:', error);
  }
}
syncAdminUser();

// Support serialization of BigInt to JSON
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

const isOriginAllowed = (origin: string | undefined): boolean => {
  if (!origin) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin);
};

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      callback(null, origin || true);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true
  }
});

// Security Middlewares
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: false
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 attempts per 15 minutes for smooth operator workflow
  message: { error: 'Too many login attempts, please try again after 15 minutes' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) callback(null, origin || true);
    else callback(null, true);
  },
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

// Global API Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60000, 
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', apiLimiter);

// Routes
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/hydro/ai', hydroAiRoutes);
app.use('/api/hydro', hydroCvRoutes);

// Testbed APIs directly querying Digital_twin."Testbeds" table
app.get('/api/testbeds', async (req, res) => {
  const list = await testbedSyncService.getAvailableTestbeds();
  res.json(list);
});

app.get('/api/testbeds/:testbedId/latest', async (req, res) => {
  const data = await testbedSyncService.getLatest(req.params.testbedId);
  if (!data) return res.status(404).json({ error: 'No data found for testbed' });
  res.json(data);
});

app.get('/api/testbeds/:testbedId/history', async (req, res) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit)) : 50;
  const history = await testbedSyncService.getHistory(req.params.testbedId, limit);
  res.json(history);
});

// REST APIs
app.post('/api/sensors/upload', async (req, res) => {
  const { svgName, svgContent } = req.body;
  if (!svgName || !svgContent) {
    return res.status(400).json({ error: 'svgName and svgContent are required' });
  }

  const safeName = svgName.replace(/[^a-zA-Z0-9_\-]/g, '');
  if (!safeName) {
    return res.status(400).json({ error: 'Invalid svgName' });
  }

  try {
    const destDir = path.join(__dirname, '../../frontend/public/assets/sensors');
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    const destPath = path.join(destDir, `${safeName}.svg`);
    fs.writeFileSync(destPath, svgContent, 'utf8');

    console.log(`[SVG Upload] Saved custom SVG: ${safeName}.svg`);
    res.json({ success: true, fileName: `${safeName}.svg` });
  } catch (error) {
    console.error('[SVG Upload] Failed to write SVG file:', error);
    res.status(500).json({ error: 'Failed to write SVG file' });
  }
});

app.get('/api/topologies', async (req, res) => {
  const topologies = await prisma.topology.findMany({
    include: {
      _count: {
        select: { nodes: true, edges: true },
      },
      nodes: {
        select: { nodeType: true, _count: { select: { sensors: true } } },
      },
    },
    orderBy: { createdAt: 'desc' }
  });
  res.json(topologies);
});

app.post('/api/topologies', async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }
    let finalDescription = description;
    
    // Try to inherit viewport/configs from Star Topology if the provided description is not a JSON config
    try {
      JSON.parse(finalDescription);
    } catch {
      const starTopology = await prisma.topology.findFirst({ where: { name: 'Star Topology' } });
      if (starTopology && starTopology.description) {
        try {
          // If Star Topology has a JSON config, use it as the base
          JSON.parse(starTopology.description);
          finalDescription = starTopology.description;
        } catch {
          // Star Topology doesn't have a JSON config either, leave it alone
        }
      }
    }

    const newTopology = await prisma.topology.create({
      data: { name, description: finalDescription },
    });
    res.status(201).json(newTopology);
  } catch (error) {
    console.error('Error creating topology:', error);
    res.status(500).json({ error: 'Failed to create topology' });
  }
});

app.patch('/api/topologies/:id', async (req, res) => {
  try {
    const topologyId = parseInt(req.params.id, 10);
    if (isNaN(topologyId)) return res.status(400).json({ error: 'Invalid ID' });
    
    const { name, description } = req.body;
    const updated = await prisma.topology.update({
      where: { id: topologyId },
      data: { name, description },
    });
    res.json(updated);
  } catch (error) {
    console.error('Error updating topology:', error);
    res.status(500).json({ error: 'Failed to update topology' });
  }
});

app.delete('/api/topologies/:id', async (req, res) => {
  try {
    const topologyId = parseInt(req.params.id, 10);
    if (isNaN(topologyId)) return res.status(400).json({ error: 'Invalid ID' });
    
    await prisma.topology.delete({
      where: { id: topologyId },
    });
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting topology:', error);
    res.status(500).json({ error: 'Failed to delete topology' });
  }
});

// Short in-memory cache for topology queries to make environment switching lightning fast (<50ms)
const topologyCache = new Map<number, { data: any; timestamp: number }>();

app.get('/api/topologies/:id', async (req, res) => {
  const topologyId = parseInt(req.params.id, 10);
  if (isNaN(topologyId)) {
    return res.status(400).json({ error: 'Invalid topology ID' });
  }

  // Check fast in-memory cache (2.5s TTL)
  const cached = topologyCache.get(topologyId);
  const now = Date.now();
  if (cached && (now - cached.timestamp < 2500)) {
    return res.json(cached.data);
  }

  const topology = await prisma.topology.findUnique({
    where: { id: topologyId },
    include: {
      nodes: {
        include: { sensors: true }
      },
      edges: true
    }
  });
  if (!topology) {
    return res.status(404).json({ error: 'Topology not found' });
  }

  // Fast parallel index lookup using indexed createdAt
  const allSensors = topology.nodes.flatMap(n => n.sensors);
  const readingMap = new Map<number, number>();

  await Promise.all(allSensors.map(async (sensor) => {
    try {
      const latestReading = await prisma.sensorReading.findFirst({
        where: { sensorId: sensor.id },
        orderBy: { createdAt: 'desc' }
      });
      if (latestReading && latestReading.value !== null) {
        readingMap.set(sensor.id, latestReading.value);
      }
    } catch {}
  }));

  const nodesWithValues = topology.nodes.map(node => ({
    ...node,
    sensors: node.sensors.map(sensor => ({
      ...sensor,
      value: readingMap.get(sensor.id)
    }))
  }));

  const responseData = {
    ...topology,
    nodes: nodesWithValues
  };

  topologyCache.set(topologyId, { data: responseData, timestamp: now });
  res.json(responseData);
});

app.get('/api/nodes', async (req, res) => {
  const take = req.query.take ? parseInt(req.query.take as string, 10) : undefined;
  const skip = req.query.skip ? parseInt(req.query.skip as string, 10) : undefined;
  
  const nodes = await prisma.node.findMany({
    take,
    skip,
    include: { sensors: true }
  });
  res.json(nodes);
});

app.get('/api/readings/latest', async (req, res) => {
  const state = await twinEngine.getTwinState();
  const formatted = [];
  
  for (const nodeState of Object.values(state)) {
    if (nodeState.dbSensors && nodeState.lastUpdated) {
      const vals: Record<string, number | undefined> = {
        'water_level': nodeState.waterLevel,
        'ph': nodeState.ph,
        'tds': nodeState.tds,
        'temperature': nodeState.temperature
      };
      
      for (const [sType, sVal] of Object.entries(vals)) {
        if (sVal !== undefined) {
          const dbSensor = nodeState.dbSensors.find((s: any) => s.sensorType === sType);
          if (dbSensor) {
            formatted.push({
              sensorId: dbSensor.id,
              value: sVal,
              createdAt: nodeState.lastUpdated
            });
          }
        }
      }
    }
  }
  
  res.json(formatted);
});

app.get('/api/readings/history/:nodeId', async (req, res) => {
  const nodeId = parseInt(req.params.nodeId, 10);
  const history = await prisma.sensorReading.findMany({
    where: { sensor: { nodeId } },
    include: { sensor: true },
    orderBy: { createdAt: 'desc' },
    take: 200 // get history for all 4 sensors
  });
  res.json(history.reverse());
});

app.patch('/api/nodes/:id/position', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { positionX, positionY } = req.body;
  
  try {
    const updated = await prisma.node.update({
      where: { id },
      data: { positionX, positionY }
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update position' });
  }
});

app.patch('/api/nodes/:id/status', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status } = req.body;
  
  try {
    const updated = await prisma.node.update({
      where: { id },
      data: { status }
    });
    // Emit globally so UI updates without refresh
    io.emit('node:status_update', { id, status });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update status' });
  }
});

app.post('/api/nodes', async (req, res) => {
  const { topologyId, topologyName, nodeName, nodeType, positionX, positionY, status } = req.body;
  try {
    let topology = null;
    if (topologyId) {
      topology = await prisma.topology.findUnique({ where: { id: parseInt(topologyId, 10) } });
    }
    if (!topology) {
      topology = await prisma.topology.findFirst({
        where: { name: topologyName || 'Star Topology' }
      });
    }
    if (!topology) {
      topology = await prisma.topology.findFirst();
    }
    if (!topology) {
      return res.status(404).json({ error: 'No topology found' });
    }

    const newNode = await prisma.node.create({
      data: {
        topologyId: topology.id,
        nodeName: nodeName || 'New Node',
        nodeType: nodeType || 'tank',
        positionX: Math.round(positionX || 0),
        positionY: Math.round(positionY || 0),
        status: status || 'healthy'
      },
      include: { sensors: true }
    });

    // Attach default sensors for realistic telemetry simulation
    const sensorTypes = ['water_level', 'ph', 'tds', 'temperature'];
    for (const sType of sensorTypes) {
      await prisma.sensor.create({
        data: {
          nodeId: newNode.id,
          sensorName: `${newNode.nodeName} ${sType.replace('_', ' ').toUpperCase()}`,
          sensorType: sType,
          status: 'online'
        }
      });
    }

    const createdWithSensors = await prisma.node.findUnique({
      where: { id: newNode.id },
      include: { sensors: true }
    });

    await twinEngine.reloadDbMapping();
    io.emit('node:created', createdWithSensors);
    res.status(201).json(createdWithSensors);
  } catch (error) {
    console.error('Failed to create node:', error);
    res.status(500).json({ error: 'Failed to create node' });
  }
});

app.patch('/api/nodes/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { nodeName, status, nodeType, attributes } = req.body;
  try {
    const existingNode = await prisma.node.findUnique({ where: { id } });
    if (!existingNode) return res.status(404).json({ error: 'Node not found' });

    let mergedAttributes = existingNode.attributes;
    if (attributes !== undefined) {
      const currentAttrs = (existingNode.attributes as object) || {};
      mergedAttributes = { ...currentAttrs, ...attributes };
    }

    const updated = await prisma.node.update({
      where: { id },
      data: {
        ...(nodeName !== undefined && { nodeName }),
        ...(status !== undefined && { status }),
        ...(nodeType !== undefined && { nodeType }),
        ...(attributes !== undefined && { attributes: mergedAttributes as any })
      },
      include: { sensors: true }
    });
    await twinEngine.reloadDbMapping();
    io.emit('node:updated', updated);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update node' });
  }
});

app.delete('/api/nodes/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    await prisma.node.delete({
      where: { id }
    });
    await twinEngine.reloadDbMapping();
    io.emit('node:deleted', { id });
    res.json({ success: true, id });
  } catch (error) {
    console.error('Error deleting node:', error);
    res.status(500).json({ error: 'Failed to delete node' });
  }
});

app.post('/api/edges', async (req, res) => {
  const { topologyId, source, target, sourceHandle, targetHandle, topologyName, edgeType } = req.body;
  try {
    let topology = null;
    if (topologyId) {
      topology = await prisma.topology.findUnique({ where: { id: parseInt(topologyId, 10) } });
    }
    if (!topology) {
      topology = await prisma.topology.findFirst({
        where: { name: topologyName || 'Star Topology' }
      });
    }
    if (!topology) topology = await prisma.topology.findFirst();
    if (!topology) return res.status(404).json({ error: 'No topology found' });

    const newEdge = await prisma.edge.create({
      data: {
        topologyId: topology.id,
        sourceNodeId: parseInt(source, 10),
        targetNodeId: parseInt(target, 10),
        sourcePortId: sourceHandle || null,
        targetPortId: targetHandle || null,
        edgeType: edgeType || 'pipe',
        status: 'normal'
      }
    });
    io.emit('edge:created', newEdge);
    res.status(201).json(newEdge);
  } catch (error) {
    console.error('Failed to create edge:', error);
    res.status(500).json({ error: 'Failed to create edge' });
  }
});


app.patch('/api/edges/:id/attributes', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { attributes } = req.body;
  try {
    const updatedEdge = await prisma.edge.update({
      where: { id },
      data: { attributes }
    });
    io.emit('edge:attributesUpdated', { id, attributes });
    res.json(updatedEdge);
  } catch (error) {
    console.error('Failed to update edge attributes:', error);
    res.status(500).json({ error: 'Failed to update edge attributes' });
  }
});

app.delete('/api/edges/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    await prisma.edge.delete({ where: { id } });
    io.emit('edge:deleted', { id });
    res.json({ success: true, id });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete edge' });
  }
});

app.get('/api/alerts', async (req, res) => {
  try {
    const take = req.query.take ? parseInt(req.query.take as string, 10) : 100;
    const skip = req.query.skip ? parseInt(req.query.skip as string, 10) : 0;
    
    const alerts = await prisma.alert.findMany({
      include: {
        node: {
          select: {
            id: true,
            nodeName: true,
            nodeType: true,
            topologyId: true,
            topology: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take,
      skip
    });

    const formatted = alerts.map(a => ({
      ...a,
      nodeName: a.node?.nodeName || `Node #${a.nodeId}`,
      nodeType: a.node?.nodeType,
      topologyId: a.node?.topologyId,
      topologyName: a.node?.topology?.name || 'System Network'
    }));

    res.json(formatted);
  } catch (err) {
    console.error('Error fetching alerts:', err);
    res.status(500).json({ error: 'Failed to fetch alerts' });
  }
});

app.put('/api/alerts/clear', async (req, res) => {
  try {
    await prisma.alert.updateMany({
      where: { isRead: false },
      data: { isRead: true }
    });
    res.json({ message: 'All active alerts marked as read and cleared' });
  } catch (err) {
    console.error('Error clearing active alerts:', err);
    res.status(500).json({ error: 'Failed to clear active alerts' });
  }
});

app.patch('/api/alerts/:id/read', async (req, res) => {
  try {
    const alertId = parseInt(req.params.id, 10);
    if (isNaN(alertId)) return res.status(400).json({ error: 'Invalid alert ID' });
    await prisma.alert.update({
      where: { id: alertId },
      data: { isRead: true }
    });
    res.json({ message: 'Alert marked as read' });
  } catch (err) {
    console.error('Error marking alert as read:', err);
    res.status(500).json({ error: 'Failed to mark alert as read' });
  }
});

// Endpoint to receive external alerts (e.g. from Telegram, custom MQTT, Python scripts, Grafana Webhooks)
app.post('/api/alerts/external', async (req, res) => {
  // 1. Detect if this is a Grafana Webhook payload (which sends a nested list of alerts)
  if (req.body.alerts && Array.isArray(req.body.alerts)) {
    try {
      const processedAlerts = [];

      for (const gAlert of req.body.alerts) {
        const labels = gAlert.labels || {};
        const annotations = gAlert.annotations || {};

        const alertType = labels.alertname || 'Grafana Alert';
        
        let severity = 'Warning';
        const rawSeverity = (labels.severity || '').toLowerCase();
        if (rawSeverity === 'critical' || rawSeverity === 'error') {
          severity = 'Critical';
        } else if (rawSeverity === 'info') {
          severity = 'Info';
        }

        const message = annotations.message || annotations.description || annotations.summary || gAlert.message || 'System threshold violation detected';

        // Try to find a node ID
        let targetNodeId: number | null = null;
        const rawNodeId = labels.node_id || labels.nodeId;
        if (rawNodeId) {
          targetNodeId = parseInt(rawNodeId, 10);
        }

        // If no node ID is passed, search the database by node_name, nodeName, or metric
        if (!targetNodeId || isNaN(targetNodeId)) {
          const nodeName = labels.node_name || labels.nodeName || labels.metric;
          if (nodeName) {
            const dbNode = await prisma.node.findFirst({
              where: { nodeName: { equals: nodeName, mode: 'insensitive' } }
            });
            if (dbNode) {
              targetNodeId = dbNode.id;
            }
          }
        }

        // If still no node ID, default to the first node in the database
        if (!targetNodeId || isNaN(targetNodeId)) {
          const firstNode = await prisma.node.findFirst();
          targetNodeId = firstNode ? firstNode.id : 12; // Fallback to 12
        }

        // Create alert record in PostgreSQL
        const alert = await prisma.alert.create({
          data: {
            alertType,
            severity,
            message,
            nodeId: targetNodeId,
            isRead: false
          },
          include: {
            node: {
              select: {
                id: true,
                nodeName: true,
                nodeType: true,
                topologyId: true,
                topology: { select: { id: true, name: true } }
              }
            }
          }
        });

        const fullAlert = {
          ...alert,
          nodeName: alert.node?.nodeName,
          nodeType: alert.node?.nodeType,
          topologyId: alert.node?.topologyId,
          topologyName: alert.node?.topology?.name || 'External System'
        };

        // Broadcast to WebSocket clients
        io.emit('alert:new', fullAlert);
        processedAlerts.push(fullAlert);
      }

      return res.status(201).json({ success: true, count: processedAlerts.length, alerts: processedAlerts });
    } catch (err: any) {
      console.error('Error processing Grafana webhook alert:', err);
      return res.status(500).json({ error: 'Failed to process Grafana alert', details: err.message });
    }
  }

  // 2. Standard custom JSON payload
  const { alertType, severity, message, nodeId } = req.body;

  if (!alertType || !severity || !message || nodeId === undefined) {
    return res.status(400).json({ error: 'Missing required fields: alertType, severity, message, nodeId' });
  }

  const parsedNodeId = parseInt(nodeId, 10);
  if (isNaN(parsedNodeId)) {
    return res.status(400).json({ error: 'Invalid nodeId. It must be a valid number.' });
  }

  try {
    // Store in DB with node relation
    const alert = await prisma.alert.create({
      data: {
        alertType,
        severity,
        message,
        nodeId: parsedNodeId,
        isRead: false
      },
      include: {
        node: {
          select: {
            id: true,
            nodeName: true,
            nodeType: true,
            topologyId: true,
            topology: { select: { id: true, name: true } }
          }
        }
      }
    });

    const fullAlert = {
      ...alert,
      nodeName: alert.node?.nodeName,
      nodeType: alert.node?.nodeType,
      topologyId: alert.node?.topologyId,
      topologyName: alert.node?.topology?.name || 'External System'
    };

    // Broadcast instantly to all connected frontends
    io.emit('alert:new', fullAlert);

    res.status(201).json({ success: true, alert: fullAlert });
  } catch (err: any) {
    console.error('Error creating external alert:', err);
    res.status(500).json({ error: 'Failed to create external alert', details: err.message });
  }
});

// Endpoint to update topology viewport / custom asset configs (saved as JSON in description)
app.patch('/api/topologies/:id/viewport', async (req, res) => {
  const topologyId = parseInt(req.params.id, 10);
  const { x, y, w, h, customConfigs } = req.body;
  
  if (isNaN(topologyId)) {
    return res.status(400).json({ error: 'Invalid topology ID' });
  }

  try {
    const topology = await prisma.topology.findUnique({ where: { id: topologyId } });
    if (!topology) {
      return res.status(404).json({ error: 'Topology not found' });
    }
    
    let descriptionObj: any = {};
    if (topology.description) {
      try {
        descriptionObj = JSON.parse(topology.description);
      } catch (e) {}
    }
    
    if (x !== undefined && y !== undefined && w !== undefined && h !== undefined) {
      descriptionObj.viewport = { x, y, w, h };
    }
    if (customConfigs !== undefined) {
      descriptionObj.customConfigs = customConfigs;
    }
    
    const updated = await prisma.topology.update({
      where: { id: topologyId },
      data: { description: JSON.stringify(descriptionObj) }
    });
    
    res.json({ success: true, updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update viewport' });
  }
});

const lineCoordinator = new LineCoordinatorAgent();
const busCoordinator = new BusCoordinatorAgent();
const starCoordinator = new StarCoordinatorAgent();

// Unified AI Coordinator Endpoint
app.post('/api/llm/chat', async (req, res) => {
  try {
    const { query, sandboxState, topologyId } = req.body;
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    // Delegate classification and routing dynamically based on topologyId
    let reply = '';
    const tid = String(topologyId);
    if (tid === '6') {
      reply = await busCoordinator.handleQuery(query, sandboxState);
    } else if (tid === '1') {
      reply = await starCoordinator.handleQuery(query, sandboxState);
    } else {
      reply = await lineCoordinator.handleQuery(query, sandboxState);
    }
    
    res.json({ reply });
  } catch (error: any) {
    console.error('LLM Agent routing error:', error.message);
    res.status(500).json({ error: error.message || 'AI Engine Routing failed' });
  }
});

// Endpoint for ThingsBoard Rule Engine Webhook
app.post('/api/telemetry/thingsboard', async (req, res) => {
  try {
    // ThingsBoard will push JSON payload containing telemetry
    const { deviceName, telemetry } = req.body;
    
    if (!deviceName || !telemetry) {
      return res.status(400).json({ error: "Missing deviceName or telemetry in payload" });
    }

    // Pass data directly to Digital Twin Engine
    await twinEngine.updateTwin(deviceName, telemetry);
    
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Webhook Error:', error);
    res.status(500).json({ error: 'Internal Server Error processing webhook' });
  }
});

io.on('connection', (socket) => {
  console.log('A client connected');
  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
});

// ── Serve Frontend Production Build ──
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  console.log(`[Deploy] Serving frontend from ${frontendDist}`);
  app.use(express.static(frontendDist));
  app.use((req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api') && !req.path.startsWith('/socket.io')) {
      return res.sendFile(path.join(frontendDist, 'index.html'));
    }
    next();
  });
} else {
  console.warn(`[Deploy] Frontend dist not found at ${frontendDist}`);
}

// Global Error Handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled API Error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
  
  // Initialize Topology Twin Engine & Alert Engine
  twinEngine.setSocketServer(io);
  twinEngine.initDbMapping();
  alertEngine.setSocketServer(io);

  // MQTT Broker Setup
  const { Aedes } = require('aedes');
  const mqttServerFactory = require('aedes-server-factory');
  const MQTT_PORT = process.env.MQTT_PORT ? parseInt(process.env.MQTT_PORT) : 1884;

  Aedes.createBroker().then((aedes: any) => {
    aedes.on('client', (client: any) => {
      console.log('Aedes client connected:', client ? client.id : client);
    });
    aedes.on('clientError', (client: any, err: any) => console.log('Aedes Client error:', client ? client.id : '', err));
    aedes.on('connectionError', (client: any, err: any) => console.log('Aedes Connection error:', client ? client.id : '', err));

    const mqttServer = mqttServerFactory.createServer(aedes);
    mqttServer.on('error', (err: any) => {
      console.error('MQTT Server error:', err.message);
    });
    mqttServer.listen(MQTT_PORT, '0.0.0.0', () => {
      console.log(`MQTT Broker running on port ${MQTT_PORT}`);
      
      // Initialize Hydroponic Twin Engine & Alert Engine
      hydroTwinEngine.setSocketServer(io);
      hydroTwinEngine.initDbMapping();
      hydroAlertEngine.setSocketServer(io);
      hydroCameraCvService.setSocketServer(io);

      // Start live sync directly from Digital_twin."Testbeds" table
      testbedSyncService.setSocketServer(io);
      testbedSyncService.startSync(2000);

      // Initialize the external MQTT service pipeline
      initMqttService(io);
    });
  }).catch((err: any) => {
    console.error('Failed to start Aedes broker:', err);
  });
});
