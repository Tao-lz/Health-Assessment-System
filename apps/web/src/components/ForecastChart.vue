<script setup lang="ts">
import { computed } from 'vue';
import type { ForecastPoint } from '../types';

const props = defineProps<{
  points: ForecastPoint[];
}>();

const width = 720;
const height = 280;
const padding = { left: 44, right: 24, top: 24, bottom: 40 };

const chart = computed(() => {
  const values = props.points.map((point) => point.weightKg);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const spread = Math.max(rawMax - rawMin, 2);
  const min = rawMin - spread * 0.15;
  const max = rawMax + spread * 0.15;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const coordinates = props.points.map((point, index) => {
    const ratio = props.points.length <= 1 ? 0 : index / (props.points.length - 1);
    const x = padding.left + ratio * plotWidth;
    const y =
      padding.top + ((max - point.weightKg) / Math.max(max - min, 1)) * plotHeight;
    return { ...point, x, y };
  });

  const linePath = coordinates
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
  const areaPath = coordinates.length
    ? `${linePath} L ${coordinates.at(-1)!.x} ${height - padding.bottom} L ${
        coordinates[0]!.x
      } ${height - padding.bottom} Z`
    : '';

  return {
    coordinates,
    linePath,
    areaPath,
    min,
    max,
  };
});

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(
    new Date(`${date}T00:00:00Z`),
  );
</script>

<template>
  <div v-if="points.length" class="forecast-chart">
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      aria-label="目标体重预测曲线"
    >
      <defs>
        <linearGradient id="forecast-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#99bca4" stop-opacity=".45" />
          <stop offset="100%" stop-color="#99bca4" stop-opacity="0" />
        </linearGradient>
      </defs>
      <line
        v-for="line in 3"
        :key="line"
        :x1="padding.left"
        :x2="width - padding.right"
        :y1="padding.top + ((line - 1) / 2) * (height - padding.top - padding.bottom)"
        :y2="padding.top + ((line - 1) / 2) * (height - padding.top - padding.bottom)"
        class="forecast-chart__grid"
      />
      <path :d="chart.areaPath" fill="url(#forecast-area)" />
      <path :d="chart.linePath" class="forecast-chart__line" />
      <g v-for="(point, index) in chart.coordinates" :key="point.date">
        <circle
          v-if="index === 0 || index === chart.coordinates.length - 1"
          :cx="point.x"
          :cy="point.y"
          r="5"
          class="forecast-chart__point"
        />
        <text
          v-if="
            index === 0 ||
            index === chart.coordinates.length - 1 ||
            index === Math.floor(chart.coordinates.length / 2)
          "
          :x="point.x"
          :y="height - 14"
          :text-anchor="
            index === 0
              ? 'start'
              : index === chart.coordinates.length - 1
                ? 'end'
                : 'middle'
          "
          class="forecast-chart__label"
        >
          {{ formatDate(point.date) }}
        </text>
        <text
          v-if="index === 0 || index === chart.coordinates.length - 1"
          :x="index === 0 ? point.x + 10 : point.x - 10"
          :y="point.y + (index === 0 ? -12 : -12)"
          :text-anchor="index === 0 ? 'start' : 'end'"
          class="forecast-chart__value"
        >
          {{ point.weightKg.toFixed(1) }} kg
        </text>
      </g>
    </svg>
  </div>
  <div v-else class="forecast-chart forecast-chart--empty">
    当前目标不生成体重趋势曲线
  </div>
</template>
