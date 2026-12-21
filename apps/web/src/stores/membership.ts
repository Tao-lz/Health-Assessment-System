import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../lib/api';
import type { CurrentAccount } from '../types';

export const useMembershipStore = defineStore('membership', () => {
  const account = ref<CurrentAccount | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let pending: Promise<CurrentAccount> | null = null;

  async function load(force = false) {
    if (account.value && !force) return account.value;
    if (pending) return pending;

    loading.value = true;
    error.value = null;
    pending = (async () => {
      await api.ensureSession();
      const current = await api.currentMembership();
      account.value = current;
      return current;
    })();

    try {
      return await pending;
    } catch (cause) {
      error.value =
        cause instanceof Error ? cause.message : '暂时无法获取当前账号状态。';
      throw cause;
    } finally {
      pending = null;
      loading.value = false;
    }
  }

  async function refresh() {
    return load(true);
  }

  return {
    account,
    loading,
    error,
    load,
    refresh,
  };
});
