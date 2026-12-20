import type {
  AlcoholFrequency,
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
} from './assessment.js';

export const ALGORITHM_VERSION = 'wellness-v2';

export interface HealthInput {
  sex: Sex;
  goal: HealthGoal;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  exerciseDaysPerWeek: number;
  strengthDaysPerWeek: number;
  dailyStepsBand: DailyStepsBand;
  sleepHours: number;
  sleepQuality: SleepQuality;
  stressLevel: number;
  energyLevel: EnergyLevel;
  smokingStatus: SmokingStatus;
  alcoholFrequency: AlcoholFrequency;
  vegetableFruitLevel: VegetableFruitLevel;
  sugaryDrinksPerWeek: number;
  breakfastFrequency: BreakfastFrequency;
  proteinIntakeLevel: ProteinIntakeLevel;
  healthFlags: HealthFlag[];
  planExperience: PlanExperience;
  focusAreas: FocusArea[];
}

export class InvalidHealthInputError extends Error {
  constructor(
    public readonly field: string,
    public readonly reason: 'REQUIRED' | 'TYPE' | 'RANGE' | 'ENUM' | 'DEDUPLICATION',
    message: string,
  ) {
    super(message);
    this.name = 'InvalidHealthInputError';
  }
}

export interface ForecastPoint {
  date: string;
  weightKg: number;
}

export interface DimensionScores {
  activity: number;
  nutrition: number;
  recovery: number;
  weight: number;
}

export type RecommendationCategory =
  | 'ACTIVITY'
  | 'NUTRITION'
  | 'SLEEP'
  | 'STRESS'
  | 'WEIGHT'
  | 'MEDICAL';

export interface Recommendation {
  code: string;
  category: RecommendationCategory;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  action: string;
}

export interface HealthResult {
  algorithmVersion: string;
  bmi: number;
  bmiCategory: 'UNDERWEIGHT' | 'NORMAL' | 'OVERWEIGHT' | 'OBESE';
  bmrKcal: number;
  tdeeKcal: number;
  recommendedIntakeMinKcal: number;
  recommendedIntakeMaxKcal: number;
  estimatedWeeklyChangeKg: number;
  estimatedTargetDate: string | null;
  forecastCurve: ForecastPoint[];
  warnings: string[];
  dimensionScores: DimensionScores;
  recommendations: Recommendation[];
}

const round = (value: number, digits = 0) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const clampScore = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const toIsoDate = (date: Date) => date.toISOString().slice(0, 10);

const addDays = (start: Date, days: number) => {
  const date = new Date(start);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
};

function assertValidHealthInput(input: HealthInput): void {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new InvalidHealthInputError('input', 'TYPE', 'Health input must be an object.');
  }

  const record = input as unknown as Record<string, unknown>;
  const requireEnum = (field: string, values: readonly string[]) => {
    const value = record[field];
    if (typeof value !== 'string') {
      throw new InvalidHealthInputError(
        field,
        value === undefined ? 'REQUIRED' : 'TYPE',
        `${field} must be a string.`,
      );
    }
    if (!values.includes(value)) {
      throw new InvalidHealthInputError(
        field,
        'ENUM',
        `${field} contains an unsupported value.`,
      );
    }
  };
  const requireNumber = (
    field: string,
    min: number,
    max: number,
    integer = false,
  ) => {
    const value = record[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new InvalidHealthInputError(
        field,
        value === undefined ? 'REQUIRED' : 'TYPE',
        `${field} must be a finite number.`,
      );
    }
    if (integer && !Number.isInteger(value)) {
      throw new InvalidHealthInputError(field, 'TYPE', `${field} must be an integer.`);
    }
    if (value < min || value > max) {
      throw new InvalidHealthInputError(
        field,
        'RANGE',
        `${field} must be between ${min} and ${max}.`,
      );
    }
  };
  const requireEnumArray = (field: string, values: readonly string[]) => {
    const value = record[field];
    if (!Array.isArray(value)) {
      throw new InvalidHealthInputError(
        field,
        value === undefined ? 'REQUIRED' : 'TYPE',
        `${field} must be an array.`,
      );
    }
    if (value.length === 0) {
      throw new InvalidHealthInputError(field, 'RANGE', `${field} cannot be empty.`);
    }
    if (value.some((item) => typeof item !== 'string' || !values.includes(item))) {
      throw new InvalidHealthInputError(field, 'ENUM', `${field} contains an unsupported value.`);
    }
    if (new Set(value).size !== value.length) {
      throw new InvalidHealthInputError(
        field,
        'DEDUPLICATION',
        `${field} cannot contain duplicate values.`,
      );
    }
    if (value.includes('NONE') && value.length > 1) {
      throw new InvalidHealthInputError(
        field,
        'ENUM',
        `${field} cannot combine NONE with other values.`,
      );
    }
  };

  requireEnum('sex', ['MALE', 'FEMALE', 'UNSPECIFIED']);
  requireEnum('goal', ['LOSE_WEIGHT', 'MAINTAIN', 'GAIN_WEIGHT']);
  requireNumber('ageYears', 18, 100, true);
  requireNumber('heightCm', 100, 250);
  requireNumber('weightKg', 30, 350);
  requireNumber('targetWeightKg', 30, 350);
  requireNumber('exerciseDaysPerWeek', 0, 7, true);
  requireNumber('strengthDaysPerWeek', 0, 7, true);
  requireEnum('dailyStepsBand', ['LOW', 'MEDIUM', 'HIGH']);
  requireNumber('sleepHours', 3, 14);
  requireEnum('sleepQuality', ['POOR', 'FAIR', 'GOOD']);
  requireNumber('stressLevel', 1, 5, true);
  requireEnum('energyLevel', ['LOW', 'MEDIUM', 'HIGH']);
  requireEnum('smokingStatus', ['NEVER', 'OCCASIONAL', 'DAILY']);
  requireEnum('alcoholFrequency', ['NEVER', 'OCCASIONAL', 'WEEKLY', 'DAILY']);
  requireEnum('vegetableFruitLevel', ['LOW', 'MEDIUM', 'HIGH']);
  requireNumber('sugaryDrinksPerWeek', 0, 21, true);
  requireEnum('breakfastFrequency', ['NEVER', 'SOMETIMES', 'USUALLY', 'DAILY']);
  requireEnum('proteinIntakeLevel', ['LOW', 'ADEQUATE', 'HIGH', 'UNSURE']);
  requireEnumArray('healthFlags', [
    'NONE',
    'PREGNANCY_OR_BREASTFEEDING',
    'CHRONIC_DISEASE',
    'EATING_DISORDER_HISTORY',
    'ON_MEDICATION',
    'RECENT_SURGERY',
  ]);
  requireEnum('planExperience', [
    'NONE',
    'TRIED_NOT_SUSTAINED',
    'CURRENTLY_CONSISTENT',
  ]);
  requireEnumArray('focusAreas', [
    'NONE',
    'STRENGTH',
    'POSTURE',
    'STRESS',
    'FLEXIBILITY',
    'ENERGY',
  ]);
}

function activityFactor(days: number): number {
  if (days <= 1) return 1.2;
  if (days <= 3) return 1.375;
  if (days <= 5) return 1.55;
  return 1.725;
}

function bmiCategory(bmi: number): HealthResult['bmiCategory'] {
  if (bmi < 18.5) return 'UNDERWEIGHT';
  if (bmi < 24) return 'NORMAL';
  if (bmi < 28) return 'OVERWEIGHT';
  return 'OBESE';
}

function calculateBmr(input: HealthInput): number {
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.ageYears;
  if (input.sex === 'MALE') return base + 5;
  if (input.sex === 'FEMALE') return base - 161;
  return base - 78;
}

function intakeFloor(sex: Sex): number {
  if (sex === 'MALE') return 1500;
  if (sex === 'FEMALE') return 1200;
  return 1350;
}

function scoreActivity(input: HealthInput): number {
  let exercise = 5;
  if (input.exerciseDaysPerWeek === 1) exercise = 15;
  else if (input.exerciseDaysPerWeek === 2) exercise = 28;
  else if (input.exerciseDaysPerWeek === 3) exercise = 38;
  else if (input.exerciseDaysPerWeek === 4 || input.exerciseDaysPerWeek === 5) {
    exercise = 45;
  } else if (input.exerciseDaysPerWeek >= 6) exercise = 42;

  let strength = 8;
  if (input.strengthDaysPerWeek === 1) strength = 20;
  else if (input.strengthDaysPerWeek >= 2) strength = 35;

  const steps =
    input.dailyStepsBand === 'HIGH'
      ? 20
      : input.dailyStepsBand === 'MEDIUM'
        ? 14
        : 7;

  return clampScore(exercise + strength + steps);
}

function scoreNutrition(input: HealthInput): number {
  const vegetables =
    input.vegetableFruitLevel === 'HIGH'
      ? 30
      : input.vegetableFruitLevel === 'MEDIUM'
        ? 20
        : 8;
  const drinks =
    input.sugaryDrinksPerWeek <= 2
      ? 25
      : input.sugaryDrinksPerWeek <= 7
        ? 17
        : input.sugaryDrinksPerWeek <= 14
          ? 9
          : 4;
  const breakfast =
    input.breakfastFrequency === 'DAILY'
      ? 25
      : input.breakfastFrequency === 'USUALLY'
        ? 21
        : input.breakfastFrequency === 'SOMETIMES'
          ? 14
          : 8;
  const protein =
    input.proteinIntakeLevel === 'ADEQUATE'
      ? 20
      : input.proteinIntakeLevel === 'HIGH'
        ? 17
        : input.proteinIntakeLevel === 'LOW'
          ? 10
          : 12;

  return clampScore(vegetables + drinks + breakfast + protein);
}

function scoreRecovery(input: HealthInput): number {
  const sleepHours =
    input.sleepHours >= 7 && input.sleepHours <= 9
      ? 40
      : input.sleepHours >= 6 && input.sleepHours <= 10
        ? 28
        : 12;
  const sleepQuality =
    input.sleepQuality === 'GOOD' ? 20 : input.sleepQuality === 'FAIR' ? 13 : 6;
  const stress =
    input.stressLevel <= 2
      ? 20
      : input.stressLevel === 3
        ? 13
        : input.stressLevel === 4
          ? 7
          : 3;
  const energy =
    input.energyLevel === 'HIGH' ? 20 : input.energyLevel === 'MEDIUM' ? 13 : 6;

  return clampScore(sleepHours + sleepQuality + stress + energy);
}

function scoreWeight(bmi: number, safetyBlocked: boolean): number {
  const categoryScore =
    bmi < 18.5 ? 60 : bmi < 24 ? 100 : bmi < 28 ? 72 : 45;
  return safetyBlocked ? Math.min(categoryScore, 55) : categoryScore;
}

function recommendation(
  code: string,
  category: RecommendationCategory,
  priority: Recommendation['priority'],
  title: string,
  description: string,
  action: string,
): Recommendation {
  return { code, category, priority, title, description, action };
}

function buildRecommendations(
  input: HealthInput,
  bmi: number,
  targetBmi: number,
  medicalFlags: HealthFlag[],
): Recommendation[] {
  const items: Recommendation[] = [];

  if (input.planExperience === 'TRIED_NOT_SUSTAINED') {
    items.push(
      recommendation(
        'MAKE_PLAN_SMALLER',
        'WEIGHT',
        'MEDIUM',
        '把执行门槛再降低一档',
        '你过去尝试过计划但没有长期坚持，这通常不代表意志力不足，而是计划与当时的时间、精力和生活环境不匹配。',
        '先只选择一个最容易发生的行动，例如每周两次 15 分钟训练，连续两周完成后再增加。',
      ),
    );
  } else if (input.planExperience === 'NONE') {
    items.push(
      recommendation(
        'START_WITH_ONE_HABIT',
        'WEIGHT',
        'MEDIUM',
        '先建立一个可重复的小习惯',
        '第一次系统尝试时，同时改变饮食、训练和作息容易让执行成本过高。',
        '选择一项每周能完成两次的行动，固定在具体时间和场景中，持续两周后再扩展。',
      ),
    );
  }

  if (medicalFlags.length) {
    items.push(
      recommendation(
        'MEDICAL_REVIEW',
        'MEDICAL',
        'HIGH',
        '先确认适合你的能量目标',
        '你标记了可能影响体重、营养或运动安排的健康因素，通用公式不能替代个体化评估。',
        '本报告仅保留日常消耗参考；开始减重、增重或较大强度运动前，请咨询医生或注册营养师。',
      ),
    );
  }

  if (input.smokingStatus !== 'NEVER') {
    items.push(
      recommendation(
        'SMOKING_SUPPORT',
        'MEDICAL',
        'HIGH',
        '把减少烟草作为优先事项',
        '烟草暴露会影响心血管、呼吸和运动恢复，单靠体重管理无法抵消相关风险。',
        '设定明确的戒烟日，并优先使用专业戒烟门诊或可信任的支持计划。',
      ),
    );
  }

  if (input.alcoholFrequency === 'WEEKLY' || input.alcoholFrequency === 'DAILY') {
    items.push(
      recommendation(
        'ALCOHOL_REDUCTION',
        'NUTRITION',
        'HIGH',
        '先减少饮酒频率',
        '酒精会带来额外能量，并可能影响睡眠质量、恢复和第二天的饮食选择。',
        '先安排每周至少 3 个无酒日；如难以减少或已影响健康，请寻求专业支持。',
      ),
    );
  }

  if (input.exerciseDaysPerWeek < 3 || input.dailyStepsBand === 'LOW') {
    items.push(
      recommendation(
        'BUILD_BASE_ACTIVITY',
        'ACTIVITY',
        input.dailyStepsBand === 'LOW' ? 'HIGH' : 'MEDIUM',
        '先建立可持续的日常活动',
        '当前运动频率或日常步数偏低，从少量但稳定的活动开始，比一次性增加很大运动量更容易坚持。',
        '未来两周先在现有基础上每天增加 10–15 分钟快走，每周只增加一个小目标。',
      ),
    );
  }

  if (input.strengthDaysPerWeek < 2) {
    items.push(
      recommendation(
        'ADD_STRENGTH',
        'ACTIVITY',
        'MEDIUM',
        '每周补上 2 次力量训练',
        '力量训练有助于维持肌肉和骨骼状态，也能让体重变化不只反映在秤上。',
        '从每次 15–20 分钟开始，选择深蹲、推、拉和髋部动作，两次训练间隔至少一天。',
      ),
    );
  }

  if (input.focusAreas.includes('POSTURE')) {
    items.push(
      recommendation(
        'POSTURE_BREAKS',
        'ACTIVITY',
        'MEDIUM',
        '打断久坐，比一次性拉伸更重要',
        '你希望改善体态，而长期保持同一姿势往往比缺少某一种拉伸更影响肩颈和腰背感受。',
        '每坐 60–90 分钟起身 2–3 分钟，安排肩胛后缩、髋部伸展和短距离走动；持续疼痛请就医。',
      ),
    );
  }

  if (input.focusAreas.includes('FLEXIBILITY')) {
    items.push(
      recommendation(
        'MOBILITY_BASELINE',
        'ACTIVITY',
        'MEDIUM',
        '用低强度活动度练习建立柔韧性',
        '柔韧性需要通过规律、温和且可重复的活动范围练习获得，短时间高强度拉伸往往难以坚持。',
        '每周安排 3 次、每次 8–10 分钟的肩、髋和胸椎活动练习，以无明显疼痛为边界。',
      ),
    );
  }

  if (input.vegetableFruitLevel === 'LOW') {
    items.push(
      recommendation(
        'VEGETABLE_BASE',
        'NUTRITION',
        'HIGH',
        '让蔬菜先占住餐盘',
        '蔬菜和水果摄入偏低会让膳食纤维、微量营养素和饱腹感不足。',
        '先从每天多安排 1 份蔬菜开始，午晚餐至少让蔬菜占餐盘的三分之一。',
      ),
    );
  }

  if (input.sugaryDrinksPerWeek > 7) {
    items.push(
      recommendation(
        'REDUCE_SUGARY_DRINKS',
        'NUTRITION',
        'HIGH',
        '先减少含糖饮料',
        `你每周约摄入 ${input.sugaryDrinksPerWeek} 次含糖饮料，这是较容易调整的额外能量来源。`,
        '先替换其中一半为水、无糖茶或气泡水，不要同时改变所有饮食习惯。',
      ),
    );
  }

  if (
    input.breakfastFrequency === 'NEVER' ||
    input.breakfastFrequency === 'SOMETIMES'
  ) {
    items.push(
      recommendation(
        'STABILIZE_MORNING_MEAL',
        'NUTRITION',
        input.energyLevel === 'LOW' ? 'HIGH' : 'LOW',
        '减少上午长时间空腹',
        '不一定要吃传统早餐，但如果上午容易饥饿、分心或能量低，可安排更稳定的小份早餐。',
        '优先组合蛋白质和全谷物，例如无糖乳制品或豆制品加燕麦；不饿时无需强迫进食。',
      ),
    );
  }

  if (
    input.proteinIntakeLevel === 'LOW' ||
    input.proteinIntakeLevel === 'UNSURE'
  ) {
    items.push(
      recommendation(
        'PROTEIN_DISTRIBUTION',
        'NUTRITION',
        'MEDIUM',
        '把蛋白质分到不同餐次',
        '蛋白质来源或份量不确定时，很容易只在晚餐集中摄入，不利于全天饱腹和训练恢复。',
        '午晚餐各安排约一掌心大小的鱼、蛋、瘦肉、豆制品或无糖乳制品；肾病人群请遵医嘱。',
      ),
    );
  }

  if (
    input.sleepHours < 7 ||
    input.sleepHours > 9 ||
    input.sleepQuality === 'POOR'
  ) {
    items.push(
      recommendation(
        'PROTECT_SLEEP',
        'SLEEP',
        'HIGH',
        '先把睡眠稳定下来',
        '睡眠时长或质量会直接影响食欲、精力和运动表现，也会干扰体重变化的判断。',
        '选择每天固定起床时间，并在睡前 1 小时减少强光、酒精和咖啡因；持续失眠请就医。',
      ),
    );
  }

  if (input.stressLevel >= 4) {
    items.push(
      recommendation(
        'STRESS_RECOVERY',
        'STRESS',
        'HIGH',
        '给高压力设置每日缓冲区',
        '较高压力会影响睡眠、进食节奏和恢复，此时先降低任务负荷比增加饮食限制更重要。',
        '每天安排 10 分钟慢走、呼吸或拉伸；如果压力持续影响生活，请联系心理咨询或医疗专业人员。',
      ),
    );
  } else if (input.focusAreas.includes('STRESS')) {
    items.push(
      recommendation(
        'SCHEDULED_RECOVERY',
        'STRESS',
        'MEDIUM',
        '把恢复安排进日程',
        '你希望降低压力影响，但当前压力评分并不高，重点是把恢复变成稳定习惯，而不是等到透支后再补救。',
        '每周预留 2 次 20 分钟的低强度活动或呼吸练习，并像会议一样固定时间。',
      ),
    );
  }

  if (input.energyLevel === 'LOW') {
    items.push(
      recommendation(
        'ENERGY_CHECK',
        'STRESS',
        'MEDIUM',
        '用一周记录寻找低能量的规律',
        '低能量可能与睡眠、饮食间隔、压力或健康因素有关，单凭一项数据无法判断原因。',
        '记录 7 天睡眠、餐次和能量变化；若持续加重或伴明显不适，请及时就医。',
      ),
    );
  } else if (input.focusAreas.includes('ENERGY')) {
    items.push(
      recommendation(
        'PROTECT_ENERGY_PATTERN',
        'STRESS',
        'LOW',
        '找出最能稳定精力的日常节奏',
        '当前白天精力尚可，可以继续观察睡眠、进餐间隔和运动安排中哪些因素最影响状态。',
        '连续记录一周起床时间、正餐时间和下午精力，保留最稳定的一组生活节奏。',
      ),
    );
  }

  if (
    (input.goal === 'LOSE_WEIGHT' && (bmi < 18.5 || targetBmi < 18.5)) ||
    (input.goal === 'GAIN_WEIGHT' && targetBmi > 28)
  ) {
    items.push(
      recommendation(
        'REVISE_WEIGHT_TARGET',
        'WEIGHT',
        'HIGH',
        '先调整体重目标',
        '当前目标对应的 BMI 超出成人常用健康参考区间，不适合用通用热量缺口或盈余继续推进。',
        '把阶段目标先设在更温和的范围，并与专业人员确认适合你的体重区间。',
      ),
    );
  } else if (input.goal === 'MAINTAIN') {
    items.push(
      recommendation(
        'MAINTENANCE_RHYTHM',
        'WEIGHT',
        'LOW',
        '用行为指标观察保持效果',
        '保持体重阶段不需要制造额外热量缺口，重点是让饮食、训练和睡眠形成稳定节奏。',
        '每周固定时间称重 1–2 次，更多关注步数、力量训练和精力是否稳定。',
      ),
    );
  }

  const priorityOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;
  return items
    .sort((left, right) => priorityOrder[left.priority] - priorityOrder[right.priority])
    .slice(0, 8);
}

export function calculateHealthResult(
  input: HealthInput,
  today = new Date(),
): HealthResult {
  assertValidHealthInput(input);
  const heightMeters = input.heightCm / 100;
  const bmi = input.weightKg / heightMeters ** 2;
  const targetBmi = input.targetWeightKg / heightMeters ** 2;
  const bmr = calculateBmr(input);
  const tdee = bmr * activityFactor(input.exerciseDaysPerWeek);
  const warnings: string[] = [];
  const medicalFlags = input.healthFlags.filter((flag) => flag !== 'NONE');
  const requiresMedicalSupervision = medicalFlags.length > 0;

  let dailyAdjustment = 0;
  if (input.goal === 'LOSE_WEIGHT') {
    dailyAdjustment = -Math.min(500, tdee * 0.2);
  } else if (input.goal === 'GAIN_WEIGHT') {
    dailyAdjustment = Math.min(350, tdee * 0.1);
  }

  let targetIntake = tdee + dailyAdjustment;

  if (requiresMedicalSupervision) {
    dailyAdjustment = 0;
    targetIntake = tdee;
    warnings.push(
      '你标记的健康因素需要个体化评估。本报告不提供热量缺口、增重盈余或目标日期预测。',
    );
  } else if (input.goal === 'MAINTAIN') {
    dailyAdjustment = 0;
    targetIntake = tdee;
  } else if (input.goal === 'LOSE_WEIGHT') {
    const floor = intakeFloor(input.sex);
    if (targetIntake < floor) {
      targetIntake = floor;
      dailyAdjustment = targetIntake - tdee;
    }
  }

  if (input.goal === 'LOSE_WEIGHT' && (bmi < 18.5 || targetBmi < 18.5)) {
    warnings.push(
      '当前或目标体重对应的 BMI 偏低，本报告不提供减重热量缺口与日期预测。',
    );
  }

  if (input.goal === 'GAIN_WEIGHT' && targetBmi > 28) {
    warnings.push('目标体重对应的 BMI 偏高，建议先咨询专业人员再制定增重计划。');
  }

  const weightGap = input.targetWeightKg - input.weightKg;
  const directionMatches =
    (input.goal === 'LOSE_WEIGHT' && weightGap < -0.05) ||
    (input.goal === 'GAIN_WEIGHT' && weightGap > 0.05);
  const bmiSafetyBlocked =
    (input.goal === 'LOSE_WEIGHT' && (bmi < 18.5 || targetBmi < 18.5)) ||
    (input.goal === 'GAIN_WEIGHT' && targetBmi > 28);
  const safetyBlocked = bmiSafetyBlocked || requiresMedicalSupervision;

  let estimatedTargetDate: string | null = null;
  let estimatedWeeklyChangeKg = 0;
  let forecastCurve: ForecastPoint[] = [];

  if (directionMatches && !safetyBlocked && dailyAdjustment !== 0) {
    const totalChangeKcal = Math.abs(weightGap) * 7700;
    const estimatedDays = Math.ceil(totalChangeKcal / Math.abs(dailyAdjustment));

    if (estimatedDays <= 730) {
      estimatedWeeklyChangeKg = Math.abs(dailyAdjustment * 7) / 7700;
      estimatedTargetDate = toIsoDate(addDays(today, estimatedDays));
      const interval = Math.max(1, Math.ceil(estimatedDays / 10));
      const pointDays = new Set<number>();

      for (let day = 0; day <= estimatedDays; day += interval) {
        pointDays.add(day);
      }
      pointDays.add(estimatedDays);

      forecastCurve = [...pointDays]
        .sort((left, right) => left - right)
        .map((day) => {
          const progress = estimatedDays === 0 ? 1 : day / estimatedDays;
          return {
            date: toIsoDate(addDays(today, day)),
            weightKg: round(
              input.weightKg + (input.targetWeightKg - input.weightKg) * progress,
              1,
            ),
          };
        });
    } else {
      warnings.push('按当前目标估算的周期超过两年，请考虑设置阶段性目标。');
    }
  }

  if (input.goal === 'MAINTAIN' || Math.abs(weightGap) < 0.05) {
    warnings.push('保持体重模式不生成减重或增重目标日期。');
  } else if (!directionMatches) {
    warnings.push('目标方向与所选目标不一致，请调整目标体重或目标类型。');
  }

  const rangePadding = input.goal === 'MAINTAIN' ? 80 : 100;
  const minimum = Math.max(
    input.goal === 'LOSE_WEIGHT' && !requiresMedicalSupervision
      ? intakeFloor(input.sex)
      : 900,
    targetIntake - rangePadding,
  );
  const maximum = Math.max(minimum + 40, targetIntake + rangePadding);
  const dimensionScores: DimensionScores = {
    activity: scoreActivity(input),
    nutrition: scoreNutrition(input),
    recovery: scoreRecovery(input),
    weight: scoreWeight(bmi, safetyBlocked),
  };

  return {
    algorithmVersion: ALGORITHM_VERSION,
    bmi: round(bmi, 1),
    bmiCategory: bmiCategory(bmi),
    bmrKcal: Math.round(bmr),
    tdeeKcal: Math.round(tdee),
    recommendedIntakeMinKcal: Math.round(minimum / 10) * 10,
    recommendedIntakeMaxKcal: Math.round(maximum / 10) * 10,
    estimatedWeeklyChangeKg: round(estimatedWeeklyChangeKg, 2),
    estimatedTargetDate,
    forecastCurve,
    warnings,
    dimensionScores,
    recommendations: buildRecommendations(
      input,
      bmi,
      targetBmi,
      medicalFlags,
    ),
  };
}
