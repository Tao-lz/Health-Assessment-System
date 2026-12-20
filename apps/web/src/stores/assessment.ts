import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../lib/api';
import type {
  AlcoholFrequency,
  Assessment,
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

export const useAssessmentStore = defineStore('assessment', () => {
  const assessment = ref<Assessment | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);

  async function resumeOrStart() {
    loading.value = true;
    error.value = null;
    try {
      await api.ensureSession();
      assessment.value =
        (await api.currentAssessment()) ?? (await api.createAssessment());
      return assessment.value;
    } catch (cause) {
      error.value =
        cause instanceof Error ? cause.message : '无法载入测评，请稍后重试。';
      throw cause;
    } finally {
      loading.value = false;
    }
  }

  async function saveProfile(
    sex: Sex,
    goal: HealthGoal,
    planExperience: PlanExperience,
    focusAreas: FocusArea[],
  ) {
    if (!assessment.value) throw new Error('测评尚未初始化。');
    saving.value = true;
    try {
      assessment.value = await api.saveProfile(assessment.value.id, {
        sex,
        goal,
        planExperience,
        focusAreas,
        expectedRevision: assessment.value.revision,
      });
      return assessment.value;
    } finally {
      saving.value = false;
    }
  }

  async function saveBody(body: {
    ageYears: number;
    heightCm: number;
    weightKg: number;
    targetWeightKg: number;
  }) {
    if (!assessment.value) throw new Error('测评尚未初始化。');
    saving.value = true;
    try {
      assessment.value = await api.saveBody(assessment.value.id, {
        ...body,
        expectedRevision: assessment.value.revision,
      });
      return assessment.value;
    } finally {
      saving.value = false;
    }
  }

  async function saveActivity(body: {
    exerciseDaysPerWeek: number;
    strengthDaysPerWeek: number;
    dailyStepsBand: DailyStepsBand;
  }) {
    if (!assessment.value) throw new Error('测评尚未初始化。');
    saving.value = true;
    try {
      assessment.value = await api.saveActivity(assessment.value.id, {
        ...body,
        expectedRevision: assessment.value.revision,
      });
      return assessment.value;
    } finally {
      saving.value = false;
    }
  }

  async function saveLifestyle(body: {
    sleepHours: number;
    sleepQuality: SleepQuality;
    stressLevel: number;
    energyLevel: EnergyLevel;
    smokingStatus: SmokingStatus;
    alcoholFrequency: AlcoholFrequency;
  }) {
    if (!assessment.value) throw new Error('测评尚未初始化。');
    saving.value = true;
    try {
      assessment.value = await api.saveLifestyle(assessment.value.id, {
        ...body,
        expectedRevision: assessment.value.revision,
      });
      return assessment.value;
    } finally {
      saving.value = false;
    }
  }

  async function saveNutrition(body: {
    vegetableFruitLevel: VegetableFruitLevel;
    sugaryDrinksPerWeek: number;
    breakfastFrequency: BreakfastFrequency;
    proteinIntakeLevel: ProteinIntakeLevel;
  }) {
    if (!assessment.value) throw new Error('测评尚未初始化。');
    saving.value = true;
    try {
      assessment.value = await api.saveNutrition(assessment.value.id, {
        ...body,
        expectedRevision: assessment.value.revision,
      });
      return assessment.value;
    } finally {
      saving.value = false;
    }
  }

  async function saveHealth(healthFlags: HealthFlag[]) {
    if (!assessment.value) throw new Error('测评尚未初始化。');
    saving.value = true;
    try {
      assessment.value = await api.saveHealth(assessment.value.id, {
        healthFlags,
        expectedRevision: assessment.value.revision,
      });
      return assessment.value;
    } finally {
      saving.value = false;
    }
  }

  async function submit() {
    if (!assessment.value) throw new Error('测评尚未初始化。');
    saving.value = true;
    try {
      const submitted = await api.submitAssessment(
        assessment.value.id,
        assessment.value.revision,
      );
      assessment.value = submitted.assessment;
      return submitted.presented;
    } finally {
      saving.value = false;
    }
  }

  return {
    assessment,
    loading,
    saving,
    error,
    resumeOrStart,
    saveProfile,
    saveBody,
    saveActivity,
    saveLifestyle,
    saveNutrition,
    saveHealth,
    submit,
  };
});
