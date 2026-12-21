# 衡光健康测评

[![Quality Gate](https://github.com/Tao-lz/Health-Assessment-System/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Tao-lz/Health-Assessment-System/actions/workflows/ci.yml)

一个可测试、可部署的健康测评网站。前端使用 Vue 3 + TypeScript，后端使用 Node.js + Fastify + TypeScript，数据持久化到 PostgreSQL。

线上验收地址：https://healthassessmentsystem.vercel.app

交付文档：

- [数据库 Schema 与 ER 图](docs/database-schema.md)
- [AI 使用复盘与方案否决记录](docs/ai-reflection.md)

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
- 网站顶部“当前账号”区域，实时显示用户 UUID、账号类型、会员状态和到期时间
- 独立管理员账号、Session Cookie、登录限流和操作审计日志
- `/admin` 会员管理页面，可搜索用户并开通、取消、过期会员
- 响应式首页、7 步测评页、预览结果页、四维评分与图表完整报告页
- Vitest 算法与集成测试、Playwright 浏览器全流程测试、GitHub Actions 质量门禁

## 本地开发

环境要求：Node.js 22+、PostgreSQL 16+。也可以只启动 Docker 中的数据库：

```powershell
Copy-Item .env.example .env
docker compose up -d db
npm install
npm run dev
```

`npm run dev` 会先等待 PostgreSQL 可连接，自动执行幂等数据库迁移，然后同时启动 API 和 Vue。这样可以避免数据库尚未就绪时 API 先退出，而 Vite 一直报 `ECONNREFUSED 127.0.0.1:3000`。

开发地址：

- Web：`http://localhost:5173`
- API：`http://localhost:3000/api/v1/health`
- 会员管理后台：`http://localhost:5173/admin`

默认 `.env` 与 `docker-compose.yml` 的数据库账号一致。生产环境必须替换数据库密码。

首次启动后，API 会根据 `ADMIN_EMAIL` 和 `ADMIN_PASSWORD` 创建或同步管理员账号。仓库默认值只用于本机演示：

```text
邮箱：admin@heng.local
密码：123456
```

生产环境必须通过环境变量替换这组账号，且不要把真实密码提交到仓库。

## 测试

测试采用 Vitest 与 Playwright：

- Vitest：健康评估算法单元测试、Fastify API 集成测试
- Playwright：真实 Chrome/Chromium 浏览器端到端测试
- PostgreSQL 16：所有集成测试均运行在真实数据库约束和事务之上

### 一键运行

本机安装 Docker 后，在项目根目录执行：

```powershell
npm test
```

该命令会自动完成：

1. 在独立项目名下启动临时 PostgreSQL 测试容器；
2. 运行全部算法单元测试；
3. 执行数据库迁移；
4. 运行 API 集成测试；
5. 自动启动 API 与 Vite，运行 Playwright 全流程测试；
6. 无论成功或失败，都清理临时测试容器。

CI 环境如果已经提供 `TEST_DATABASE_URL`，脚本会直接使用外部测试数据库，不再启动 Docker。

### 分项与快速检查

无需数据库的快速检查：

```powershell
npm run check
```

单独运行：

```powershell
npm run test:unit
npm run test:integration
npm run test:e2e
```

`test:integration` 和 `test:e2e` 需要可用的 `DATABASE_URL` 或 `TEST_DATABASE_URL`。单独运行前需要执行 `npm run db:migrate`。

### 已覆盖场景

| 范围 | 自动化覆盖 | 为什么覆盖 |
| --- | --- | --- |
| 健康评估算法 | 正常计算、保持模式、低 BMI 减重、方向不一致、不合理目标体重、医疗安全标记、上下边界值、缺失字段、非数字、`NaN`、无限值、越界、字符串注入、重复或冲突多选 | 核心计算同时影响健康建议和付费报告，必须在领域层和 API 层都能拒绝坏数据 |
| 数据校验 | 年龄、身高、体重、目标体重、运动天数、睡眠、压力、含糖饮料、枚举值、未知字段、非法步骤路径 | 防止越界数据、类型混淆、批量赋值和数据库注入进入业务逻辑 |
| 持久化与恢复 | 分步保存、刷新后恢复、乱序步骤、旧版本重复请求、同值覆盖、未完成提前提交、重复提交 | 用户经常中断和返回，状态机必须保持唯一草稿和一致进度，不能因重试生成多份数据 |
| 并发更新 | 两个请求使用相同 `expectedRevision` 同时写入，只允许一个成功，另一个返回 `409` | 确保乐观锁来自数据库行锁和事务，不依赖前端单线程假设 |
| 鉴权差异化 | 非会员结果只包含 `bmi`、`bmiCategory`、`goal`、`warnings`；报文和对象均不包含摄入量、BMR、TDEE、目标日期、曲线、四维评分及建议字段 | 不能先返回完整数据再由前端遮挡，测试直接验证响应字段白名单 |
| 会员状态与支付 | 模拟支付、重复幂等键、支付后从 `PREVIEW` 变为 `FULL`、管理员取消后恢复 `PREVIEW`、人工恢复后再次完整返回 | 会员状态决定收费内容的可见性和权限变化的实时一致性 |
| 管理员权限 | 普通用户访问后台返回 `401`，管理员登录、搜索用户、人工调整会员、审计日志写入和退出撤销 | 后台可以授予内容权限，属于高风险入口，必须使用独立会话并留下审计记录 |
| 浏览器端到端 | 首页、7 步填写、刷新恢复、支付弹窗取消/确认、完整报告、刷新保持会员、管理员登录并取消会员 | 验证前端、Nginx/Vite、API、Cookie、数据库和权限策略在同一真实流程中协同工作 |

### 暂时没有覆盖

| 未覆盖项 | 原因 |
| --- | --- |
| 微信、支付宝或 Stripe 真实回调验签、退款、拒付 | 当前产品明确使用模拟支付，没有真实商户密钥；上线接入后应增加签名、重放、金额不一致、退款和订阅过期回调测试 |
| 多实例、高并发负载和容量测试 | 当前已测单条测评的并发写入，但项目尚无明确 QPS、延迟和数据规模目标；确定部署规格后应使用 k6 等工具压测 |
| Firefox、Safari 全流程 | 当前 CI 只运行 Chromium/Chrome 控制成本；正式发布前可增加 WebKit/Firefox 项目并覆盖移动设备模拟 |
| 医学有效性研究 | 当前算法是一般健康信息估算，不是医疗器械或临床诊断；需要医学、法律和真实人群研究后才能验证临床有效性 |
| 云厂商生产环境冒烟测试 | 尚未绑定具体云账号和域名；Docker 生产编排已在本机验证，公网发布后应增加部署后健康检查和关键流程冒烟测试 |

这些测试按风险选择：优先覆盖健康算法边界、状态一致性、并发、权限隔离和支付状态，因为这些位置的错误会直接影响用户数据、收费内容或健康安全边界。

### 持续集成

GitHub Actions 工作流位于 [`.github/workflows/ci.yml`](.github/workflows/ci.yml)。在推送至 `main` 或创建 Pull Request 时自动执行：

1. Node.js 22 依赖安装；
2. PostgreSQL 16 测试服务；
3. TypeScript 与 Vue 类型检查；
4. Vitest 单元测试；
5. 生产构建；
6. Vitest 集成测试与 Playwright 端到端测试；
7. npm 高危依赖审计。

工作流运行结果会显示在仓库顶部的 Quality Gate 徽章中。

## 接口

所有业务接口位于 `/api/v1`。除健康检查与创建游客会话外，均要求有效 Session Cookie。

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/health` | 数据库联通与 API 健康检查 |
| `POST` | `/sessions/guest` | 创建或取得游客会话 |
| `GET` | `/me/membership` | 获取当前浏览器用户的实时会员状态与有效期 |
| `GET` | `/assessments/current` | 恢复当前草稿 |
| `POST` | `/assessments` | 幂等创建或取得草稿 |
| `GET` | `/assessments/:id` | 取得本人测评 |
| `PUT` | `/assessments/:id/steps/profile` | 保存性别、目标、计划经验和次要改善重点 |
| `PUT` | `/assessments/:id/steps/body` | 保存身体数据 |
| `PUT` | `/assessments/:id/steps/activity` | 保存有氧、力量和步数 |
| `PUT` | `/assessments/:id/steps/lifestyle` | 保存睡眠、压力、精力与烟酒 |
| `PUT` | `/assessments/:id/steps/nutrition` | 保存饮食结构 |
| `PUT` | `/assessments/:id/steps/health` | 保存健康安全标记 |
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

## Vercel 全栈部署

仓库已包含 Vercel 原生模式，不需要 Docker Compose 或自购服务器：

- `vercel.json` 构建 `apps/web/dist`；
- `api/index.ts` 配合 Vercel rewrite，把 `/api/*` 交给同一个 Fastify 应用；
- Vercel 提供 HTTPS 和 `*.vercel.app` 域名；
- PostgreSQL 使用 Neon、Supabase 等外部托管数据库。

### 1. 创建外部 PostgreSQL

创建数据库后复制连接地址。运行中的应用建议使用该平台的连接池地址；迁移时如果平台提供直连地址，则单独设置 `MIGRATION_DATABASE_URL`。

在本地执行一次迁移：

```powershell
$env:MIGRATION_DATABASE_URL="postgresql://user:password@host/database?sslmode=require"
npm run db:migrate
```

迁移不能在 Vercel Function 冷启动中执行，否则多个实例会重复争抢迁移事务。

### 2. 配置 Vercel 环境变量

在 Vercel 项目 Settings → Environment Variables 添加：

```env
NODE_ENV=production
DATABASE_URL=postgresql://user:password@pooled-host/database?sslmode=require
COOKIE_SECURE=true
CORS_ORIGIN=https://healthassessmentsystem.vercel.app
ADMIN_EMAIL=admin@heng.local
ADMIN_PASSWORD=换成高强度密码
ENABLE_MOCK_PAY=true
DB_POOL_MAX=2
DB_IDLE_TIMEOUT_MS=10000
DB_CONNECTION_TIMEOUT_MS=10000
```

`ENABLE_MOCK_PAY=true` 只用于当前验收。接入真实支付后必须设为 `false`。不要把 `123456` 用作公网管理员密码。

Vercel CLI 部署可以使用 `vercel env pull` 把环境变量下载到本地；不要提交含真实数据库密码的 `.env`。

### 3. 构建与部署

`vercel.json` 已配置：

```text
Install Command:   npm ci --include=dev
Build Command:     npm run build -w @health/web
Output Directory:  apps/web/dist
Function:          api/index.ts
```

推送 `main` 后 Vercel 自动构建。部署成功后先检查：

```text
https://healthassessmentsystem.vercel.app
https://healthassessmentsystem.vercel.app/api/v1/health
```

第二个地址必须返回：

```json
{"status":"ok","service":"health-assessment-api"}
```

如果只有页面能打开而 `/api/v1/health` 返回 404，说明 Function 没有进入构建产物；如果返回 503，则优先检查 `DATABASE_URL`、数据库是否休眠以及迁移是否执行。

### 4. 生成验收 Session

部署后可自动创建两个完整测评账号：一个保持非会员，一个调用 `/pay` 成为会员。脚本会输出对应的 HttpOnly Session Cookie、用户 ID、测评 ID 和报告 URL：

```powershell
$env:APP_URL="https://healthassessmentsystem.vercel.app"
npm run acceptance:sessions
```

可把输出的 Session 用于交付物中的已支付测试会话，并通过以下方式比较权限：

```powershell
curl.exe "https://healthassessmentsystem.vercel.app/api/v1/assessments/<ASSESSMENT_ID>/result" `
  -H "Cookie: health_session=<UNPAID_SESSION_TOKEN>"

curl.exe "https://healthassessmentsystem.vercel.app/api/v1/assessments/<ASSESSMENT_ID>/result" `
  -H "Cookie: health_session=<PAID_SESSION_TOKEN>"
```

第一次响应应为 `PREVIEW`，第二次应为 `FULL`。重新调用支付时需带新的 `Idempotency-Key`：

```powershell
curl.exe -X POST "https://healthassessmentsystem.vercel.app/api/v1/pay" `
  -H "Content-Type: application/json" `
  -H "Cookie: health_session=<SESSION_TOKEN>" `
  -H "Idempotency-Key: acceptance-payment-001" `
  -d '{"assessmentId":"<ASSESSMENT_ID>","planCode":"FULL_REPORT"}'
```

Vercel Serverless 的内存限流只覆盖单个实例，验收可以接受；正式商业运营前应换用共享存储限流。Vercel Hobby 方案仅面向非商业项目，商业发布前应确认平台套餐条款。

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
