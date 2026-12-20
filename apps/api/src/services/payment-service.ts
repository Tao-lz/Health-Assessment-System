import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { AppConfig } from '../config.js';
import { conflict, forbidden, notFound } from '../lib/errors.js';

const PLANS = {
  FULL_REPORT: {
    priceMinor: 1990,
    currency: 'CNY',
  },
} as const;

interface PaymentRow {
  id: string;
  plan_code: string;
  amount_minor: number;
  currency: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  paid_at: Date | null;
}

export class PaymentService {
  constructor(
    private readonly pool: Pool,
    private readonly settings: AppConfig,
  ) {}

  async confirmMockPayment(
    userId: string,
    assessmentId: string,
    planCode: string,
    idempotencyKey: string,
  ) {
    if (!this.settings.enableMockPay) {
      throw forbidden('当前环境未启用模拟支付。');
    }

    const plan = PLANS[planCode as keyof typeof PLANS];
    if (!plan) {
      throw conflict('INVALID_PLAN', '所选套餐不存在。');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const assessment = await client.query<{ status: string }>(
        `
          SELECT status
          FROM assessments
          WHERE id = $1 AND user_id = $2
          FOR UPDATE
        `,
        [assessmentId, userId],
      );
      if (!assessment.rows[0]) throw notFound('测评');
      if (assessment.rows[0].status !== 'COMPLETED') {
        throw conflict('ASSESSMENT_NOT_COMPLETED', '完成测评后才能解锁完整报告。');
      }

      const existing = await client.query<PaymentRow>(
        `
          SELECT id, plan_code, amount_minor, currency, status, paid_at
          FROM payments
          WHERE user_id = $1 AND idempotency_key = $2
        `,
        [userId, idempotencyKey],
      );

      let payment = existing.rows[0];
      if (!payment) {
        const inserted = await client.query<PaymentRow>(
          `
            INSERT INTO payments (
              user_id, assessment_id, plan_code, amount_minor, currency,
              status, provider, provider_transaction_id, idempotency_key, paid_at
            )
            VALUES ($1, $2, $3, $4, $5, 'SUCCEEDED', 'MOCK', $6, $7, now())
            RETURNING id, plan_code, amount_minor, currency, status, paid_at
          `,
          [
            userId,
            assessmentId,
            planCode,
            plan.priceMinor,
            plan.currency,
            `mock_${randomUUID()}`,
            idempotencyKey,
          ],
        );
        payment = inserted.rows[0]!;
      }

      const startsAt = new Date();
      const expiresAt = new Date(
        startsAt.getTime() +
          this.settings.mockSubscriptionDays * 24 * 60 * 60 * 1000,
      );
      await client.query(
        `
          INSERT INTO subscriptions (
            user_id, status, plan_code, starts_at, expires_at
          )
          VALUES ($1, 'ACTIVE', $2, $3, $4)
          ON CONFLICT (user_id) DO UPDATE
          SET status = 'ACTIVE',
              plan_code = EXCLUDED.plan_code,
              starts_at = EXCLUDED.starts_at,
              expires_at = EXCLUDED.expires_at
        `,
        [userId, planCode, startsAt, expiresAt],
      );

      await client.query('COMMIT');
      return {
        payment: {
          id: payment.id,
          status: payment.status,
          amountMinor: payment.amount_minor,
          currency: payment.currency.trim(),
          paidAt: payment.paid_at?.toISOString() ?? null,
        },
        subscription: {
          status: 'ACTIVE' as const,
          planCode,
          startsAt: startsAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
        },
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
