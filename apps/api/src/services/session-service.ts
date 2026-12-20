import { createHash, randomBytes } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { AppConfig } from '../config.js';

interface SessionLookupRow {
  session_id: string;
  user_id: string;
  user_type: 'GUEST' | 'REGISTERED';
  expires_at: Date;
}

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export class SessionService {
  constructor(
    private readonly pool: Pool,
    private readonly settings: AppConfig,
  ) {}

  async find(token: string | undefined) {
    if (!token) return null;

    const result = await this.pool.query<SessionLookupRow>(
      `
        SELECT s.id AS session_id, s.user_id, u.user_type, s.expires_at
        FROM user_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
      `,
      [hashToken(token)],
    );

    const row = result.rows[0];
    if (!row) return null;

    await this.pool.query(
      `
        UPDATE user_sessions
        SET last_seen_at = now()
        WHERE id = $1
          AND last_seen_at < now() - interval '5 minutes'
      `,
      [row.session_id],
    );

    return {
      sessionId: row.session_id,
      userId: row.user_id,
      userType: row.user_type,
      expiresAt: row.expires_at,
    };
  }

  async createGuest() {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(
      Date.now() + this.settings.sessionTtlDays * 24 * 60 * 60 * 1000,
    );
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      const user = await this.insertGuestUser(client);
      const session = await client.query<{ id: string }>(
        `
          INSERT INTO user_sessions (user_id, token_hash, expires_at)
          VALUES ($1, $2, $3)
          RETURNING id
        `,
        [user.id, tokenHash, expiresAt],
      );
      await client.query('COMMIT');

      return {
        token,
        sessionId: session.rows[0]!.id,
        userId: user.id,
        userType: 'GUEST' as const,
        expiresAt,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async insertGuestUser(client: PoolClient) {
    const result = await client.query<{ id: string }>(
      `INSERT INTO users (user_type) VALUES ('GUEST') RETURNING id`,
    );
    return result.rows[0]!;
  }
}
