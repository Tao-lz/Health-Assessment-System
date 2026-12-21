# 数据库 Schema 与关系设计

线上验收地址：https://healthassessmentsystem.vercel.app

数据库使用 PostgreSQL 16，迁移文件位于 `database/migrations/`。当前 Schema 由 4 个顺序迁移组成：

1. `001_initial.sql`：用户、Session、测评、结果、订阅和支付；
2. `002_admin.sql`：管理员、管理员 Session 和审计日志；
3. `003_health_dimensions.sql`：运动、睡眠、饮食和健康安全维度；
4. `004_plan_motivation.sql`：计划经验与次要改善目标。

## 实体关系图

```mermaid
erDiagram
  USERS ||--o{ USER_SESSIONS : "拥有"
  USERS ||--o{ ASSESSMENTS : "创建"
  ASSESSMENTS ||--o| ASSESSMENT_RESULTS : "生成"
  USERS ||--o| SUBSCRIPTIONS : "持有"
  USERS ||--o{ PAYMENTS : "支付"
  ASSESSMENTS ||--o{ PAYMENTS : "解锁"
  ADMIN_USERS ||--o{ ADMIN_SESSIONS : "登录"
  ADMIN_USERS ||--o{ ADMIN_AUDIT_LOGS : "操作"
  USERS ||--o{ ADMIN_AUDIT_LOGS : "被调整"

  USERS {
    uuid id PK
    user_type user_type
    timestamptz created_at
    timestamptz updated_at
  }

  USER_SESSIONS {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz revoked_at
    timestamptz last_seen_at
  }

  ASSESSMENTS {
    uuid id PK
    uuid user_id FK
    assessment_status status
    assessment_step current_step
    sex_type sex
    health_goal goal
    smallint age_years
    numeric height_cm
    numeric weight_kg
    numeric target_weight_kg
    jsonb profile_activity_lifestyle_nutrition_health
    integer revision
    timestamptz submitted_at
  }

  ASSESSMENT_RESULTS {
    uuid id PK
    uuid assessment_id FK
    text algorithm_version
    jsonb input_snapshot
    numeric bmi
    text bmi_category
    numeric bmr_kcal
    numeric tdee_kcal
    numeric recommended_intake_min_kcal
    numeric recommended_intake_max_kcal
    numeric estimated_weekly_change_kg
    date estimated_target_date
    jsonb forecast_curve
    jsonb warnings
    jsonb dimension_scores
    jsonb recommendations
  }

  SUBSCRIPTIONS {
    uuid id PK
    uuid user_id FK
    subscription_status status
    text plan_code
    timestamptz starts_at
    timestamptz expires_at
  }

  PAYMENTS {
    uuid id PK
    uuid user_id FK
    uuid assessment_id FK
    text plan_code
    integer amount_minor
    char currency
    payment_status status
    text provider
    text provider_transaction_id UK
    text idempotency_key
    timestamptz paid_at
  }

  ADMIN_USERS {
    uuid id PK
    text email UK
    text password_hash
    admin_role role
    boolean is_active
    timestamptz last_login_at
  }

  ADMIN_SESSIONS {
    uuid id PK
    uuid admin_user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz revoked_at
  }

  ADMIN_AUDIT_LOGS {
    uuid id PK
    uuid admin_user_id FK
    uuid target_user_id FK
    text action
    subscription_status previous_status
    subscription_status new_status
    timestamptz previous_expires_at
    timestamptz new_expires_at
    text reason
    timestamptz created_at
  }
```

## 核心关系

| 关系 | 基数 | 业务含义 |
| --- | --- | --- |
| `users → user_sessions` | 一对多 | 同一用户可以拥有多个浏览器 Session |
| `users → assessments` | 一对多 | 用户可以完成多次测评，但最多只有一个活动草稿 |
| `assessments → assessment_results` | 一对一 | 一份已提交测评只生成一份不可变结果 |
| `users → subscriptions` | 一对零或一 | 当前版本每位用户只有一条当前会员记录 |
| `users → payments` | 一对多 | 保留用户全部支付流水 |
| `assessments → payments` | 一对多 | 支付记录关联触发解锁的测评 |
| `admin_users → admin_sessions` | 一对多 | 管理员独立会话，不与普通用户 Session 混用 |
| `admin_users → admin_audit_logs` | 一对多 | 保留人工调整会员的操作轨迹 |

## 关键约束和索引

### 唯一性与状态一致性

- `assessments_one_active_draft_idx` 是部分唯一索引，保证同一用户最多一份 `DRAFT`。
- `assessment_results.assessment_id` 唯一，重复提交不会生成第二份结果。
- `subscriptions.user_id` 唯一，当前模型每位用户只有一条会员状态。
- `payments(user_id, idempotency_key)` 唯一，支付重试不会重复开通。
- `payments.provider_transaction_id` 唯一，后续接真实支付时用于回调幂等。
- 管理员邮箱统一为小写，并通过数据库检查约束保证。

### 输入边界

数据库层对主要健康数值设置了 `CHECK` 约束：

- 年龄：18–100；
- 身高：100–250 cm；
- 体重和目标体重：30–350 kg；
- 每周运动、力量训练：0–7 天；
- 睡眠：3–14 小时；
- 压力：1–5；
- 每周含糖饮料：0–21 次。

API 层使用 Zod `.strict()` 拒绝未知字段和错误类型，领域算法又执行一次运行时校验，形成 API、领域和数据库三层防线。

### 并发与事务

- 分步保存使用 `revision` 乐观锁；
- 保存时通过 `SELECT ... FOR UPDATE` 锁定测评行；
- 两个并发请求使用同一版本时，只允许一个提交成功；
- 支付、会员激活和支付流水写入位于同一事务；
- 管理员人工调整会员与审计日志写入位于同一事务。

### JSONB 的使用边界

JSONB 只用于整体读取的结构化结果：

- 输入快照；
- 预测曲线；
- 四维评分；
- 优先级建议；
- 个性化警告。

需要过滤、关联、计数的用户、测评、订阅和支付字段均使用普通列和外键，不依赖 JSONB 查询。

## 有效会员判定

数据库保存原始订阅状态，API 每次请求实时计算：

```text
有效会员 = status = ACTIVE
        AND starts_at <= 当前时间
        AND expires_at > 当前时间
```

因此会员到期后无需等待定时任务，下一次结果请求就会自动降级为脱敏预览。

## 扩展方向

当前 7 步问卷使用固定列和枚举，适合固定题目的测评产品。如果未来支持动态题库或问卷版本，应增加：

```text
questionnaires
questions
question_options
assessment_answers
```

如果未来支持月付、升级、降级和多个套餐，应把当前 `subscriptions` 拆成当前权益与订阅历史，并继续保留 `payments` 作为不可变财务流水。
