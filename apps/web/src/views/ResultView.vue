<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import AccountStatus from '../components/AccountStatus.vue';
import BrandMark from '../components/BrandMark.vue';
import ForecastChart from '../components/ForecastChart.vue';
import SiteFooter from '../components/SiteFooter.vue';
import { ApiError, api } from '../lib/api';
import { useMembershipStore } from '../stores/membership';
import type { ResultPresentation } from '../types';

const route = useRoute();
const membership = useMembershipStore();
const presentation = ref<ResultPresentation | null>(null);
const loading = ref(true);
const paying = ref(false);
const error = ref<string | null>(null);
const showPayModal = ref(false);

const assessmentId = computed(() => String(route.params.id));

const categoryLabels = {
  UNDERWEIGHT: '偏低',
  NORMAL: '健康区间',
  OVERWEIGHT: '偏高',
  OBESE: '较高',
} as const;

const goalLabels = {
  LOSE_WEIGHT: '减脂',
  MAINTAIN: '保持',
  GAIN_WEIGHT: '增重',
} as const;

const bmiPosition = computed(() => {
  const bmi = presentation.value?.result.bmi ?? 20;
  return Math.min(100, Math.max(0, ((bmi - 14) / (36 - 14)) * 100));
});

const isFull = computed(() => presentation.value?.accessLevel === 'FULL');

const dimensionMeta = [
  {
    key: 'activity',
    label: '活动结构',
    description: '有氧、力量训练与日常步数',
  },
  {
    key: 'nutrition',
    label: '饮食结构',
    description: '蔬果、含糖饮料、早餐与蛋白质',
  },
  {
    key: 'recovery',
    label: '恢复状态',
    description: '睡眠、压力与白天精力',
  },
  {
    key: 'weight',
    label: '体重状态',
    description: 'BMI 与目标体重安全范围',
  },
] as const;

const dimensionCards = computed(() => {
  const scores = presentation.value?.result.dimensionScores;
  if (!scores) return [];
  return dimensionMeta.map((item) => ({
    ...item,
    score: scores[item.key],
    summary:
      scores[item.key] >= 80
        ? '基础较好'
        : scores[item.key] >= 60
          ? '有提升空间'
          : '建议优先改善',
  }));
});

const recommendationCategoryLabels = {
  ACTIVITY: '运动',
  NUTRITION: '营养',
  SLEEP: '睡眠',
  STRESS: '压力与精力',
  WEIGHT: '体重目标',
  MEDICAL: '健康安全',
} as const;

const recommendationPriorityLabels = {
  HIGH: '优先处理',
  MEDIUM: '近期调整',
  LOW: '持续保持',
} as const;

function formatDate(date: string | null | undefined) {
  if (!date) return '暂无';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`));
}

function formatPrice(priceMinor: number | null) {
  if (priceMinor === null) return '';
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
  }).format(priceMinor / 100);
}

async function loadResult() {
  loading.value = true;
  error.value = null;
  try {
    await api.ensureSession();
    presentation.value = await api.getResult(assessmentId.value);
  } catch (cause) {
    error.value =
      cause instanceof ApiError
        ? cause.message
        : '无法载入测评结果，请稍后重试。';
  } finally {
    loading.value = false;
  }
}

async function unlockReport() {
  if (!presentation.value?.paywall.planCode || paying.value) return;
  paying.value = true;
  error.value = null;
  try {
    await api.mockPay(assessmentId.value, presentation.value.paywall.planCode);
    presentation.value = await api.getResult(assessmentId.value);
    await membership.refresh();
    showPayModal.value = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (cause) {
    error.value =
      cause instanceof ApiError ? cause.message : '模拟支付失败，请稍后重试。';
  } finally {
    paying.value = false;
  }
}

function openPayModal() {
  if (paying.value) return;
  error.value = null;
  showPayModal.value = true;
}

function closePayModal() {
  if (paying.value) return;
  showPayModal.value = false;
  error.value = null;
}

function handleEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && showPayModal.value) {
    closePayModal();
  }
}

onMounted(() => {
  void loadResult();
  window.addEventListener('keydown', handleEscape);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscape);
});
</script>

<template>
  <div class="result-page">
    <header class="assessment-header">
      <div class="container assessment-header__inner">
        <BrandMark />
        <div class="header-tools">
          <AccountStatus />
          <RouterLink class="result-header__home" to="/">
            返回首页
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 10h11M11 5l5 5-5 5" />
            </svg>
          </RouterLink>
        </div>
      </div>
    </header>

    <main v-if="loading" class="result-state">
      <span class="loader"></span>
      <p>正在整理你的健康基线…</p>
    </main>

    <main v-else-if="error && !presentation" class="result-state">
      <span class="result-state__icon">!</span>
      <h1>暂时无法打开报告</h1>
      <p>{{ error }}</p>
      <RouterLink class="button button--primary" to="/assessment">返回测评</RouterLink>
    </main>

    <main v-else-if="presentation" class="result-shell">
      <section v-if="!isFull" class="preview-hero">
        <div class="container preview-hero__grid">
          <div class="preview-hero__copy">
            <span class="eyebrow"><span class="eyebrow__dot"></span>基础结果已生成</span>
            <h1>你的健康基线，<br />已经有了清晰轮廓。</h1>
            <p>
              你的 BMI 位于“{{ categoryLabels[presentation.result.bmiCategory] }}”区间。
              解锁完整报告，查看每日建议摄入、目标日期和逐周变化曲线。
            </p>
          </div>

          <div class="bmi-card">
            <div class="bmi-card__top">
              <span>BMI</span>
              <span class="status-pill status-pill--good">
                {{ categoryLabels[presentation.result.bmiCategory] }}
              </span>
            </div>
            <strong class="bmi-card__number">{{ presentation.result.bmi.toFixed(1) }}</strong>
            <div class="bmi-scale">
              <span class="bmi-scale__marker" :style="{ left: `${bmiPosition}%` }"></span>
            </div>
            <div class="bmi-scale__labels">
              <span>偏低</span><span>正常</span><span>偏高</span><span>较高</span>
            </div>
            <p>目标方向：{{ goalLabels[presentation.result.goal] }}</p>
          </div>
        </div>
      </section>

      <section v-if="!isFull" class="unlock-section">
        <div class="container unlock-grid">
          <div class="unlock-copy">
            <span class="section-kicker">FULL REPORT</span>
            <h2>看懂数字之后，<br />更重要的是下一步。</h2>
            <p>
              完整报告会结合你的运动节奏与目标，给出有安全边界的估算。所有详细数据只在会员权限校验通过后返回。
            </p>
            <ul class="unlock-list">
              <li><span>01</span>活动、饮食、恢复与体重四维状态</li>
              <li><span>02</span>每日建议摄入范围与基础消耗</li>
              <li><span>03</span>按优先级排序的个性化改善建议</li>
              <li><span>04</span>预计每周变化速度、目标日期和预测曲线</li>
              <li><span>05</span>基于你输入数据的健康安全边界提醒</li>
            </ul>
            <button
              class="button button--primary button--large"
              type="button"
              :disabled="paying"
              @click="openPayModal"
            >
              解锁完整报告
              <span class="button__price">
                {{ formatPrice(presentation.paywall.priceMinor) }}
              </span>
            </button>
            <small class="pay-note">
              演示环境使用模拟支付，不会产生真实扣款。
            </small>
            <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          </div>

          <div class="locked-report" aria-label="完整报告内容预览">
            <div class="locked-report__header">
              <span>完整报告</span>
              <span class="lock-chip">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <rect x="5" y="9" width="10" height="8" rx="2" />
                  <path d="M7.5 9V6.5a2.5 2.5 0 0 1 5 0V9" />
                </svg>
                待解锁
              </span>
            </div>
            <div class="locked-metrics">
              <div><span>每日建议摄入</span><strong>•••• kcal</strong></div>
              <div><span>预计目标日期</span><strong>•••• 年 •• 月</strong></div>
            </div>
            <div class="locked-chart">
              <svg viewBox="0 0 520 190" aria-hidden="true">
                <path d="M10 40c85 5 118 85 204 68s143-68 296-44" />
                <path d="M10 40c85 5 118 85 204 68s143-68 296-44V170H10Z" />
              </svg>
              <span>预测曲线已锁定</span>
            </div>
          </div>
        </div>
      </section>

      <template v-else>
        <section class="full-result-hero">
          <div class="container full-result-hero__top">
            <div>
              <span class="eyebrow"><span class="eyebrow__dot"></span>完整报告已解锁</span>
              <h1>你的健康基线报告</h1>
              <p>
                基于本次提交的数据生成。它是当下状态的估算快照，不是对未来的保证。
              </p>
            </div>
            <span class="member-badge">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M5 10.5 8.2 14 15 7" />
              </svg>
              FULL ACCESS
            </span>
          </div>

          <div class="container full-metrics">
            <article class="result-metric result-metric--bmi">
              <span>BMI 指数</span>
              <strong>{{ presentation.result.bmi.toFixed(1) }}</strong>
              <div class="bmi-scale bmi-scale--compact">
                <span class="bmi-scale__marker" :style="{ left: `${bmiPosition}%` }"></span>
              </div>
              <small>{{ categoryLabels[presentation.result.bmiCategory] }}</small>
            </article>
            <article class="result-metric">
              <span>每日建议摄入</span>
              <strong>{{ presentation.result.recommendedIntake?.minKcal }}</strong>
              <div class="result-metric__range">
                至 {{ presentation.result.recommendedIntake?.maxKcal }} kcal
              </div>
              <small>估算范围，不是精确处方</small>
            </article>
            <article class="result-metric">
              <span>预计目标日期</span>
              <strong class="result-metric__date">
                {{ formatDate(presentation.result.estimatedTargetDate) }}
              </strong>
              <div class="result-metric__range">
                每周约 {{ presentation.result.estimatedWeeklyChangeKg ?? 0 }} kg
              </div>
              <small>按当前输入持续执行估算</small>
            </article>
            <article class="result-metric result-metric--dark">
              <span>日常总消耗估算</span>
              <strong>{{ presentation.result.tdeeKcal }}</strong>
              <div class="result-metric__range">kcal / 日</div>
              <small>基础代谢 {{ presentation.result.bmrKcal }} kcal</small>
            </article>
          </div>
        </section>

        <section
          v-if="dimensionCards.length"
          class="dimension-section"
        >
          <div class="container">
            <div class="dimension-heading">
              <div>
                <span class="section-kicker">WHOLE PICTURE</span>
                <h2>你的多维健康基线</h2>
              </div>
              <p>
                分数用于比较本次回答中的行为结构，不是医学诊断，也不代表个人价值。先关注分数较低且对你最重要的维度。
              </p>
            </div>
            <div class="dimension-grid">
              <article
                v-for="dimension in dimensionCards"
                :key="dimension.key"
                class="dimension-card"
              >
                <div class="dimension-card__top">
                  <span>{{ dimension.label }}</span>
                  <strong>{{ dimension.score }}</strong>
                </div>
                <div class="dimension-meter">
                  <span :style="{ width: `${dimension.score}%` }"></span>
                </div>
                <h3>{{ dimension.summary }}</h3>
                <p>{{ dimension.description }}</p>
              </article>
            </div>
          </div>
        </section>

        <section
          v-if="presentation.result.recommendations?.length"
          class="recommendation-section"
        >
          <div class="container">
            <div class="recommendation-heading">
              <div>
                <span class="section-kicker">YOUR NEXT STEPS</span>
                <h2>优先改善清单</h2>
              </div>
              <p>
                建议按优先级排序。一次只推进一到两个改变，通常比同时重塑全部习惯更可持续。
              </p>
            </div>
            <div class="recommendation-grid">
              <article
                v-for="(item, index) in presentation.result.recommendations"
                :key="item.code"
                class="recommendation-card"
                :class="`recommendation-card--${item.priority.toLowerCase()}`"
              >
                <div class="recommendation-card__meta">
                  <span>{{ String(index + 1).padStart(2, '0') }}</span>
                  <span>{{ recommendationCategoryLabels[item.category] }}</span>
                  <strong>{{ recommendationPriorityLabels[item.priority] }}</strong>
                </div>
                <h3>{{ item.title }}</h3>
                <p>{{ item.description }}</p>
                <div class="recommendation-card__action">
                  <span>可以这样做</span>
                  {{ item.action }}
                </div>
              </article>
            </div>
          </div>
        </section>

        <section class="report-section">
          <div class="container report-grid">
            <article class="report-card report-card--chart">
              <div class="report-card__heading">
                <div>
                  <span class="section-kicker">FORECAST</span>
                  <h2>目标体重预测曲线</h2>
                </div>
                <span class="report-card__tag">每周变化参考</span>
              </div>
              <ForecastChart :points="presentation.result.forecastCurve ?? []" />
              <p class="chart-caption">
                曲线按每日估算调整量线性展开，实际变化会受代谢适应、活动量和饮食执行度影响。
              </p>
            </article>

            <aside class="report-side">
              <article class="report-card energy-card">
                <span class="section-kicker">ENERGY</span>
                <h2>你的能量结构</h2>
                <div class="energy-row">
                  <span>基础代谢 BMR</span>
                  <strong>{{ presentation.result.bmrKcal }} kcal</strong>
                </div>
                <div class="energy-bar">
                  <span
                    :style="{
                      width: `${Math.min(
                        100,
                        ((presentation.result.bmrKcal ?? 1) /
                          (presentation.result.tdeeKcal ?? 1)) *
                          100,
                      )}%`,
                    }"
                  ></span>
                </div>
                <div class="energy-row">
                  <span>日常总消耗 TDEE</span>
                  <strong>{{ presentation.result.tdeeKcal }} kcal</strong>
                </div>
                <p>建议摄入范围已结合你的目标与最低摄入边界调整。</p>
              </article>

              <article class="report-card note-card">
                <span class="section-kicker">NEED ATTENTION</span>
                <h2>需要留意</h2>
                <ul v-if="presentation.result.warnings.length">
                  <li v-for="warning in presentation.result.warnings" :key="warning">
                    {{ warning }}
                  </li>
                </ul>
                <p v-else>
                  当前输入未触发明显的安全边界，但请避免将估算值作为极端饮食或快速减重的依据。
                </p>
              </article>
            </aside>
          </div>
        </section>

        <section class="report-next">
          <div class="container report-next__inner">
            <div>
              <span class="section-kicker">NEXT CHECK</span>
              <h2>给自己一个重新测量的理由。</h2>
              <p>两到四周后，在同一时间、相近状态下重新测量，观察趋势而不是纠结单次波动。</p>
            </div>
            <RouterLink class="button button--primary" to="/assessment">
              开始新的测评
            </RouterLink>
          </div>
        </section>

        <p class="container algorithm-note">
          算法版本 {{ presentation.result.algorithmVersion }} · 结果生成于
          {{ new Date(presentation.result.computedAt ?? '').toLocaleString('zh-CN') }}
        </p>
      </template>
    </main>

    <SiteFooter />

    <Teleport to="body">
      <Transition name="modal">
        <div
          v-if="showPayModal && presentation"
          class="pay-modal-backdrop"
          @click.self="closePayModal"
        >
          <section
            class="pay-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pay-modal-title"
            aria-describedby="pay-modal-description"
          >
            <button
              type="button"
              class="pay-modal__close"
              aria-label="关闭支付确认弹窗"
              :disabled="paying"
              @click="closePayModal"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="m5 5 10 10M15 5 5 15" />
              </svg>
            </button>

            <div class="pay-modal__icon">
              <svg viewBox="0 0 28 28" aria-hidden="true">
                <rect x="6" y="12" width="16" height="12" rx="4" />
                <path d="M10 12V8.5a4 4 0 0 1 8 0V12" />
                <circle cx="14" cy="18" r="1.5" />
              </svg>
            </div>
            <span class="section-kicker">PAYMENT CONFIRMATION</span>
            <h2 id="pay-modal-title">确认支付并解锁？</h2>
            <p id="pay-modal-description">
              支付成功后，当前账号会立即获得完整报告访问权限。你可以查看建议摄入范围、目标预测日期和完整变化曲线。
            </p>

            <div class="pay-modal__order">
              <div>
                <span>完整健康报告</span>
                <small>会员有效期 30 天 · 当前演示环境</small>
              </div>
              <strong>{{ formatPrice(presentation.paywall.priceMinor) }}</strong>
            </div>

            <div class="pay-modal__notice">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="10" r="8" />
                <path d="M10 9v5M10 6.5h.01" />
              </svg>
              这是模拟支付，不会调用真实支付渠道，也不会产生真实扣款。
            </div>

            <p v-if="error" class="form-error" role="alert">{{ error }}</p>

            <div class="pay-modal__actions">
              <button
                type="button"
                class="button button--ghost"
                :disabled="paying"
                @click="closePayModal"
              >
                暂不支付
              </button>
              <button
                type="button"
                class="button button--primary"
                :disabled="paying"
                @click="unlockReport"
              >
                {{ paying ? '正在确认支付…' : '确认支付' }}
                <span v-if="!paying">
                  {{ formatPrice(presentation.paywall.priceMinor) }}
                </span>
              </button>
            </div>
          </section>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
