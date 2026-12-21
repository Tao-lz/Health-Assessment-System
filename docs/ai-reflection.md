# AI 使用复盘

## 1. AI 在本项目中的角色

AI 在本项目中不是只根据一句需求生成孤立代码，而是参与“约束分析 → 数据建模 → 接口契约 → 实现 → 测试 → 发现问题 → 修正”的完整过程。

### 类型定义与接口契约

AI 先帮助梳理领域类型：

- `HealthInput` 和 `HealthResult`；
- 7 步问卷输入枚举和数组；
- 数据库行类型与 API View DTO；
- 预览结果与完整结果的不同响应边界；
- 管理员、支付和审计记录类型。

前后端围绕同一份字段约定实现，避免先写页面再猜测接口。

### 数据库建模和迁移

AI 没有直接修改数据库，而是生成 4 个顺序迁移：

1. 核心用户、测评、结果、订阅和支付；
2. 管理员、管理员 Session 和审计日志；
3. 多维健康问题及数据库边界约束；
4. 计划经验和次要改善目标。

迁移执行器按文件名顺序执行并记录 `schema_migrations`，可以安全重复运行。

### Mock 数据和验收数据

AI 编写 `scripts/create-acceptance-sessions.mjs`，自动：

- 创建两个独立游客 Session；
- 完成全部 7 步测评；
- 提交并生成结果；
- 保留一个非会员账号；
- 让第二个账号调用 `/pay`；
- 输出 Session Cookie、用户 ID、测评 ID 和报告 URL。

这些测试数据覆盖了完整业务链，而不是直接向数据库插入伪造结果。

### 复杂逻辑

AI 协助实现：

- BMI、Mifflin-St Jeor 基础代谢和 TDEE；
- 目标日期与预测曲线；
- 活动、营养、恢复和体重四维评分；
- 最多 8 条优先级建议；
- 医疗安全标记触发的预测拦截；
- 目标方向和 BMI 不合理时的边界提醒。

算法保持为无副作用的纯函数，并用算法版本和输入快照持久化。

### 测试与边界场景

AI 生成的测试并非只覆盖正常流程，还包括：

- 算法上下边界、缺失值、`NaN`、无限值、越界和字符串注入；
- 步进保存、刷新恢复、乱序步骤和提前提交；
- 旧版本重复请求与并发写入；
- 非会员响应字段白名单；
- 支付幂等和支付前后权限切换；
- 管理员越权、人工会员调整和审计日志；
- Vercel Function 原始路径与 rewrite 路径；
- Playwright 完整浏览器流程。

## 2. 被否决和修正的 AI 方案

### 否决案例一：非会员结果先返回完整数据再置空

最初的一个实现倾向是让预览和完整结果共用结构，对非会员返回：

```json
{
  "forecastCurve": null,
  "recommendedIntake": null,
  "bmrKcal": null
}
```

这个方案被否决。

原因是题目要求“非会员拿不到被保护字段”。即使值被替换为 `null`，响应结构仍然暴露完整报告包含哪些维度，也让后续代码容易误把“置空”当成唯一防护。

最终采用显式字段白名单：

```text
非会员只返回：
bmi
bmiCategory
goal
warnings
paywall
```

摄入量、BMR、TDEE、目标日期、预测曲线、四维评分和建议字段完全不出现在非会员响应体中。

同时增加两层测试：

- 对象键集合必须严格等于白名单；
- 原始响应体不得包含任何受保护字段名。

这比只在序列化后删除字段更安全，也更容易在评审时证明权限边界。

### 否决案例二：在 Vercel 冷启动时自动执行迁移

AI 曾建议把 `npm run db:migrate` 放进 Vercel Function 启动逻辑。

该方案被否决，因为 Serverless 可以同时创建多个实例。冷启动时并发执行 DDL 会造成迁移竞争、锁等待和不可预测失败。

最终方案是：

- 数据库迁移在部署前单独执行；
- 运行时使用连接池地址；
- 迁移可使用独立的直连地址 `MIGRATION_DATABASE_URL`；
- Function 只检查数据库连接，不修改 Schema。

### 否决案例三：仅在浏览器中判断会员并隐藏内容

前端隐藏不具备安全意义，而且原始接口仍然可能被直接调用。因此会员状态始终由服务端查询并判断，前端“当前账号”区域只是展示服务端返回的状态。

## 3. AI 方案经过测试后被迫修正的问题

以下问题不是靠主观检查发现，而是由真实测试或运行暴露：

### PostgreSQL 枚举数组解析

测试“身体数据完成进度”时发现 PostgreSQL 自定义枚举数组返回为字符串 `{}`，领域层 `.length` 把它误判为已完成健康步骤。

最终增加 `healthFlagsFor` 和 `focusAreasFor` 归一化函数，并继续保留数据库枚举。

### Windows + Node 26 的 tsx watch

开发进程存在但 API 不监听，Vite 持续报 `ECONNREFUSED 127.0.0.1:3000`。测试确认 `tsx watch` 在该环境下没有执行服务端程序。

最终改为 Node 原生 watch 加 tsx loader，并在开发启动前等待数据库、自动执行幂等迁移。

### 测试与正式 Docker 项目互相影响

测试 Compose 最初与正式 Compose 共用项目名，清理测试环境时误停正式容器。

修正为独立 `-p health-assessment-test` 项目名，并验证测试结束后正式容器仍为 healthy。

### 生产环境省略 Vite 开发依赖

Vercel 曾因 `NODE_ENV=production` 跳过开发依赖，出现 `vue-tsc: command not found`。

最终把 Vercel 安装命令显式设置为 `npm ci --include=dev`，生产运行仍保持 `NODE_ENV=production`。

### Vercel catch-all Function 未暴露

部署后 `/api/v1/health` 返回平台 404。检查确认普通 Vercel Node Function 没有把 `api/[...path].ts` 暴露为预期路由。

最终改用明确的 `api/index.ts` 共享入口，通过 rewrite 传递原始路径，并增加集成测试覆盖：

```text
/api/v1/health
/api/index?rewritePath=v1/health
```

## 4. AI 不应该替代的人工决策

以下内容不能交给 AI 直接决定：

- 真实医疗诊断或治疗建议；
- 真实支付平台的商户签名和生产密钥；
- 生产数据库密码、管理员密码；
- 是否以个人或企业主体进行备案；
- 上线前对健康安全边界的专业审核。

AI 可以提出方案和测试，但最终需要代码约束、自动化测试和人工确认共同验证。

## 5. 相关证据

- 领域算法：[health-calculator.ts](../apps/api/src/domain/health-calculator.ts)
- 算法测试：[health-calculator.test.ts](../apps/api/src/domain/health-calculator.test.ts)
- API 与并发测试：[api.integration.test.ts](../apps/api/test/api.integration.test.ts)
- Vercel Function 测试：[vercel-handler.integration.test.ts](../apps/api/test/vercel-handler.integration.test.ts)
- 浏览器测试：[assessment-flow.spec.ts](../e2e/assessment-flow.spec.ts)
- 验收数据生成：[create-acceptance-sessions.mjs](../scripts/create-acceptance-sessions.mjs)
- CI：[ci.yml](../.github/workflows/ci.yml)
