# 衡光健康测评

一个可测试、可部署的健康测评网站。前端使用 Vue 3 + TypeScript，后端使用 Node.js + Fastify + TypeScript，数据持久化到 PostgreSQL。

## 已实现能力

- 游客 Session 与 HttpOnly Cookie，不要求在请求中传递用户 ID
- 7 步测评：目标、身体数据、运动结构、睡眠与压力、饮食结构、健康安全边界、确认提交
- 服务端 `revision` 乐观锁与关闭页面后的进度恢复
- 服务端 BMI、基础代谢、日常消耗、建议摄入区间和目标日期计算
- 活动、营养、恢复、体重四维评分与最多 8 条按优先级排序的行动建议
- 孕期、慢性病、进食障碍史、用药和近期手术等健康安全边界保护
- 结果与算法版本、输入快照持久化
- 非会员仅返回 BMI 预览，精确摄入量、目标日期和预测曲线不会下发
- 模拟支付 `/api/v1/pay`，幂等写入支付记录并激活会员
- 解锁前支付确认弹窗，只有再次确认支付后才会调用支付接口
- 会员与免费用户共用结果接口，由服务端权限策略选择响应字段
- 独立管理员账号、Session Cookie、登录限流和操作审计日志
- `/admin` 会员管理页面，可搜索用户并开通、取消、过期会员
- 响应式首页、四步测评页、预览结果页、图表完整报告页
- Fastify 集成测试与 Playwright 浏览器全流程测试

## 本地开发

环境要求：Node.js 22+、PostgreSQL 16+。也可以只启动 Docker 中的数据库：

```powershell
Copy-Item .env.example .env
docker compose up -d db
npm install
npm run db:migrate
npm run dev
```

开发地址：

- Web：`http://localhost:5173`
- API：`http://localhost:3000/api/v1/health`
- 会员管理后台：`http://localhost:5173/admin`

默认 `.env` 与 `docker-compose.yml` 的数据库账号一致。生产环境必须替换数据库密码。

首次启动后，API 会根据 `ADMIN_EMAIL` 和 `ADMIN_PASSWORD` 创建或同步管理员账号。仓库默认值只用于本机演示：

```text
邮箱：admin@heng.local
密码：change-this-admin-password
```

生产环境必须通过环境变量替换这组账号，且不要把真实密码提交到仓库。

## 测试

```powershell
npm run typecheck
npm test
npm run build
```

集成测试需要已迁移的测试数据库：

```powershell
$env:DATABASE_URL="postgres://health:health@localhost:5432/health_test"
npm run db:migrate
npm run test:integration
```

浏览器测试会自动启动一次性的 API 和 Vite 开发服务。它使用本机 Chrome，不需要额外下载 Playwright 浏览器：

```powershell
$env:DATABASE_URL="postgres://health:health@localhost:5432/health_test"
npm run test:e2e
```

完整检查：

```powershell
npm run check
```

## 接口

所有业务接口位于 `/api/v1`。除健康检查与创建游客会话外，均要求有效 Session Cookie。

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/health` | 数据库联通与 API 健康检查 |
| `POST` | `/sessions/guest` | 创建或取得游客会话 |
| `GET` | `/assessments/current` | 恢复当前草稿 |
| `POST` | `/assessments` | 幂等创建或取得草稿 |
| `GET` | `/assessments/:id` | 取得本人测评 |
| `PUT` | `/assessments/:id/steps/profile` | 保存性别和目标 |
| `PUT` | `/assessments/:id/steps/body` | 保存身体数据 |
| `PUT` | `/assessments/:id/steps/activity` | 保存运动频率 |
| `POST` | `/assessments/:id/submit` | 提交并生成完整结果 |
| `GET` | `/assessments/:id/result` | 按会员权限返回预览或完整结果 |
| `POST` | `/pay` | 模拟支付并激活会员，要求 `Idempotency-Key` |
| `POST` | `/payments/mock/confirm` | `/pay` 的兼容别名 |
| `POST` | `/admin/auth/login` | 管理员登录，设置独立的管理员 Cookie |
| `GET` | `/admin/auth/me` | 获取当前管理员身份 |
| `POST` | `/admin/auth/logout` | 撤销当前管理员 Session |
| `GET` | `/admin/users` | 分页搜索用户并查看会员有效状态 |
| `PATCH` | `/admin/users/:userId/subscription` | 人工调整会员状态和有效期 |
| `GET` | `/admin/audit-logs` | 查看最近会员调整审计记录 |

分步保存和提交请求都带 `expectedRevision`。版本不一致返回 `409 REVISION_CONFLICT`，以阻止旧页面覆盖新数据。

管理员接口不使用普通用户 Cookie。管理员登录后使用独立的 `health_admin_session` HttpOnly Cookie，路径限定为 `/api/v1/admin`，采用 `SameSite=Strict`，并在每次请求时查询服务端 Session。人工修改会员不需要生成模拟支付记录，但必须填写原因，服务端会在同一事务中写入 `admin_audit_logs`。

## Docker 部署

```powershell
$env:POSTGRES_PASSWORD="replace-with-a-long-random-password"
$env:PUBLIC_APP_URL="https://health.example.com"
$env:COOKIE_SECURE="true"
$env:ENABLE_MOCK_PAY="false"
docker compose up -d --build
```

启动结构：

```text
Internet / HTTPS termination
          │
        web (Nginx)
       /           \
  Vue assets     /api proxy
                     │
                 api (Fastify)
                     │
                db (PostgreSQL)
```

本地预览可以直接执行 `docker compose up --build`，然后访问 `http://localhost:8080`。该模式默认启用模拟支付并使用 HTTP Cookie。

正式上线时至少需要完成以下事项：

1. 由云负载均衡或 Nginx 终止 HTTPS，设置 `COOKIE_SECURE=true`，并将 `PUBLIC_APP_URL` 设为正式 HTTPS 域名。
2. 设置高强度 `POSTGRES_PASSWORD`，数据库端口只对内部网络开放。
3. 设置高强度的 `ADMIN_PASSWORD`，限制 `/admin` 的访问范围，并为管理员启用额外的身份验证措施。
4. 设置 `ENABLE_MOCK_PAY=false`，接入真实支付平台的签名回调；会员激活应由服务端验签后的支付事件触发。
5. 使用平台 Secret 管理数据库、管理员和支付密钥，定期备份 PostgreSQL 数据卷。
6. 配置日志采集、`/api/v1/health` 监控、数据库告警和自动重启策略。
7. 在正式域名上再次执行浏览器测试，并完成隐私政策、服务条款和健康免责声明审核。

## 目录

```text
apps/api/                 Fastify API、领域算法、服务层和集成测试
apps/web/                 Vue 3 应用、Pinia 状态与响应式样式
database/migrations/      PostgreSQL SQL 迁移
scripts/migrate.mjs       顺序迁移执行器
e2e/                      Playwright 全流程测试
docker-compose.yml        本地与单机部署编排
```

当前模拟支付入口只适合演示和验收。健康结果用于一般健康信息估算，不构成医疗诊断、治疗或营养处方。
