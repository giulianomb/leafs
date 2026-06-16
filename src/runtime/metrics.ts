import type {
  MetricBaseline,
  MetricPayload,
  MetricSnapshot,
  MetricsData,
  PanelSchema,
  PreferenceTree,
  PreferenceValue,
  SustainabilityImpact,
} from '../types/schema.types';
import { findMappedValue, getAllControls, getByPath } from './preferences';

export const DEFAULT_METRIC_BASELINE: MetricBaseline = {
  requestsPerHour: 420,
  dataKBPerHour: 18_000,
  energyWhPerRequest: 0.12,
  energyWhPerDataKB: 0.002,
  carbonGramPerWh: 0.09,
  maxMeasurementHours: 1,
  version: 'leafs-default-v1',
};

let lastMeasuredAt = Date.now();

export function resetMetricClock(now = Date.now()): void {
  lastMeasuredAt = now;
}

export function calculateMetricSnapshot(
  schema: PanelSchema,
  preferences: PreferenceTree,
  now = Date.now(),
  baselineOverrides: Partial<MetricBaseline> = {}
): MetricSnapshot {
  const baseline = { ...DEFAULT_METRIC_BASELINE, ...baselineOverrides };
  const rawElapsedHours = Math.max(0, (now - lastMeasuredAt) / 3_600_000);
  const elapsedHours = Math.min(rawElapsedHours, Math.max(0, baseline.maxMeasurementHours));
  lastMeasuredAt = now;

  const impact = getAllControls(schema).reduce(
    (acc, control) => {
      if (!control.impact) return acc;
      const currentValue = getCurrentControlValue(control, preferences);
      const defaultValue = getDefaultControlValue(control);
      if (JSON.stringify(currentValue) === JSON.stringify(defaultValue)) return acc;

      const resolvedImpact = resolveImpact(control.impact, currentValue);
      acc.requestsReduction += resolvedImpact.requestsReduction ?? 0;
      acc.dataReduction += resolvedImpact.dataReduction ?? 0;
      acc.energyWh += resolvedImpact.energyWh ?? 0;
      return acc;
    },
    { requestsReduction: 0, dataReduction: 0, energyWh: 0 }
  );

  const requestReduction = clamp(impact.requestsReduction, 0, 0.9);
  const dataReduction = clamp(impact.dataReduction, 0, 0.9);
  const avoidedRequests = baseline.requestsPerHour * elapsedHours * requestReduction;
  const avoidedDataKB = baseline.dataKBPerHour * elapsedHours * dataReduction;
  const requestEnergyWh = avoidedRequests * baseline.energyWhPerRequest;
  const dataEnergyWh = avoidedDataKB * baseline.energyWhPerDataKB;
  const directEnergyWh = impact.energyWh * elapsedHours;
  const energyWh = requestEnergyWh + dataEnergyWh + directEnergyWh;
  const baselineEnergyWh = baseline.requestsPerHour * baseline.energyWhPerRequest
    + baseline.dataKBPerHour * baseline.energyWhPerDataKB;
  const weightedEfficiency = baselineEnergyWh > 0
    ? ((baseline.requestsPerHour * baseline.energyWhPerRequest * requestReduction)
      + (baseline.dataKBPerHour * baseline.energyWhPerDataKB * dataReduction))
      / baselineEnergyWh
    : 0;

  return {
    carbon: roundMetric(energyWh * baseline.carbonGramPerWh),
    requests: roundMetric(avoidedRequests),
    dataKB: roundMetric(avoidedDataKB),
    energyWh: roundMetric(energyWh),
    efficiencyPercent: roundMetric(clamp(weightedEfficiency, 0, 0.9) * 100),
    source: 'simulated',
    durationHours: roundMetric(elapsedHours),
    requestReductionRate: roundMetric(requestReduction),
    dataReductionRate: roundMetric(dataReduction),
    baselineVersion: baseline.version,
  };
}

export function metricPayloadToPanelMetrics(
  latest: MetricSnapshot,
  payload?: MetricPayload | MetricsData | void
): MetricsData {
  const fallback = snapshotToMetricsData(latest);
  if (!payload) return fallback;
  if (!isMetricPayload(payload)) return payload;

  return {
    carbon: payload.latest.carbon,
    requests: payload.latest.requests,
    dataKB: payload.latest.dataKB,
    energyWh: payload.latest.energyWh,
    efficiencyPercent: payload.latest.efficiencyPercent,
    userAggregateCarbon: payload.userAggregate?.carbon,
    userAggregateRequests: payload.userAggregate?.requests,
    userAggregateDataKB: payload.userAggregate?.dataKB,
    userAggregateEnergyWh: payload.userAggregate?.energyWh,
    userMeasurementCount: payload.userAggregate?.measurementCount,
    globalAggregateCarbon: payload.globalAggregate?.carbon,
    globalAggregateRequests: payload.globalAggregate?.requests,
    globalAggregateDataKB: payload.globalAggregate?.dataKB,
    globalAggregateEnergyWh: payload.globalAggregate?.energyWh,
    globalMeasurementCount: payload.globalAggregate?.measurementCount,
  };
}

function snapshotToMetricsData(snapshot: MetricSnapshot): MetricsData {
  return {
    carbon: snapshot.carbon,
    requests: snapshot.requests,
    dataKB: snapshot.dataKB,
    energyWh: snapshot.energyWh,
    efficiencyPercent: snapshot.efficiencyPercent,
  };
}

function getCurrentControlValue(
  control: ReturnType<typeof getAllControls>[number],
  preferences: PreferenceTree
): PreferenceValue | undefined {
  if (control.bind) {
    return getByPath(preferences, control.bind, getDefaultControlValue(control));
  }

  return findMappedValue(control, preferences);
}

function getDefaultControlValue(
  control: ReturnType<typeof getAllControls>[number]
): PreferenceValue | undefined {
  const controlValue = 'value' in control ? control.value as PreferenceValue | undefined : undefined;
  return control.defaultValue ?? controlValue;
}

function resolveImpact(
  impact: SustainabilityImpact,
  currentValue: PreferenceValue | undefined
): SustainabilityImpact {
  const valueImpact = impact.byValue?.[String(currentValue)];
  if (!valueImpact) {
    const { byValue: _byValue, ...baseImpact } = impact;
    return baseImpact;
  }

  return {
    requestsReduction: valueImpact.requestsReduction ?? impact.requestsReduction,
    dataReduction: valueImpact.dataReduction ?? impact.dataReduction,
    energyWh: valueImpact.energyWh ?? impact.energyWh,
  };
}

function isMetricPayload(payload: MetricPayload | MetricsData): payload is MetricPayload {
  return typeof payload.latest === 'object'
    && payload.latest !== null
    && 'carbon' in payload.latest;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundMetric(value: number): number {
  return Number(value.toFixed(2));
}
