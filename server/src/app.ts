import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { config } from './config.ts';
import { photoRoutes } from './photos.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { employeeRoutes } from './routes/employee.ts';

export async function buildApp(options: { logger?: boolean; rateLimit?: boolean } = {}) {
  const app = Fastify({ logger: options.logger ? { level: 'warn' } : false, trustProxy: config.trustProxy });
  // Requests carry a bearer token, never cookies, so any origin may call the API.
  await app.register(cors, { origin: true, methods: ['GET', 'POST', 'PUT', 'DELETE'] });
  if (options.rateLimit !== false) await app.register(rateLimit, { max: 600, timeWindow: '1 minute' });

  app.setErrorHandler((error: any, req, reply) => {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      const field = issue.path.filter((p) => typeof p === 'string').at(-1);
      return reply.code(400).send({ error: issue.code === 'custom' || !field ? issue.message : `${String(field)}: ${issue.message}` });
    }
    const status = error.statusCode ?? 500;
    if (status >= 500) {
      console.error(req.method, req.url.split('?')[0], error);
      return reply.code(500).send({ error: 'Something went wrong on the server. Please try again.' });
    }
    if (status === 429) return reply.code(429).send({ error: 'Too many attempts. Please wait a few minutes.' });
    return reply.code(status).send({ error: error.message, code: error.code });
  });

  app.get('/health', async () => ({ ok: true }));
  await app.register(async (scope) => {
    photoRoutes(scope);
    authRoutes(scope);
    employeeRoutes(scope);
    adminRoutes(scope);
  });
  return app;
}
