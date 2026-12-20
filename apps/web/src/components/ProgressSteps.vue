<script setup lang="ts">
import type { AssessmentStep } from '../types';

const props = defineProps<{
  current: AssessmentStep;
}>();

const steps = [
  { id: 'PROFILE', number: '01', label: '你的目标' },
  { id: 'BODY', number: '02', label: '身体数据' },
  { id: 'ACTIVITY', number: '03', label: '运动节奏' },
  { id: 'LIFESTYLE', number: '04', label: '睡眠与压力' },
  { id: 'NUTRITION', number: '05', label: '饮食结构' },
  { id: 'HEALTH', number: '06', label: '健康边界' },
  { id: 'REVIEW', number: '07', label: '确认评估' },
] as const;

function indexFor(step: AssessmentStep) {
  if (step === 'DONE') return steps.length;
  return steps.findIndex((item) => item.id === step);
}

function stateFor(step: (typeof steps)[number]['id']) {
  const currentIndex = indexFor(props.current);
  const stepIndex = indexFor(step);
  if (stepIndex < currentIndex) return 'done';
  if (stepIndex === currentIndex) return 'active';
  return 'upcoming';
}
</script>

<template>
  <ol class="progress-steps" aria-label="测评进度">
    <li
      v-for="step in steps"
      :key="step.id"
      class="progress-step"
      :class="`progress-step--${stateFor(step.id)}`"
      :aria-current="stateFor(step.id) === 'active' ? 'step' : undefined"
    >
      <span class="progress-step__number">{{ step.number }}</span>
      <span class="progress-step__label">{{ step.label }}</span>
    </li>
  </ol>
</template>
