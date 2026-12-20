import { createHash, randomBytes } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { AppConfig } from '../config.js';
import { AppError, conflict, notFound } from '../lib/errors.js';
import { hashPassword, verifyPassword } from '../security/password.js';

export type AdminRole = 'ADMIN' | 'SUPER_ADMIN';
export type EffectiveSubscriptionStatus =
  | 'ACTIVE'
  | 'INACTIVE'
  | 'EXPIRED'
  | 'CANCELLED';

interface AdminRow {
  id: string;
  email: string;
  password_hash: string;
  role: AdminRole;
  is_active: boolean;
}

interface AdminSessionRow {
  id: string;
  admin_user_id: string;
  email: string;
  role: AdminRole;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  status: Exclude<EffectiveSubscriptionStatus, 'ACTIVE'> | 'ACTIVE';
  plan_code: string;
  starts_at: Date | null;
  expires_at: Date | null;
  updated_at: Date;
}

interface UserListRow {
  id: string;
  user_type: 'GUEST' | 'REGISTERED';
  created_at: Date;
  assessment_count: number;
  completed_assessment_count: number;
  last_submitted_at: Date | null;
  subscription_status: EffectiveSubscriptionStatus;
  plan_code: string | null;
  starts_at: Date | null;
  expires_at: Date | null;
  total_count: number;
}

interface AuditRow {
  id: string;
  admin_email: string;
  target_user_id: string | null;
  action: string;
  previous_status: string | null;
  new_status: string | null;
  previous_expires_at: Date | null;
  new_expires_at: Date | null;
  reason: string;
  created_at: Date;
}

export interface AdminPrincipal {
  id: string;
  email: string;
  role: AdminRole;
}

export interface UpdateSubscriptionInput {
  status: EffectiveSubscriptionStatus;
  startsAt?: Date;
  expiresAt?: Date;
  reason: string;
}

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const isoOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString();

export class AdminService {
  constructor(
    private readonly pool: Pool,
    private readonly settings: AppConfig,
  ) {}

  async bootstrap(email: string | undefined, password: string | undefined) {
    if (!email || !password) return;

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await this.pool.query<AdminRow>(
      'SELECT * FROM admin_users WHERE email = $1',
      [normalizedEmail],
    );

    if (existing.rows[0]) {
      if (
        !existing.rows[0].is_active ||
        !verifyPassword(password, existing.rows[0].password_hash)
      ) {
        await this.pool.query(
          `
            UPDATE admin_users
            SET password_hash = $1, is_active = true
            WHERE id = $2
          `,
          [hashPassword(password), existing.rows[0].id],
        );
      }
      return;
    }

    await this.pool.query(
      `
        INSERT INTO admin_users (email, password_hash, role)
        VALUES ($1, $2, 'SUPER_ADMIN')
        ON CONFLICT (email) DO NOTHING
      `,
      [normalizedEmail, hashPassword(password)],
    );
  }

  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const result = await this.pool.query<AdminRow>(
      `
        SELECT id, email, password_hash, role, is_active
        FROM admin_users
        WHERE email = $1
      `,
      [normalizedEmail],
    );
    const admin = result.rows[0];

    if (!admin || !admin.is_active || !verifyPassword(password, admin.password_hash)) {
      throw new AppError(
        401,
        'INVALID_ADMIN_CREDENTIALS',
        '管理员邮箱或密码不正确。',
      );
    }

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Date.now() + this.settings.adminSessionTtlHours * 60 * 60 * 1000,
    );
    await this.pool.query(
      `
        INSERT INTO admin_sessions (admin_user_id, token_hash, expires_at)
        VALUES ($1, $2, $3)
      `,
      [admin.id, hashToken(token), expiresAt],
    );
    await this.pool.query(
      'UPDATE admin_users SET last_login_at = now() WHERE id = $1',
      [admin.id],
    );

    return {
      token,
      expiresAt,
      admin: {
        id: admin.id,
        email: admin.email,
        role: admin.role,
      } satisfies AdminPrincipal,
    };
  }

  async findSession(token: string | undefined): Promise<AdminPrincipal | null> {
    if (!token) return null;

    const result = await this.pool.query<AdminSessionRow>(
      `
        SELECT s.id, s.admin_user_id, a.email, a.role
        FROM admin_sessions s
        JOIN admin_users a ON a.id = s.admin_user_id
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > now()
          AND a.is_active = true
      `,
      [hashToken(token)],
    );
    const row = result.rows[0];
    if (!row) return null;

    await this.pool.query(
      `
        UPDATE admin_sessions
        SET last_seen_at = now()
        WHERE id = $1
          AND last_seen_at < now() - interval '5 minutes'
      `,
      [row.id],
    );

    return {
      id: row.admin_user_id,
      email: row.email,
      role: row.role,
    };
  }

  async logout(token: string | undefined) {
    if (!token) return;
    await this.pool.query(
      `
        UPDATE admin_sessions
        SET revoked_at = now()
        WHERE token_hash = $1 AND revoked_at IS NULL
      `,
      [hashToken(token)],
    );
  }

  async listUsers(input: {
    query: string;
    status: EffectiveSubscriptionStatus | 'ALL';
    page: number;
    pageSize: number;
  }) {
    const offset = (input.page - 1) * input.pageSize;
    const [users, summary] = await Promise.all([
      this.pool.query<UserListRow>(
        `
          WITH user_rows AS (
            SELECT
              u.id,
              u.user_type,
              u.created_at,
              COUNT(a.id)::int AS assessment_count,
              COUNT(a.id) FILTER (WHERE a.status = 'COMPLETED')::int
                AS completed_assessment_count,
              MAX(a.submitted_at) AS last_submitted_at,
              CASE
                WHEN s.status = 'ACTIVE'
                  AND s.starts_at <= now()
                  AND s.expires_at > now()
                  THEN 'ACTIVE'
                WHEN s.status = 'ACTIVE' AND s.expires_at <= now()
                  THEN 'EXPIRED'
                ELSE COALESCE(s.status::text, 'INACTIVE')
              END AS subscription_status,
              s.plan_code,
              s.starts_at,
              s.expires_at
            FROM users u
            LEFT JOIN subscriptions s ON s.user_id = u.id
            LEFT JOIN assessments a ON a.user_id = u.id
            GROUP BY u.id, s.id, s.status, s.plan_code, s.starts_at, s.expires_at
          )
          SELECT user_rows.*, COUNT(*) OVER()::int AS total_count
          FROM user_rows
          WHERE ($1 = '' OR id::text ILIKE '%' || $1 || '%')
            AND ($2 = 'ALL' OR subscription_status = $2)
          ORDER BY created_at DESC
          LIMIT $3 OFFSET $4
        `,
        [input.query.trim(), input.status, input.pageSize, offset],
      ),
      this.pool.query<{
        total_users: number;
        active_members: number;
        completed_assessments: number;
      }>(
        `
          SELECT
            (SELECT COUNT(*)::int FROM users) AS total_users,
            (
              SELECT COUNT(*)::int
              FROM subscriptions
              WHERE status = 'ACTIVE'
                AND starts_at <= now()
                AND expires_at > now()
            ) AS active_members,
            (
              SELECT COUNT(*)::int
              FROM assessments
              WHERE status = 'COMPLETED'
            ) AS completed_assessments
        `,
      ),
    ]);

    return {
      users: users.rows.map((row) => ({
        id: row.id,
        userType: row.user_type,
        createdAt: new Date(row.created_at).toISOString(),
        assessmentCount: row.assessment_count,
        completedAssessmentCount: row.completed_assessment_count,
        lastSubmittedAt: isoOrNull(row.last_submitted_at),
        subscription: {
          status: row.subscription_status,
          planCode: row.plan_code,
          startsAt: isoOrNull(row.starts_at),
          expiresAt: isoOrNull(row.expires_at),
        },
      })),
      pagination: {
        page: input.page,
        pageSize: input.pageSize,
        total: users.rows[0]?.total_count ?? 0,
      },
      summary: summary.rows[0] ?? {
        total_users: 0,
        active_members: 0,
        completed_assessments: 0,
      },
    };
  }

  async updateSubscription(
    admin: AdminPrincipal,
    userId: string,
    input: UpdateSubscriptionInput,
  ) {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await this.lockUser(client, userId);
      const previousQuery = await client.query<SubscriptionRow>(
        `
          SELECT id, user_id, status, plan_code, starts_at, expires_at, updated_at
          FROM subscriptions
          WHERE user_id = $1
          FOR UPDATE
        `,
        [userId],
      );
      const previous = previousQuery.rows[0] ?? null;
      const now = new Date();
      let startsAt: Date | null;
      let expiresAt: Date | null;

      if (input.status === 'ACTIVE') {
        startsAt = input.startsAt ?? now;
        expiresAt = input.expiresAt ?? null;
        if (!expiresAt) {
          throw new AppError(
            400,
            'EXPIRES_AT_REQUIRED',
            '开通会员时必须设置到期时间。',
          );
        }
        if (expiresAt.getTime() <= startsAt.getTime()) {
          throw new AppError(
            400,
            'INVALID_SUBSCRIPTION_PERIOD',
            '会员到期时间必须晚于开始时间。',
          );
        }
      } else if (input.status === 'INACTIVE') {
        startsAt = null;
        expiresAt = null;
      } else {
        startsAt = previous?.starts_at ?? null;
        expiresAt = now;
      }

      const planCode = 'FULL_REPORT';
      const updated = await client.query<SubscriptionRow>(
        `
          INSERT INTO subscriptions (
            user_id, status, plan_code, starts_at, expires_at
          )
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (user_id) DO UPDATE
          SET status = EXCLUDED.status,
              plan_code = EXCLUDED.plan_code,
              starts_at = EXCLUDED.starts_at,
              expires_at = EXCLUDED.expires_at
          RETURNING id, user_id, status, plan_code, starts_at, expires_at, updated_at
        `,
        [userId, input.status, planCode, startsAt, expiresAt],
      );
      const subscription = updated.rows[0]!;

      await client.query(
        `
          INSERT INTO admin_audit_logs (
            admin_user_id, target_user_id, action,
            previous_status, new_status,
            previous_plan_code, new_plan_code,
            previous_starts_at, previous_expires_at,
            new_starts_at, new_expires_at, reason
          )
          VALUES (
            $1, $2, 'UPDATE_SUBSCRIPTION',
            $3, $4, $5, $6, $7, $8, $9, $10, $11
          )
        `,
        [
          admin.id,
          userId,
          previous?.status ?? null,
          subscription.status,
          previous?.plan_code ?? null,
          subscription.plan_code,
          previous?.starts_at ?? null,
          previous?.expires_at ?? null,
          subscription.starts_at,
          subscription.expires_at,
          input.reason.trim(),
        ],
      );
      await client.query('COMMIT');

      return {
        userId,
        subscription: {
          status: subscription.status,
          planCode: subscription.plan_code,
          startsAt: isoOrNull(subscription.starts_at),
          expiresAt: isoOrNull(subscription.expires_at),
          updatedAt: new Date(subscription.updated_at).toISOString(),
        },
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listAuditLogs(limit: number) {
    const result = await this.pool.query<AuditRow>(
      `
        SELECT
          l.id, a.email AS admin_email, l.target_user_id, l.action,
          l.previous_status, l.new_status,
          l.previous_expires_at, l.new_expires_at,
          l.reason, l.created_at
        FROM admin_audit_logs l
        JOIN admin_users a ON a.id = l.admin_user_id
        ORDER BY l.created_at DESC
        LIMIT $1
      `,
      [limit],
    );

    return result.rows.map((row) => ({
      id: row.id,
      adminEmail: row.admin_email,
      targetUserId: row.target_user_id,
      action: row.action,
      previousStatus: row.previous_status,
      newStatus: row.new_status,
      previousExpiresAt: isoOrNull(row.previous_expires_at),
      newExpiresAt: isoOrNull(row.new_expires_at),
      reason: row.reason,
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  private async lockUser(client: PoolClient, userId: string) {
    const result = await client.query<{ id: string }>(
      'SELECT id FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    if (!result.rows[0]) throw notFound('用户');
  }
}

export type { SubscriptionRow };
