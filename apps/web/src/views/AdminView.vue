<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import BrandMark from '../components/BrandMark.vue';
import { ApiError, api } from '../lib/api';
import type {
  AdminAuditLog,
  AdminPrincipal,
  AdminUser,
  EffectiveSubscriptionStatus,
} from '../types';

const checkingSession = ref(true);
const admin = ref<AdminPrincipal | null>(null);
const loginEmail = ref('admin@heng.local');
const loginPassword = ref('');
const loginLoading = ref(false);
const loginError = ref<string | null>(null);

const users = ref<AdminUser[]>([]);
const auditLogs = ref<AdminAuditLog[]>([]);
const listLoading = ref(false);
const listError = ref<string | null>(null);
const summary = reactive({
  total_users: 0,
  active_members: 0,
  completed_assessments: 0,
});
const pagination = reactive({
  page: 1,
  pageSize: 12,
  total: 0,
});
const filters = reactive({
  query: '',
  status: 'ALL',
});

const selectedUser = ref<AdminUser | null>(null);
const editStatus = ref<EffectiveSubscriptionStatus>('ACTIVE');
const expiresAtLocal = ref('');
const reason = ref('');
const savingMembership = ref(false);
const manageError = ref<string | null>(null);
const toast = ref<string | null>(null);
let toastTimer: number | undefined;

const totalPages = computed(() =>
  Math.max(1, Math.ceil(pagination.total / pagination.pageSize)),
);

const statusLabels: Record<EffectiveSubscriptionStatus, string> = {
  ACTIVE: '有效会员',
  INACTIVE: '未开通',
  EXPIRED: '已过期',
  CANCELLED: '已取消',
};

function errorMessage(cause: unknown, fallback: string) {
  return cause instanceof ApiError ? cause.message : fallback;
}

function formatDateTime(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function shortId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function toLocalInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function defaultExpiry() {
  return toLocalInput(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
}

async function loadDashboard() {
  listLoading.value = true;
  listError.value = null;
  try {
    const [userResult, auditResult] = await Promise.all([
      api.adminUsers({
        query: filters.query.trim(),
        status: filters.status,
        page: pagination.page,
        pageSize: pagination.pageSize,
      }),
      api.adminAuditLogs(12),
    ]);
    users.value = userResult.users;
    pagination.total = userResult.pagination.total;
    Object.assign(summary, userResult.summary);
    auditLogs.value = auditResult;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) {
      admin.value = null;
      return;
    }
    listError.value = errorMessage(cause, '无法载入用户数据。');
  } finally {
    listLoading.value = false;
  }
}

async function checkSession() {
  checkingSession.value = true;
  try {
    admin.value = await api.adminMe();
    await loadDashboard();
  } catch {
    admin.value = null;
  } finally {
    checkingSession.value = false;
  }
}

async function login() {
  if (loginLoading.value) return;
  loginLoading.value = true;
  loginError.value = null;
  try {
    const result = await api.adminLogin(loginEmail.value, loginPassword.value);
    admin.value = result.admin;
    loginPassword.value = '';
    pagination.page = 1;
    await loadDashboard();
  } catch (cause) {
    loginError.value = errorMessage(cause, '登录失败，请稍后重试。');
  } finally {
    loginLoading.value = false;
  }
}

async function logout() {
  try {
    await api.adminLogout();
  } finally {
    admin.value = null;
    users.value = [];
    auditLogs.value = [];
    loginPassword.value = '';
  }
}

async function applyFilters() {
  pagination.page = 1;
  await loadDashboard();
}

async function changePage(page: number) {
  if (page < 1 || page > totalPages.value || page === pagination.page) return;
  pagination.page = page;
  await loadDashboard();
}

function openMembershipEditor(user: AdminUser) {
  selectedUser.value = user;
  editStatus.value = user.subscription.status;
  expiresAtLocal.value =
    user.subscription.expiresAt &&
    new Date(user.subscription.expiresAt).getTime() > Date.now()
      ? toLocalInput(new Date(user.subscription.expiresAt))
      : defaultExpiry();
  reason.value = '';
  manageError.value = null;
}

function closeMembershipEditor() {
  if (savingMembership.value) return;
  selectedUser.value = null;
  manageError.value = null;
}

async function saveMembership() {
  if (!selectedUser.value || savingMembership.value) return;
  manageError.value = null;
  if (edgeReasonInvalid()) return;

  const active = editStatus.value === 'ACTIVE';
  if (active && !expiresAtLocal.value) {
    manageError.value = '请选择会员到期时间。';
    return;
  }

  savingMembership.value = true;
  try {
    await api.adminUpdateSubscription(selectedUser.value.id, {
      status: editStatus.value,
      reason: reason.value.trim(),
      ...(active
        ? { expiresAt: new Date(expiresAtLocal.value).toISOString() }
        : {}),
    });
    const message = `已将会员状态更新为“${statusLabels[editStatus.value]}”`;
    selectedUser.value = null;
    showToast(message);
    await loadDashboard();
  } catch (cause) {
    manageError.value = errorMessage(cause, '会员状态更新失败。');
  } finally {
    savingMembership.value = false;
  }
}

function edgeReasonInvalid() {
  if (reason.value.trim().length < 2) {
    manageError.value = '请填写至少 2 个字符的修改原因。';
    return true;
  }
  return false;
}

function showToast(message: string) {
  toast.value = message;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.value = null;
  }, 3200);
}

onMounted(checkSession);
</script>

<template>
  <div class="admin-page">
    <header class="admin-header">
      <div class="container admin-header__inner">
        <BrandMark />
        <div v-if="admin" class="admin-header__account">
          <span class="admin-role-chip">ADMIN</span>
          <div>
            <strong>{{ admin.email }}</strong>
            <small>{{ admin.role }}</small>
          </div>
          <button type="button" @click="logout">退出</button>
        </div>
        <RouterLink v-else class="result-header__home" to="/">
          返回网站
        </RouterLink>
      </div>
    </header>

    <main v-if="checkingSession" class="result-state">
      <span class="loader"></span>
      <p>正在验证管理员会话…</p>
    </main>

    <main v-else-if="!admin" class="admin-login-shell">
      <section class="admin-login-card">
        <div class="admin-login-card__mark">
          <svg viewBox="0 0 28 28" aria-hidden="true">
            <path d="M14 3 24 7v7c0 6-4.2 9.2-10 11-5.8-1.8-10-5-10-11V7l10-4Z" />
            <path d="M9.5 14.2 12.6 17l5.8-6.2" />
          </svg>
        </div>
        <span class="section-kicker">SECURE ADMIN</span>
        <h1>会员管理后台</h1>
        <p>请使用管理员账号登录。后台会话使用独立 Cookie，并在每次请求时由服务端校验。</p>

        <form class="admin-login-form" @submit.prevent="login">
          <label>
            <span>管理员邮箱</span>
            <input
              v-model.trim="loginEmail"
              type="email"
              autocomplete="username"
              required
            />
          </label>
          <label>
            <span>密码</span>
            <input
              v-model="loginPassword"
              type="password"
              autocomplete="current-password"
              minlength="12"
              required
            />
          </label>
          <p v-if="loginError" class="form-error" role="alert">{{ loginError }}</p>
          <button
            type="submit"
            class="button button--primary"
            :disabled="loginLoading"
          >
            {{ loginLoading ? '正在验证…' : '进入管理后台' }}
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 10h11M11 5l5 5-5 5" />
            </svg>
          </button>
        </form>

        <div class="admin-login-card__security">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <rect x="4" y="9" width="12" height="9" rx="2" />
            <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
          </svg>
          连续登录失败会受到频率限制，退出后服务端会立即撤销管理员会话。
        </div>
      </section>
    </main>

    <main v-else class="admin-shell">
      <div class="container">
        <div class="admin-hero">
          <div>
            <span class="section-kicker">MEMBERSHIP OPERATIONS</span>
            <h1>会员与用户管理</h1>
            <p>查看测评用户、控制完整报告权限，并为每次人工调整保留审计记录。</p>
          </div>
          <button type="button" class="button button--ghost" @click="loadDashboard">
            刷新数据
          </button>
        </div>

        <section class="admin-stats" aria-label="数据概览">
          <article>
            <span>全部用户</span>
            <strong>{{ summary.total_users }}</strong>
            <small>已建立匿名或正式会话</small>
          </article>
          <article class="admin-stat--active">
            <span>有效会员</span>
            <strong>{{ summary.active_members }}</strong>
            <small>当前可查看完整报告</small>
          </article>
          <article>
            <span>已完成测评</span>
            <strong>{{ summary.completed_assessments }}</strong>
            <small>已生成持久化结果</small>
          </article>
        </section>

        <section class="admin-panel">
          <div class="admin-panel__header">
            <div>
              <span class="section-kicker">USERS</span>
              <h2>用户列表</h2>
            </div>
            <form class="admin-filters" @submit.prevent="applyFilters">
              <label class="admin-search">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="m13.2 13.2 4 4" />
                </svg>
                <input
                  v-model="filters.query"
                  type="search"
                  placeholder="按用户 UUID 搜索"
                  aria-label="按用户 UUID 搜索"
                />
              </label>
              <select v-model="filters.status" aria-label="会员状态筛选">
                <option value="ALL">全部状态</option>
                <option value="ACTIVE">有效会员</option>
                <option value="INACTIVE">未开通</option>
                <option value="EXPIRED">已过期</option>
                <option value="CANCELLED">已取消</option>
              </select>
              <button type="submit" class="button button--ink button--small">
                查询
              </button>
            </form>
          </div>

          <p v-if="listError" class="form-error" role="alert">{{ listError }}</p>

          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>用户</th>
                  <th>测评进度</th>
                  <th>会员状态</th>
                  <th>有效期至</th>
                  <th><span class="sr-only">操作</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="listLoading && !users.length">
                  <td colspan="5" class="admin-table__empty">正在载入用户…</td>
                </tr>
                <tr v-else-if="!users.length">
                  <td colspan="5" class="admin-table__empty">
                    没有找到符合条件的用户
                  </td>
                </tr>
                <tr v-for="user in users" :key="user.id">
                  <td>
                    <strong class="user-id" :title="user.id">{{ shortId(user.id) }}</strong>
                    <small>创建于 {{ formatDateTime(user.createdAt) }}</small>
                  </td>
                  <td>
                    <strong>{{ user.completedAssessmentCount }} 份完成</strong>
                    <small>共 {{ user.assessmentCount }} 份测评</small>
                  </td>
                  <td>
                    <span
                      class="membership-status"
                      :class="`membership-status--${user.subscription.status.toLowerCase()}`"
                    >
                      <i></i>
                      {{ statusLabels[user.subscription.status] }}
                    </span>
                  </td>
                  <td>
                    <span>{{ formatDateTime(user.subscription.expiresAt) }}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      class="table-action"
                      @click="openMembershipEditor(user)"
                    >
                      管理会员
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="admin-pagination">
            <span>
              共 {{ pagination.total }} 位用户 · 第 {{ pagination.page }} /
              {{ totalPages }} 页
            </span>
            <div>
              <button
                type="button"
                :disabled="pagination.page <= 1 || listLoading"
                @click="changePage(pagination.page - 1)"
              >
                上一页
              </button>
              <button
                type="button"
                :disabled="pagination.page >= totalPages || listLoading"
                @click="changePage(pagination.page + 1)"
              >
                下一页
              </button>
            </div>
          </div>
        </section>

        <section class="admin-panel admin-audit">
          <div class="admin-panel__header">
            <div>
              <span class="section-kicker">AUDIT TRAIL</span>
              <h2>最近会员操作</h2>
            </div>
            <p>人工调整不会生成模拟支付流水，但会完整记录管理员、原因和状态变化。</p>
          </div>
          <div v-if="auditLogs.length" class="audit-list">
            <article v-for="log in auditLogs" :key="log.id">
              <div class="audit-list__dot"></div>
              <div class="audit-list__main">
                <strong>
                  {{ log.adminEmail }} 将用户
                  {{ log.targetUserId ? shortId(log.targetUserId) : '未知用户' }}
                  调整为 {{ log.newStatus }}
                </strong>
                <p>{{ log.reason }}</p>
              </div>
              <time>{{ formatDateTime(log.createdAt) }}</time>
            </article>
          </div>
          <p v-else class="admin-table__empty">还没有人工调整记录。</p>
        </section>
      </div>
    </main>

    <Teleport to="body">
      <Transition name="modal">
        <div
          v-if="selectedUser"
          class="admin-modal-backdrop"
          @click.self="closeMembershipEditor"
        >
          <section
            class="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="membership-modal-title"
          >
            <button
              type="button"
              class="pay-modal__close"
              aria-label="关闭会员管理弹窗"
              :disabled="savingMembership"
              @click="closeMembershipEditor"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="m5 5 10 10M15 5 5 15" />
              </svg>
            </button>
            <span class="section-kicker">MEMBER CONTROL</span>
            <h2 id="membership-modal-title">管理会员权限</h2>
            <p class="admin-modal__user">用户 UUID：{{ selectedUser.id }}</p>

            <div class="membership-current">
              <span>当前状态</span>
              <strong>{{ statusLabels[selectedUser.subscription.status] }}</strong>
              <small>到期时间：{{ formatDateTime(selectedUser.subscription.expiresAt) }}</small>
            </div>

            <div class="admin-form-group">
              <span class="admin-form-label">调整后的状态</span>
              <div class="membership-options">
                <label
                  v-for="option in (['ACTIVE', 'CANCELLED', 'EXPIRED', 'INACTIVE'] as const)"
                  :key="option"
                  :class="{ 'membership-option--selected': editStatus === option }"
                >
                  <input v-model="editStatus" type="radio" :value="option" />
                  {{ statusLabels[option] }}
                </label>
              </div>
            </div>

            <label v-if="editStatus === 'ACTIVE'" class="admin-form-group">
              <span class="admin-form-label">会员到期时间</span>
              <input
                v-model="expiresAtLocal"
                class="admin-form-input"
                type="datetime-local"
                :min="toLocalInput(new Date())"
                required
              />
              <small class="admin-form-hint">
                开始时间使用当前时间；到期后结果接口会自动恢复为预览。
              </small>
            </label>

            <label class="admin-form-group">
              <span class="admin-form-label">修改原因</span>
              <textarea
                v-model="reason"
                class="admin-form-input"
                rows="3"
                maxlength="200"
                placeholder="例如：线下活动赠送、客服补偿或测试账号调整"
              ></textarea>
              <small class="admin-form-hint">将写入管理员审计日志，不会对用户展示。</small>
            </label>

            <p v-if="manageError" class="form-error" role="alert">{{ manageError }}</p>

            <div class="admin-modal__actions">
              <button
                type="button"
                class="button button--ghost"
                :disabled="savingMembership"
                @click="closeMembershipEditor"
              >
                取消
              </button>
              <button
                type="button"
                class="button button--primary"
                :disabled="savingMembership"
                @click="saveMembership"
              >
                {{ savingMembership ? '正在保存…' : '保存会员状态' }}
              </button>
            </div>
          </section>
        </div>
      </Transition>
    </Teleport>

    <Transition name="toast">
      <div v-if="toast" class="admin-toast" role="status">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M5 10.5 8.2 14 15 7" />
        </svg>
        {{ toast }}
      </div>
    </Transition>
  </div>
</template>
