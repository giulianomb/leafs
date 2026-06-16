import type {
  ControlSchema,
  MetricsAdapter,
  MetricsData,
  PanelSchema,
  PreferencePatch,
  PreferencesAdapter,
  PreferenceTree,
  PreferenceValue,
} from '../types/schema.types';
import {
  buildDefaultsFromSchema,
  findControl,
  getByPath,
  hydrateSchema,
  mergePreferences,
  normalizeAdapterPayload,
} from './preferences';
import {
  calculateMetricSnapshot,
  metricPayloadToPanelMetrics,
  resetMetricClock,
} from './metrics';

interface LeafsRuntimeOptions {
  schema: PanelSchema;
  userId?: string | number | null;
  preferences?: PreferencesAdapter;
  metrics?: MetricsAdapter;
  initialProfileId?: string | null;
  onSchemaChange?: (schema: PanelSchema, activeProfileId: string | null) => void;
  onMetricsChange?: (metrics: MetricsData) => void;
}

const CACHE_PREFIX = 'leafs.preferences';
const EMPTY_METRIC_SNAPSHOT = {
  carbon: 0,
  requests: 0,
  dataKB: 0,
  energyWh: 0,
  efficiencyPercent: 0,
  source: 'aggregate',
} as const;

export class LeafsRuntime {
  private sourceSchema: PanelSchema;
  private preferences: PreferenceTree = {};
  private activeProfileId: string | null;
  private loadPromise: Promise<void> | null = null;
  private metricsPromise: Promise<MetricsData> | null = null;

  constructor(private readonly options: LeafsRuntimeOptions) {
    this.sourceSchema = options.schema;
    this.activeProfileId = options.initialProfileId ?? null;
  }

  async initialize(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = (async () => {
      const defaults = mergePreferences(
        buildDefaultsFromSchema(this.sourceSchema),
        this.options.preferences?.defaults ?? {}
      );

      const cached = this.loadCache();
      this.preferences = mergePreferences(defaults, cached);

      if (this.options.preferences?.load) {
        const remote = normalizeAdapterPayload(await this.options.preferences.load());
        this.preferences = mergePreferences(defaults, remote.preferences);
        this.activeProfileId = remote.activeProfileId ?? this.activeProfileId;
        this.saveCache();
      }

      resetMetricClock();
      await this.loadAggregateMetrics();
    })();

    return this.loadPromise;
  }

  getSchema(): PanelSchema {
    return hydrateSchema(this.sourceSchema, this.preferences);
  }

  getActiveProfileId(): string | null {
    return this.activeProfileId;
  }

  getPreferences(): PreferenceTree {
    return this.preferences;
  }

  get<T = PreferenceValue>(path: string, fallback?: T): T {
    return getByPath<T>(this.preferences, path, fallback);
  }

  enabled(path: string): boolean {
    return Boolean(this.get(path, false));
  }

  number(path: string, fallback = 0): number {
    const value = this.get<PreferenceValue>(path, fallback);
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  object<T extends object = PreferenceTree>(path: string, fallback = {} as T): T {
    const value = this.get<PreferenceValue>(path, fallback as PreferenceValue);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as T
      : fallback;
  }

  list<T extends PreferenceValue = PreferenceValue>(path: string, fallback: T[] = []): T[] {
    const value = this.get<PreferenceValue>(path, fallback as PreferenceValue);
    return Array.isArray(value) ? value as T[] : fallback;
  }

  table(path: string): PreferenceTree {
    return this.object<PreferenceTree>(path, {});
  }

  async applyControl(controlId: string, value: boolean | number | string): Promise<PreferencePatch | null> {
    const patch = this.buildControlPatch(controlId, value);
    if (!patch) return null;
    await this.applyPatch(patch);
    return patch;
  }

  async applyControls(commands: Array<{ controlId: string; value: boolean | number | string }>): Promise<PreferencePatch | null> {
    const patch = commands.reduce<PreferencePatch>((acc, command) => {
      const controlPatch = this.buildControlPatch(command.controlId, command.value);
      return controlPatch ? mergePreferences(acc, controlPatch) : acc;
    }, {});

    if (Object.keys(patch).length === 0) return null;

    await this.applyPatch(patch);
    return patch;
  }

  async applyProfile(profileId: string): Promise<PreferencePatch | null> {
    const profile = this.sourceSchema.profiles.find(item => item.id === profileId);
    if (!profile) return null;

    const patch: PreferencePatch = { ...(profile.preset ?? {}) };
    const previousProfileId = this.activeProfileId;
    this.activeProfileId = profileId;
    if (previousProfileId !== profileId) {
      patch.activeProfileId = profileId;
    }
    await this.applyPatch(patch);
    return patch;
  }

  async applyPatch(patch: PreferencePatch): Promise<void> {
    const nextPreferences = mergePreferences(this.preferences, patch);
    if (preferencesEqual(this.preferences, nextPreferences)) return;

    this.preferences = nextPreferences;
    this.saveCache();

    if (this.options.preferences?.save) {
      const response = normalizeAdapterPayload(
        await this.options.preferences.save(patch, this.preferences)
      );
      if (Object.keys(response.preferences).length > 0) {
        this.preferences = mergePreferences(this.preferences, response.preferences);
      }
      this.activeProfileId = response.activeProfileId ?? this.activeProfileId;
      this.saveCache();
    }

    this.notifySchemaChange();
  }

  async publishMetrics(): Promise<MetricsData> {
    if (this.metricsPromise) return this.metricsPromise;

    this.metricsPromise = (async () => {
      const latest = calculateMetricSnapshot(
        this.sourceSchema,
        this.preferences,
        Date.now(),
        this.options.metrics?.baseline
      );
      let metrics: MetricsData = {
        carbon: latest.carbon,
        requests: latest.requests,
        dataKB: latest.dataKB,
        energyWh: latest.energyWh,
        efficiencyPercent: latest.efficiencyPercent,
      };

      if (this.options.metrics?.save) {
        const payload = await this.options.metrics.save(latest);
        metrics = metricPayloadToPanelMetrics(latest, payload);
      }

      this.options.onMetricsChange?.(metrics);
      return metrics;
    })();

    try {
      return await this.metricsPromise;
    } finally {
      this.metricsPromise = null;
    }
  }

  private async loadAggregateMetrics(): Promise<void> {
    if (!this.options.metrics?.loadAggregate) return;

    const payload = await this.options.metrics.loadAggregate();
    if (!payload) return;

    this.options.onMetricsChange?.(metricPayloadToPanelMetrics(EMPTY_METRIC_SNAPSHOT, payload));
  }

  private notifySchemaChange(): void {
    this.options.onSchemaChange?.(this.getSchema(), this.activeProfileId);
  }

  private buildControlPatch(
    controlId: string,
    value: boolean | number | string
  ): PreferencePatch | null {
    const control = findControl(this.sourceSchema, controlId);
    if (!control) return null;

    if (control.valueMap) {
      return control.valueMap[String(value)] ?? null;
    }

    if (!control.bind) return null;

    return {
      [control.bind]: normalizeControlValue(control, value),
    };
  }

  private loadCache(): PreferenceTree {
    if (!this.options.userId || typeof localStorage === 'undefined') return {};

    const cached = localStorage.getItem(this.cacheKey());
    if (!cached) return {};

    try {
      return JSON.parse(cached) as PreferenceTree;
    } catch {
      return {};
    }
  }

  private saveCache(): void {
    if (!this.options.userId || typeof localStorage === 'undefined') return;
    localStorage.setItem(this.cacheKey(), JSON.stringify(this.preferences));
  }

  private cacheKey(): string {
    return `${CACHE_PREFIX}.${this.options.userId}`;
  }
}

let currentRuntime: LeafsRuntime | null = null;

export function setCurrentRuntime(runtime: LeafsRuntime | null): void {
  currentRuntime = runtime;
}

export const LeafsPolicy = {
  get<T = PreferenceValue>(path: string, fallback?: T): T {
    return currentRuntime?.get<T>(path, fallback) ?? fallback as T;
  },

  enabled(path: string): boolean {
    return currentRuntime?.enabled(path) ?? false;
  },

  number(path: string, fallback = 0): number {
    return currentRuntime?.number(path, fallback) ?? fallback;
  },

  object<T extends object = PreferenceTree>(path: string, fallback = {} as T): T {
    return currentRuntime?.object<T>(path, fallback) ?? fallback;
  },

  list<T extends PreferenceValue = PreferenceValue>(path: string, fallback: T[] = []): T[] {
    return currentRuntime?.list<T>(path, fallback) ?? fallback;
  },

  table(path: string): PreferenceTree {
    return currentRuntime?.table(path) ?? {};
  },

  preferences(): PreferenceTree {
    return currentRuntime?.getPreferences() ?? {};
  },
} as const;

function normalizeControlValue(
  control: ControlSchema,
  value: boolean | number | string
): PreferenceValue {
  const defaultValue = control.defaultValue;

  if (typeof defaultValue === 'number') {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : value;
  }

  if (typeof defaultValue === 'boolean') {
    if (typeof value === 'string') {
      return value === 'true';
    }
    return Boolean(value);
  }

  return value;
}

function preferencesEqual(left: PreferenceTree, right: PreferenceTree): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
