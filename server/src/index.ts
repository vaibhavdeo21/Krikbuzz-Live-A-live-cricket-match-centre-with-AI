import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { setRealtimeServer } from './realtime/hub.js';
import { RealtimeServer } from './realtime/socketServer.js';
import { startDemoSimulator, stopDemoSimulator } from './services/simulator.service.js';

const app = createApp();
const httpServer = http.createServer(app);

async function bootstrap() {
  const realtimeServer = await RealtimeServer.create(httpServer, {
    redisUrl: env.REDIS_URL,
  });
  setRealtimeServer(realtimeServer);

  httpServer.listen(env.PORT, () => {
    logger.info(`Krikbuzz Live server listening on http://localhost:${env.PORT}`, {
      env: env.NODE_ENV,
      wsPath: '/ws',
      busMode: realtimeServer.getStats().busMode,
    });
    if (env.NODE_ENV !== 'test') {
      void startDemoSimulator();
    }
  });

  async function shutdown(signal: string) {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    stopDemoSimulator();
    await realtimeServer.close();
    httpServer.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
