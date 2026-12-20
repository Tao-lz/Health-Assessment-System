import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppConfig } from './config.js';
import { unauthorized } from './lib/errors.js';
import type { AdminPrincipal, AdminService } from './services/admin-service.js';
import { SessionService } from './services/session-service.js';

declare module 'fastify' {
  interface FastifyRequest {
    auth: {
      sessionId: string;
      userId: string;
      userType: 'GUEST' | 'REGISTERED';
    };
    admin: AdminPrincipal;
  }
}

export function createAuthenticator(
  sessions: SessionService,
  settings: AppConfig,
) {
  return async function authenticate(request: FastifyRequest, reply: FastifyReply) {
    const token = request.cookies[settings.sessionCookieName];
    const session = await sessions.find(token);

    if (!session) {
      const error = unauthorized();
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    request.auth = {
      sessionId: session.sessionId,
      userId: session.userId,
      userType: session.userType,
    };
  };
}

export function createAdminAuthenticator(
  admins: AdminService,
  settings: AppConfig,
) {
  return async function authenticateAdmin(
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    const token = request.cookies[settings.adminSessionCookieName];
    const admin = await admins.findSession(token);

    if (!admin) {
      return reply.code(401).send({
        error: {
          code: 'ADMIN_UNAUTHORIZED',
          message: '管理员登录已失效，请重新登录。',
        },
      });
    }

    request.admin = admin;
  };
}
