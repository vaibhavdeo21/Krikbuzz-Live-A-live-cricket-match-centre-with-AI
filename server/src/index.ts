import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { startDemoSimulator, stopDemoSimulator } from './services/simulator.service.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`Krikbuzz Live server listening on http://localhost:${env.PORT}`, {
    env: env.NODE_ENV,
  });
  if (env.NODE_ENV !== 'test') {
    void startDemoSimulator();
  }
});

async function shutdown(signal: string) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  stopDemoSimulator();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
