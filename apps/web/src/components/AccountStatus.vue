<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useMembershipStore } from '../stores/membership';

const membership = useMembershipStore();
const root = ref<HTMLElement | null>(null);
const open = ref(false);
const copied = ref(false);

const isActive = computed(
  () => membership.account?.subscription.isActive === true,
);

const statusLabel = computed(() => {
  if (!membership.account) return membership.loading ? '读取中' : '账号';
  if (isActive.value) return '有效会员';

  const labels = {
    INACTIVE: '非会员',
    EXPIRED: '非会员 · 已过期',
    CANCELLED: '非会员 · 已取消',
    ACTIVE: '非会员',
  } as const;
  return labels[membership.account.subscription.status];
});

const shortUserId = computed(() => {
  const id = membership.account?.userId;
  return id ? `${id.slice(0, 8)}…${id.slice(-4)}` : '—';
});

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

async function copyUserId() {
  if (!membership.account) return;
  try {
    await navigator.clipboard.writeText(membership.account.userId);
    copied.value = true;
    window.setTimeout(() => {
      copied.value = false;
    }, 1600);
  } catch {
    copied.value = false;
  }
}

function handleDocumentClick(event: MouseEvent) {
  if (root.value && !root.value.contains(event.target as Node)) {
    open.value = false;
  }
}

function refreshOnFocus() {
  void membership.refresh().catch(() => undefined);
}

onMounted(() => {
  void membership.load().catch(() => undefined);
  document.addEventListener('click', handleDocumentClick);
  window.addEventListener('focus', refreshOnFocus);
});

onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick);
  window.removeEventListener('focus', refreshOnFocus);
});
</script>

<template>
  <div ref="root" class="account-status">
    <button
      type="button"
      class="account-status__trigger"
      :class="{ 'account-status__trigger--active': isActive }"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="open = !open"
    >
      <span class="account-status__dot"></span>
      <span>
        <small>当前账号</small>
        <strong>{{ statusLabel }}</strong>
      </span>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </button>

    <Transition name="account-popover">
      <section
        v-if="open"
        class="account-popover"
        role="dialog"
        aria-label="当前账号信息"
      >
        <div class="account-popover__header">
          <div>
            <span>当前浏览器账号</span>
            <strong>{{ statusLabel }}</strong>
          </div>
          <span
            class="account-popover__badge"
            :class="{ 'account-popover__badge--active': isActive }"
          >
            {{ isActive ? 'FULL' : 'PREVIEW' }}
          </span>
        </div>

        <div class="account-popover__row">
          <span>用户 UUID</span>
          <div>
            <code :title="membership.account?.userId">{{ shortUserId }}</code>
            <button
              v-if="membership.account"
              type="button"
              @click="copyUserId"
            >
              {{ copied ? '已复制' : '复制' }}
            </button>
          </div>
        </div>
        <div class="account-popover__row">
          <span>账号类型</span>
          <strong>
            {{ membership.account?.userType === 'REGISTERED' ? '正式用户' : '游客用户' }}
          </strong>
        </div>
        <div class="account-popover__row">
          <span>会员状态</span>
          <strong>{{ statusLabel }}</strong>
        </div>
        <div class="account-popover__row">
          <span>有效期至</span>
          <strong>
            {{ isActive ? formatDateTime(membership.account?.subscription.expiresAt) : '—' }}
          </strong>
        </div>

        <p class="account-popover__note">
          {{
            isActive
              ? '当前账号可以查看完整健康报告。'
              : membership.error
                ? membership.error
                : '当前账号是非会员，结果页只展示脱敏预览。'
          }}
        </p>
      </section>
    </Transition>
  </div>
</template>
