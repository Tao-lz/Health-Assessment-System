import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import handler, {
  closeVercelAppForTests,
} from '../../../api/index.js';

const databaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Vercel API function adapter', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createServer((request, response) => {
      void handler(request, response);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Unable to resolve the test HTTP server address.');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await closeVercelAppForTests();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it('serves the existing Fastify routes and session cookies', async () => {
    const health = await fetch(`${baseUrl}/api/v1/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({
      status: 'ok',
      service: 'health-assessment-api',
    });

    const rewrittenHealth = await fetch(
      `${baseUrl}/api/index?rewritePath=v1/health`,
    );
    expect(rewrittenHealth.status).toBe(200);
    expect(await rewrittenHealth.json()).toMatchObject({ status: 'ok' });

    const guest = await fetch(`${baseUrl}/api/v1/sessions/guest`, {
      method: 'POST',
    });
    expect(guest.status).toBe(201);
    expect(guest.headers.get('set-cookie')).toContain('health_session=');
    expect(await guest.json()).toMatchObject({
      user: { type: 'GUEST' },
    });
  });
});
