<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import AccountStatus from '../components/AccountStatus.vue';
import BrandMark from '../components/BrandMark.vue';
import ProgressSteps from '../components/ProgressSteps.vue';
import { ApiError } from '../lib/api';
import { useAssessmentStore } from '../stores/assessment';
import type {
  AlcoholFrequency,
  AssessmentStep,
  BreakfastFrequency,
  DailyStepsBand,
  EnergyLevel,
  FocusArea,
  HealthFlag,
  HealthGoal,
  ProteinIntakeLevel,
  PlanExperience,
  Sex,
  SleepQuality,
  SmokingStatus,
  VegetableFruitLevel,
} from '../types';

const store = useAssessmentStore();
const router = useRouter();

const localStep = ref<AssessmentStep>('PROFILE');
const formError = ref<string | null>(null);
const initialized = ref(false);

const form = reactive({
  sex: null as Sex | null,
  goal: null as HealthGoal | null,
  planExperience: null as PlanExperience | null,
  focusAreas: [] as FocusArea[],
  ageYears: 30,
  heightCm: 168,
  weightKg: 65,
  targetWeightKg: 60,
  exerciseDaysPerWeek: null as number | null,
  strengthDaysPerWeek: 1,
  dailyStepsBand: 'MEDIUM' as DailyStepsBand,
  sleepHours: 7,
  sleepQuality: 'FAIR' as SleepQuality,
  stressLevel: 3,
  energyLevel: 'MEDIUM' as EnergyLevel,
  smokingStatus: 'NEVER' as SmokingStatus,
  alcoholFrequency: 'OCCASIONAL' as AlcoholFrequency,
  vegetableFruitLevel: 'MEDIUM' as VegetableFruitLevel,
  sugaryDrinksPerWeek: 3,
  breakfastFrequency: 'USUALLY' as BreakfastFrequency,
  proteinIntakeLevel: 'UNSURE' as ProteinIntakeLevel,
  healthFlags: [] as HealthFlag[],
});

const sexOptions: Array<{ value: Sex; label: string; hint: string }> = [
  { value: 'FEMALE', label: '女性', hint: '使用女性能量公式' },
  { value: 'MALE', label: '男性', hint: '使用男性能量公式' },
  { value: 'UNSPECIFIED', label: '暂不说明', hint: '使用中性估算' },
];

const goalOptions: Array<{
  value: HealthGoal;
  label: string;
  hint: string;
}> = [
  { value: 'LOSE_WEIGHT', label: '减脂', hint: '温和降低体重' },
  { value: 'MAINTAIN', label: '保持', hint: '维持当前状态' },
  { value: 'GAIN_WEIGHT', label: '增重', hint: '稳步增加体重' },
];

const activityCopy = [
  { title: '几乎不运动', detail: '以日常活动为主' },
  { title: '少量活动', detail: '每周 1 天' },
  { title: '轻度运动', detail: '每周 2 天' },
  { title: '规律运动', detail: '每周 3 天' },
  { title: '积极运动', detail: '每周 4 天' },
  { title: '高频运动', detail: '每周 5 天' },
  { title: '强度较高', detail: '每周 6 天' },
  { title: '几乎每天', detail: '每周 7 天' },
];

const dailyStepsOptions: Array<{
  value: DailyStepsBand;
  title: string;
  detail: string;
}> = [
  { value: 'LOW', title: '少于 4,000 步', detail: '久坐或日常走动较少' },
  { value: 'MEDIUM', title: '4,000–8,000 步', detail: '有基础日常活动' },
  { value: 'HIGH', title: '超过 8,000 步', detail: '日常活动量较充足' },
];

const healthFlagOptions: Array<{
  value: HealthFlag;
  title: string;
  detail: string;
}> = [
  {
    value: 'NONE',
    title: '以上都没有',
    detail: '目前没有需要特别说明的健康因素',
  },
  {
    value: 'PREGNANCY_OR_BREASTFEEDING',
    title: '孕期或哺乳期',
    detail: '能量和营养需求需要个体化评估',
  },
  {
    value: 'CHRONIC_DISEASE',
    title: '慢性疾病',
    detail: '如心血管、代谢、肾脏或甲状腺疾病',
  },
  {
    value: 'EATING_DISORDER_HISTORY',
    title: '进食障碍史',
    detail: '不希望看到热量缺口或体重预测',
  },
  {
    value: 'ON_MEDICATION',
    title: '正在规律用药',
    detail: '部分药物可能影响食欲、体重或运动',
  },
  {
    value: 'RECENT_SURGERY',
    title: '近期手术或急性伤病',
    detail: '恢复期运动与饮食需要专业意见',
  },
];

const planExperienceOptions: Array<{
  value: PlanExperience;
  title: string;
  detail: string;
}> = [
  {
    value: 'NONE',
    title: '还没有系统尝试过',
    detail: '先从容易重复的小习惯开始',
  },
  {
    value: 'TRIED_NOT_SUSTAINED',
    title: '试过，但没坚持下来',
    detail: '这次会降低行动门槛',
  },
  {
    value: 'CURRENTLY_CONSISTENT',
    title: '目前已经比较稳定',
    detail: '可以进一步优化结构',
  },
];

const focusAreaOptions: Array<{
  value: FocusArea;
  title: string;
  detail: string;
}> = [
  { value: 'STRENGTH', title: '增强力量', detail: '肌肉与体能' },
  { value: 'POSTURE', title: '改善体态', detail: '减少久坐影响' },
  { value: 'STRESS', title: '缓解压力', detail: '恢复与放松' },
  { value: 'FLEXIBILITY', title: '提升柔韧性', detail: '活动范围与灵活性' },
  { value: 'ENERGY', title: '提升精力', detail: '让白天状态更稳定' },
  { value: 'NONE', title: '没有其他目标', detail: '先把主要目标做好' },
];

const sexLabels: Record<Sex, string> = {
  FEMALE: '女性',
  MALE: '男性',
  UNSPECIFIED: '暂不说明',
};

const goalLabels: Record<HealthGoal, string> = {
  LOSE_WEIGHT: '减脂',
  MAINTAIN: '保持',
  GAIN_WEIGHT: '增重',
};

const stepNumber = computed(() => {
  const map: Partial<Record<AssessmentStep, number>> = {
    PROFILE: 1,
    BODY: 2,
    ACTIVITY: 3,
    LIFESTYLE: 4,
    NUTRITION: 5,
    HEALTH: 6,
    REVIEW: 7,
  };
  return map[localStep.value] ?? 1;
});

const canSaveCurrentStep = computed(() => {
  if (localStep.value === 'PROFILE') {
    return Boolean(
      form.sex &&
      form.goal &&
      form.planExperience &&
      form.focusAreas.length,
    );
  }
  if (localStep.value === 'BODY') {
    return (
      form.ageYears >= 18 &&
      form.ageYears <= 100 &&
      form.heightCm >= 100 &&
      form.heightCm <= 250 &&
      form.weightKg >= 30 &&
      form.weightKg <= 350 &&
      form.targetWeightKg >= 30 &&
      form.targetWeightKg <= 350
    );
  }
  if (localStep.value === 'ACTIVITY') {
    return (
      form.exerciseDaysPerWeek !== null &&
      form.strengthDaysPerWeek >= 0 &&
      form.strengthDaysPerWeek <= 7
    );
  }
  if (localStep.value === 'LIFESTYLE') {
    return (
      form.sleepHours >= 3 &&
      form.sleepHours <= 14 &&
      form.stressLevel >= 1 &&
      form.stressLevel <= 5
    );
  }
  if (localStep.value === 'NUTRITION') {
    return form.sugaryDrinksPerWeek >= 0 && form.sugaryDrinksPerWeek <= 21;
  }
  if (localStep.value === 'HEALTH') {
    return form.healthFlags.length > 0;
  }
  return true;
});

function hydrate() {
  const assessment = store.assessment;
  if (!assessment) return;
  form.sex = assessment.data.sex;
  form.goal = assessment.data.goal;
  form.planExperience = assessment.data.planExperience;
  form.focusAreas = [...assessment.data.focusAreas];
  if (assessment.data.ageYears !== null) form.ageYears = assessment.data.ageYears;
  if (assessment.data.heightCm !== null) form.heightCm = assessment.data.heightCm;
  if (assessment.data.weightKg !== null) form.weightKg = assessment.data.weightKg;
  if (assessment.data.targetWeightKg !== null) {
    form.targetWeightKg = assessment.data.targetWeightKg;
  }
  form.exerciseDaysPerWeek = assessment.data.exerciseDaysPerWeek;
  if (assessment.data.strengthDaysPerWeek !== null) {
    form.strengthDaysPerWeek = assessment.data.strengthDaysPerWeek;
  }
  if (assessment.data.dailyStepsBand !== null) {
    form.dailyStepsBand = assessment.data.dailyStepsBand;
  }
  if (assessment.data.sleepHours !== null) form.sleepHours = assessment.data.sleepHours;
  if (assessment.data.sleepQuality !== null) {
    form.sleepQuality = assessment.data.sleepQuality;
  }
  if (assessment.data.stressLevel !== null) form.stressLevel = assessment.data.stressLevel;
  if (assessment.data.energyLevel !== null) form.energyLevel = assessment.data.energyLevel;
  if (assessment.data.smokingStatus !== null) {
    form.smokingStatus = assessment.data.smokingStatus;
  }
  if (assessment.data.alcoholFrequency !== null) {
    form.alcoholFrequency = assessment.data.alcoholFrequency;
  }
  if (assessment.data.vegetableFruitLevel !== null) {
    form.vegetableFruitLevel = assessment.data.vegetableFruitLevel;
  }
  if (assessment.data.sugaryDrinksPerWeek !== null) {
    form.sugaryDrinksPerWeek = assessment.data.sugaryDrinksPerWeek;
  }
  if (assessment.data.breakfastFrequency !== null) {
    form.breakfastFrequency = assessment.data.breakfastFrequency;
  }
  if (assessment.data.proteinIntakeLevel !== null) {
    form.proteinIntakeLevel = assessment.data.proteinIntakeLevel;
  }
  form.healthFlags = [...assessment.data.healthFlags];
  localStep.value =
    assessment.currentStep === 'DONE' ? 'REVIEW' : assessment.currentStep;
}

function errorMessage(cause: unknown) {
  if (cause instanceof ApiError) {
    if (cause.code === 'REVISION_CONFLICT') {
      return '这份测评已在另一个页面更新。请返回测评首页重新载入最新进度。';
    }
    return cause.message;
  }
  return '保存失败，请检查网络后重试。';
}

async function saveCurrentStep() {
  formError.value = null;
  if (!canSaveCurrentStep.value || store.saving) return;

  try {
    let updated;
    if (localStep.value === 'PROFILE') {
      updated = await store.saveProfile(
        form.sex!,
        form.goal!,
        form.planExperience!,
        [...form.focusAreas],
      );
    } else if (localStep.value === 'BODY') {
      updated = await store.saveBody({
        ageYears: Number(form.ageYears),
        heightCm: Number(form.heightCm),
        weightKg: Number(form.weightKg),
        targetWeightKg: Number(form.targetWeightKg),
      });
    } else if (localStep.value === 'ACTIVITY') {
      updated = await store.saveActivity({
        exerciseDaysPerWeek: Number(form.exerciseDaysPerWeek),
        strengthDaysPerWeek: Number(form.strengthDaysPerWeek),
        dailyStepsBand: form.dailyStepsBand,
      });
    } else if (localStep.value === 'LIFESTYLE') {
      updated = await store.saveLifestyle({
        sleepHours: Number(form.sleepHours),
        sleepQuality: form.sleepQuality,
        stressLevel: Number(form.stressLevel),
        energyLevel: form.energyLevel,
        smokingStatus: form.smokingStatus,
        alcoholFrequency: form.alcoholFrequency,
      });
    } else if (localStep.value === 'NUTRITION') {
      updated = await store.saveNutrition({
        vegetableFruitLevel: form.vegetableFruitLevel,
        sugaryDrinksPerWeek: Number(form.sugaryDrinksPerWeek),
        breakfastFrequency: form.breakfastFrequency,
        proteinIntakeLevel: form.proteinIntakeLevel,
      });
    } else if (localStep.value === 'HEALTH') {
      updated = await store.saveHealth([...form.healthFlags]);
    } else {
      return;
    }

    localStep.value =
      updated.currentStep === 'DONE' ? 'REVIEW' : updated.currentStep;
  } catch (cause) {
    formError.value = errorMessage(cause);
  }
}

function goBack() {
  formError.value = null;
  const order: AssessmentStep[] = [
    'PROFILE',
    'BODY',
    'ACTIVITY',
    'LIFESTYLE',
    'NUTRITION',
    'HEALTH',
    'REVIEW',
  ];
  const index = order.indexOf(localStep.value);
  if (index > 0) localStep.value = order[index - 1]!;
}

function editFromReview(
  step: 'PROFILE' | 'BODY' | 'ACTIVITY' | 'LIFESTYLE' | 'NUTRITION' | 'HEALTH',
) {
  formError.value = null;
  localStep.value = step;
}

function toggleHealthFlag(flag: HealthFlag) {
  if (flag === 'NONE') {
    form.healthFlags = ['NONE'];
    return;
  }

  form.healthFlags = form.healthFlags.filter((item) => item !== 'NONE');
  if (form.healthFlags.includes(flag)) {
    form.healthFlags = form.healthFlags.filter((item) => item !== flag);
  } else {
    form.healthFlags = [...form.healthFlags, flag];
  }
}

function toggleFocusArea(area: FocusArea) {
  if (area === 'NONE') {
    form.focusAreas = ['NONE'];
    return;
  }

  form.focusAreas = form.focusAreas.filter((item) => item !== 'NONE');
  if (form.focusAreas.includes(area)) {
    form.focusAreas = form.focusAreas.filter((item) => item !== area);
  } else {
    form.focusAreas = [...form.focusAreas, area];
  }
}

async function submit() {
  if (store.saving) return;
  formError.value = null;
  try {
    await store.submit();
    await router.push(`/result/${store.assessment!.id}`);
  } catch (cause) {
    formError.value = errorMessage(cause);
  }
}

async function initialize() {
  try {
    await store.resumeOrStart();
    hydrate();
  } catch {
    formError.value = store.error;
  } finally {
    initialized.value = true;
  }
}

onMounted(initialize);
</script>

<template>
  <div class="assessment-page">
    <header class="assessment-header">
      <div class="container assessment-header__inner">
        <BrandMark />
        <div class="header-tools">
          <div class="assessment-header__status">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 10.5 8.2 14 15 7" />
            </svg>
            进度自动保存
          </div>
          <AccountStatus />
        </div>
      </div>
    </header>

    <main class="assessment-shell">
      <aside class="assessment-sidebar">
        <span class="section-kicker">HEALTH BASELINE</span>
        <h1>认识你的<br />健康基线</h1>
        <p>回答几个简单问题，系统会为你建立一份可恢复、可解释的健康测评报告。</p>
        <ProgressSteps v-if="store.assessment" :current="localStep" />
        <div class="assessment-sidebar__note">
          <span>隐私提示</span>
          <p>无需实名。会话只用于恢复本次填写进度。</p>
        </div>
      </aside>

      <section class="assessment-card">
        <div v-if="store.loading && !initialized" class="assessment-loading">
          <span class="loader"></span>
          <p>正在恢复你的填写进度…</p>
        </div>

        <div
          v-else-if="store.error && !store.assessment"
          class="assessment-loading"
          role="alert"
        >
          <span class="result-state__icon">!</span>
          <p>{{ store.error }}</p>
          <button type="button" class="button button--primary" @click="initialize">
            重新载入
          </button>
        </div>

        <div v-else-if="!store.assessment" class="assessment-loading">
          <span class="loader"></span>
          <p>正在准备测评…</p>
        </div>

        <template v-else>
          <div class="assessment-card__top">
            <span class="step-counter">STEP {{ String(stepNumber).padStart(2, '0') }} / 07</span>
            <span class="save-state">
              {{ store.saving ? '正在保存…' : '已同步至云端' }}
            </span>
          </div>

          <Transition name="step" mode="out-in">
            <div v-if="localStep === 'PROFILE'" key="profile" class="step-panel">
              <div class="step-heading">
                <h2>先从你的方向开始</h2>
                <p>我们只用这些信息选择适合的计算方式，不根据性别做额外推断。</p>
              </div>

              <fieldset class="form-group">
                <legend>生理性别</legend>
                <div class="choice-grid choice-grid--three">
                  <label
                    v-for="option in sexOptions"
                    :key="option.value"
                    class="choice-card"
                    :class="{ 'choice-card--selected': form.sex === option.value }"
                  >
                    <input v-model="form.sex" type="radio" name="sex" :value="option.value" />
                    <span class="choice-card__control"></span>
                    <strong>{{ option.label }}</strong>
                    <small>{{ option.hint }}</small>
                  </label>
                </div>
              </fieldset>

              <fieldset class="form-group">
                <legend>当前目标</legend>
                <div class="choice-grid choice-grid--three">
                  <label
                    v-for="option in goalOptions"
                    :key="option.value"
                    class="choice-card choice-card--goal"
                    :class="{ 'choice-card--selected': form.goal === option.value }"
                  >
                    <input v-model="form.goal" type="radio" name="goal" :value="option.value" />
                    <span class="choice-card__control"></span>
                    <strong>{{ option.label }}</strong>
                    <small>{{ option.hint }}</small>
                  </label>
                </div>
              </fieldset>

              <fieldset class="form-group">
                <legend>你过去尝试过系统的健康计划吗？</legend>
                <div class="option-tile-grid option-tile-grid--three">
                  <button
                    v-for="option in planExperienceOptions"
                    :key="option.value"
                    type="button"
                    class="option-tile option-tile--tall"
                    :class="{
                      'option-tile--selected': form.planExperience === option.value,
                    }"
                    :aria-pressed="form.planExperience === option.value"
                    @click="form.planExperience = option.value"
                  >
                    <strong>{{ option.title }}</strong>
                    <small>{{ option.detail }}</small>
                  </button>
                </div>
              </fieldset>

              <fieldset class="form-group">
                <legend>
                  除了主要目标，你还希望改善什么？
                  <small class="legend-hint">可多选</small>
                </legend>
                <div class="option-tile-grid option-tile-grid--three">
                  <button
                    v-for="option in focusAreaOptions"
                    :key="option.value"
                    type="button"
                    class="option-tile option-tile--tall"
                    :class="{
                      'option-tile--selected': form.focusAreas.includes(option.value),
                    }"
                    :aria-pressed="form.focusAreas.includes(option.value)"
                    @click="toggleFocusArea(option.value)"
                  >
                    <strong>{{ option.title }}</strong>
                    <small>{{ option.detail }}</small>
                  </button>
                </div>
              </fieldset>
            </div>

            <div v-else-if="localStep === 'BODY'" key="body" class="step-panel">
              <div class="step-heading">
                <h2>填写你的身体数据</h2>
                <p>使用最近一次测量的数据即可。允许小数，系统会保留原始精度参与计算。</p>
              </div>

              <div class="metric-form-grid">
                <label class="metric-field">
                  <span>年龄</span>
                  <div class="input-with-unit">
                    <input
                      v-model.number="form.ageYears"
                      type="number"
                      inputmode="numeric"
                      min="18"
                      max="100"
                      step="1"
                    />
                    <small>岁</small>
                  </div>
                  <em>当前仅开放成人评估（18–100 岁）</em>
                </label>

                <label class="metric-field">
                  <span>身高</span>
                  <div class="input-with-unit">
                    <input
                      v-model.number="form.heightCm"
                      type="number"
                      inputmode="decimal"
                      min="100"
                      max="250"
                      step="0.1"
                    />
                    <small>cm</small>
                  </div>
                  <em>范围 100–250 cm</em>
                </label>

                <label class="metric-field metric-field--highlight">
                  <span>当前体重</span>
                  <div class="input-with-unit">
                    <input
                      v-model.number="form.weightKg"
                      type="number"
                      inputmode="decimal"
                      min="30"
                      max="350"
                      step="0.1"
                    />
                    <small>kg</small>
                  </div>
                  <em>用于 BMI 与基础代谢估算</em>
                </label>

                <label class="metric-field">
                  <span>目标体重</span>
                  <div class="input-with-unit">
                    <input
                      v-model.number="form.targetWeightKg"
                      type="number"
                      inputmode="decimal"
                      min="30"
                      max="350"
                      step="0.1"
                    />
                    <small>kg</small>
                  </div>
                  <em>保持模式下可与当前体重相同</em>
                </label>
              </div>

              <div class="inline-note">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 10v6M12 7h.01" />
                </svg>
                如果当前或目标体重对应的 BMI 偏低，系统不会给出激进的热量缺口或日期预测。
              </div>
            </div>

            <div v-else-if="localStep === 'ACTIVITY'" key="activity" class="step-panel">
              <div class="step-heading">
                <h2>把运动拆成三个部分</h2>
                <p>有氧、力量训练和日常步数反映的是不同能力，组合起来才能看清活动结构。</p>
              </div>

              <div class="question-block">
                <div class="question-label">
                  <span>每周有计划的运动天数</span>
                  <small>不包含普通步行和通勤</small>
                </div>
                <div class="activity-grid" role="radiogroup" aria-label="每周运动天数">
                  <button
                    v-for="(item, index) in activityCopy"
                    :key="index"
                    type="button"
                    class="activity-option"
                    :class="{ 'activity-option--selected': form.exerciseDaysPerWeek === index }"
                    role="radio"
                    :aria-checked="form.exerciseDaysPerWeek === index"
                    @click="form.exerciseDaysPerWeek = index"
                  >
                    <span class="activity-option__day">{{ index }}</span>
                    <span>
                      <strong>{{ item.title }}</strong>
                      <small>{{ item.detail }}</small>
                    </span>
                  </button>
                </div>
              </div>

              <div class="question-block">
                <div class="question-label">
                  <span>每周力量训练天数</span>
                  <small>如抗阻、自重训练或器械训练</small>
                </div>
                <div class="number-choice-row" role="radiogroup" aria-label="每周力量训练天数">
                  <button
                    v-for="day in 8"
                    :key="day"
                    type="button"
                    role="radio"
                    :aria-checked="form.strengthDaysPerWeek === day - 1"
                    :aria-label="`每周力量训练 ${day - 1} 天`"
                    :class="{ 'number-choice--selected': form.strengthDaysPerWeek === day - 1 }"
                    @click="form.strengthDaysPerWeek = day - 1"
                  >
                    {{ day - 1 }}
                  </button>
                </div>
              </div>

              <div class="question-block">
                <div class="question-label">
                  <span>平均每日步数</span>
                  <small>使用手机或手表的近期平均值即可</small>
                </div>
                <div class="option-tile-grid option-tile-grid--three">
                  <button
                    v-for="option in dailyStepsOptions"
                    :key="option.value"
                    type="button"
                    class="option-tile"
                    :class="{ 'option-tile--selected': form.dailyStepsBand === option.value }"
                    :aria-pressed="form.dailyStepsBand === option.value"
                    @click="form.dailyStepsBand = option.value"
                  >
                    <strong>{{ option.title }}</strong>
                    <small>{{ option.detail }}</small>
                  </button>
                </div>
              </div>
            </div>

            <div
              v-else-if="localStep === 'LIFESTYLE'"
              key="lifestyle"
              class="step-panel"
            >
              <div class="step-heading">
                <h2>恢复状态决定计划能不能坚持</h2>
                <p>睡眠、压力、精力和烟酒习惯会共同影响食欲、运动表现与体重变化。</p>
              </div>

              <div class="wellbeing-grid">
                <div class="question-block question-block--card">
                  <div class="question-label">
                    <span>平均睡眠时长</span>
                    <strong>{{ form.sleepHours }} 小时</strong>
                  </div>
                  <input
                    v-model.number="form.sleepHours"
                    class="range-control"
                    type="range"
                    min="3"
                    max="12"
                    step="0.5"
                    aria-label="平均睡眠时长"
                  />
                  <div class="range-labels"><span>3 小时</span><span>12 小时</span></div>
                </div>

                <div class="question-block question-block--card">
                  <div class="question-label">
                    <span>睡眠质量</span>
                    <small>最近两周的大致感受</small>
                  </div>
                  <div class="scale-options scale-options--three">
                    <button
                      v-for="option in [
                        { value: 'POOR', label: '较差' },
                        { value: 'FAIR', label: '一般' },
                        { value: 'GOOD', label: '良好' },
                      ] as const"
                      :key="option.value"
                      type="button"
                      :class="{ 'scale-option--selected': form.sleepQuality === option.value }"
                      :aria-pressed="form.sleepQuality === option.value"
                      @click="form.sleepQuality = option.value"
                    >
                      {{ option.label }}
                    </button>
                  </div>
                </div>

                <div class="question-block question-block--card">
                  <div class="question-label">
                    <span>近期压力水平</span>
                    <strong>{{ ['', '很低', '较低', '一般', '较高', '很高'][form.stressLevel] }}</strong>
                  </div>
                  <div class="scale-options scale-options--five" role="radiogroup" aria-label="近期压力水平">
                    <button
                      v-for="level in 5"
                      :key="level"
                      type="button"
                      role="radio"
                      :aria-checked="form.stressLevel === level"
                      :aria-label="`压力水平 ${level}，${
                        ['', '很低', '较低', '一般', '较高', '很高'][level]
                      }`"
                      :class="{ 'scale-option--selected': form.stressLevel === level }"
                      @click="form.stressLevel = level"
                    >
                      {{ level }}
                    </button>
                  </div>
                </div>

                <div class="question-block question-block--card">
                  <div class="question-label">
                    <span>白天精力</span>
                    <small>多数工作日的状态</small>
                  </div>
                  <div class="scale-options scale-options--three">
                    <button
                      v-for="option in [
                        { value: 'LOW', label: '经常不足' },
                        { value: 'MEDIUM', label: '时好时坏' },
                        { value: 'HIGH', label: '比较充足' },
                      ] as const"
                      :key="option.value"
                      type="button"
                      :class="{ 'scale-option--selected': form.energyLevel === option.value }"
                      :aria-pressed="form.energyLevel === option.value"
                      @click="form.energyLevel = option.value"
                    >
                      {{ option.label }}
                    </button>
                  </div>
                </div>

                <div class="question-block question-block--card">
                  <div class="question-label"><span>吸烟或烟草使用</span></div>
                  <div class="scale-options scale-options--three">
                    <button
                      v-for="option in [
                        { value: 'NEVER', label: '从不' },
                        { value: 'OCCASIONAL', label: '偶尔' },
                        { value: 'DAILY', label: '每天' },
                      ] as const"
                      :key="option.value"
                      type="button"
                      :class="{ 'scale-option--selected': form.smokingStatus === option.value }"
                      :aria-pressed="form.smokingStatus === option.value"
                      @click="form.smokingStatus = option.value"
                    >
                      {{ option.label }}
                    </button>
                  </div>
                </div>

                <div class="question-block question-block--card">
                  <div class="question-label"><span>饮酒频率</span></div>
                  <div class="scale-options scale-options--four">
                    <button
                      v-for="option in [
                        { value: 'NEVER', label: '从不' },
                        { value: 'OCCASIONAL', label: '偶尔' },
                        { value: 'WEEKLY', label: '每周' },
                        { value: 'DAILY', label: '几乎每天' },
                      ] as const"
                      :key="option.value"
                      type="button"
                      :class="{ 'scale-option--selected': form.alcoholFrequency === option.value }"
                      :aria-pressed="form.alcoholFrequency === option.value"
                      @click="form.alcoholFrequency = option.value"
                    >
                      {{ option.label }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div
              v-else-if="localStep === 'NUTRITION'"
              key="nutrition"
              class="step-panel"
            >
              <div class="step-heading">
                <h2>不看完美食谱，只看稳定结构</h2>
                <p>我们不会根据一餐评价你，只关注蔬果、含糖饮料、早餐规律和蛋白质分布。</p>
              </div>

              <div class="wellbeing-grid">
                <div class="question-block question-block--card question-block--wide">
                  <div class="question-label">
                    <span>蔬菜和水果摄入</span>
                    <small>按多数日子的情况选择</small>
                  </div>
                  <div class="option-tile-grid option-tile-grid--three">
                    <button
                      v-for="option in [
                        { value: 'LOW', title: '偏少', detail: '餐盘里较少出现蔬果' },
                        { value: 'MEDIUM', title: '一般', detail: '每天有，但份量不稳定' },
                        { value: 'HIGH', title: '较充足', detail: '多数餐次都会安排' },
                      ] as const"
                      :key="option.value"
                      type="button"
                      class="option-tile"
                      :class="{ 'option-tile--selected': form.vegetableFruitLevel === option.value }"
                      :aria-pressed="form.vegetableFruitLevel === option.value"
                      @click="form.vegetableFruitLevel = option.value"
                    >
                      <strong>{{ option.title }}</strong>
                      <small>{{ option.detail }}</small>
                    </button>
                  </div>
                </div>

                <div class="question-block question-block--card">
                  <div class="question-label">
                    <span>每周含糖饮料次数</span>
                    <strong>{{ form.sugaryDrinksPerWeek }} 次</strong>
                  </div>
                  <input
                    v-model.number="form.sugaryDrinksPerWeek"
                    class="range-control"
                    type="range"
                    min="0"
                    max="21"
                    step="1"
                    aria-label="每周含糖饮料次数"
                  />
                  <div class="range-labels"><span>0 次</span><span>21 次</span></div>
                </div>

                <div class="question-block question-block--card">
                  <div class="question-label"><span>早餐规律</span></div>
                  <div class="scale-options scale-options--four">
                    <button
                      v-for="option in [
                        { value: 'NEVER', label: '几乎不吃' },
                        { value: 'SOMETIMES', label: '偶尔' },
                        { value: 'USUALLY', label: '经常' },
                        { value: 'DAILY', label: '每天' },
                      ] as const"
                      :key="option.value"
                      type="button"
                      :class="{ 'scale-option--selected': form.breakfastFrequency === option.value }"
                      :aria-pressed="form.breakfastFrequency === option.value"
                      @click="form.breakfastFrequency = option.value"
                    >
                      {{ option.label }}
                    </button>
                  </div>
                </div>

                <div class="question-block question-block--card question-block--wide">
                  <div class="question-label">
                    <span>蛋白质食物摄入</span>
                    <small>鱼、蛋、瘦肉、豆制品、奶类等</small>
                  </div>
                  <div class="scale-options scale-options--four">
                    <button
                      v-for="option in [
                        { value: 'LOW', label: '偏少' },
                        { value: 'ADEQUATE', label: '每餐都有' },
                        { value: 'HIGH', label: '较多' },
                        { value: 'UNSURE', label: '不太确定' },
                      ] as const"
                      :key="option.value"
                      type="button"
                      :class="{ 'scale-option--selected': form.proteinIntakeLevel === option.value }"
                      :aria-pressed="form.proteinIntakeLevel === option.value"
                      @click="form.proteinIntakeLevel = option.value"
                    >
                      {{ option.label }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div v-else-if="localStep === 'HEALTH'" key="health" class="step-panel">
              <div class="step-heading">
                <h2>最后确认健康安全边界</h2>
                <p>这些信息只用于判断通用热量公式是否适用，不会用于诊断，也不会在非会员预览中公开。</p>
              </div>

              <div class="health-flag-grid">
                <button
                  v-for="option in healthFlagOptions"
                  :key="option.value"
                  type="button"
                  class="health-flag-card"
                  :class="{
                    'health-flag-card--selected': form.healthFlags.includes(option.value),
                    'health-flag-card--none': option.value === 'NONE',
                  }"
                  :aria-pressed="form.healthFlags.includes(option.value)"
                  @click="toggleHealthFlag(option.value)"
                >
                  <span class="health-flag-card__check">
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="M5 10.5 8.2 14 15 7" />
                    </svg>
                  </span>
                  <span>
                    <strong>{{ option.title }}</strong>
                    <small>{{ option.detail }}</small>
                  </span>
                </button>
              </div>

              <div class="inline-note">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 10v6M12 7h.01" />
                </svg>
                如选择任意健康因素，系统只提供日常消耗参考，不生成热量缺口、增重盈余或目标日期预测。
              </div>
            </div>

            <div v-else key="review" class="step-panel">
              <div class="step-heading">
                <h2>最后确认一下</h2>
                <p>提交后，服务端会计算完整结果并锁定本次输入快照。</p>
              </div>

              <div class="review-list">
                <article>
                  <div>
                    <span>生理性别与目标</span>
                    <strong>
                      {{ form.sex ? sexLabels[form.sex] : '未填写' }} ·
                      {{ form.goal ? goalLabels[form.goal] : '未填写' }}
                    </strong>
                  </div>
                  <button type="button" @click="editFromReview('PROFILE')">修改</button>
                </article>
                <article>
                  <div>
                    <span>身体数据</span>
                    <strong>
                      {{ form.ageYears }} 岁 · {{ form.heightCm }} cm ·
                      {{ form.weightKg }} → {{ form.targetWeightKg }} kg
                    </strong>
                  </div>
                  <button type="button" @click="editFromReview('BODY')">修改</button>
                </article>
                <article>
                  <div>
                    <span>运动节奏</span>
                    <strong>
                      每周运动 {{ form.exerciseDaysPerWeek ?? 0 }} 天 · 力量
                      {{ form.strengthDaysPerWeek }} 天
                    </strong>
                  </div>
                  <button type="button" @click="editFromReview('ACTIVITY')">修改</button>
                </article>
                <article>
                  <div>
                    <span>睡眠与恢复</span>
                    <strong>
                      睡眠 {{ form.sleepHours }} 小时 · 压力
                      {{ ['', '很低', '较低', '一般', '较高', '很高'][form.stressLevel] }}
                    </strong>
                  </div>
                  <button type="button" @click="editFromReview('LIFESTYLE')">修改</button>
                </article>
                <article>
                  <div>
                    <span>饮食结构</span>
                    <strong>
                      蔬果{{ form.vegetableFruitLevel === 'LOW' ? '偏少' : form.vegetableFruitLevel === 'MEDIUM' ? '一般' : '较充足' }} ·
                      含糖饮料 {{ form.sugaryDrinksPerWeek }} 次 / 周
                    </strong>
                  </div>
                  <button type="button" @click="editFromReview('NUTRITION')">修改</button>
                </article>
                <article>
                  <div>
                    <span>健康安全因素</span>
                    <strong>
                      {{ form.healthFlags.includes('NONE') ? '无特别说明' : `${form.healthFlags.length} 项需要关注` }}
                    </strong>
                  </div>
                  <button type="button" @click="editFromReview('HEALTH')">修改</button>
                </article>
              </div>

              <label class="consent-line">
                <input type="checkbox" checked />
                <span>
                  我理解这是一般健康信息估算，不替代医生、营养师或专业医疗建议。
                </span>
              </label>
            </div>
          </Transition>

          <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>

          <div class="assessment-actions">
            <button
              v-if="localStep !== 'PROFILE'"
              type="button"
              class="button button--ghost"
              :disabled="store.saving"
              @click="goBack"
            >
              上一步
            </button>
            <span v-else></span>

            <button
              v-if="localStep !== 'REVIEW'"
              type="button"
              class="button button--primary"
              :disabled="!canSaveCurrentStep || store.saving"
              @click="saveCurrentStep"
            >
              {{ store.saving ? '保存中…' : '保存并继续' }}
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 10h11M11 5l5 5-5 5" />
              </svg>
            </button>
            <button
              v-else
              type="button"
              class="button button--primary"
              :disabled="store.saving"
              @click="submit"
            >
              {{ store.saving ? '正在生成报告…' : '提交并生成报告' }}
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 10h11M11 5l5 5-5 5" />
              </svg>
            </button>
          </div>
        </template>
      </section>
    </main>
  </div>
</template>
