import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../apps/api/src/app.js';

let appPromise: Promise<FastifyInstance> | null = null;

function getApp(): Promise<FastifyInstance> {
  if (!appPromise) {
    appPromise = buildApp()
      .then(async (app) => {
        await app.ready();
        return app;
      })
      .catch((error) => {
        appPromise = null;
        throw error;
      });
  }
  return appPromise;
}

export async function closeVercelAppForTests() {
  if (!appPromise) return;
  const app = await appPromise.catch(() => null);
  appPromise = null;
  if (app) await app.close();
}

function restoreOriginalApiUrl(request: IncomingMessage) {
  if (!request.url) return;
  const url = new URL(request.url, 'http://localhost');
  const rewrittenPath = url.searchParams.get('rewritePath');
  if (!rewrittenPath) return;

  url.searchParams.delete('rewritePath');
  const query = url.searchParams.toString();
  request.url = `/api/${rewrittenPath.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
) {
  try {
    restoreOriginalApiUrl(request);
    const app = await getApp();

    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        response.off('finish', onFinish);
        response.off('error', onError);
      };
      const onFinish = () => {
        cleanup();
        resolve();
      };
      const onError = (error: Error) => {
        cleanup();
        reject(error);
      };

      response.once('finish', onFinish);
      response.once('error', onError);
      app.server.emit('request', request, response);
    });
  } catch (error) {
    console.error('Vercel API function failed to handle the request.', error);
    if (!response.headersSent) {
      response.statusCode = 503;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    if (!response.writableEnded) {
      response.end(
        JSON.stringify({
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: '服务暂时不可用，请检查数据库配置和迁移状态。',
          },
        }),
      );
    }
  }
}
