// ─────────────────────────────────────────────────────────────────────────────
// schema.types.ts
// ─────────────────────────────────────────────────────────────────────────────

// ── Controles atômicos ────────────────────────────────────────────────────────

interface BaseControl {
  id: string;
  label: string;
  description?: string;
  bind?: string;
  defaultValue?: PreferenceValue;
  impact?: SustainabilityImpact;
  valueMap?: Record<string, PreferencePatch>;
}

export interface ToggleControl extends BaseControl {
  type: 'toggle';
  value?: boolean;
}

export interface SliderControl extends BaseControl {
  type: 'slider';
  value?: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}

export interface SelectControl extends BaseControl {
  type: 'select';
  value?: string;
  options: Array<{ value: string; label: string }>;
}

export interface ActionControl extends BaseControl {
  type: 'action';
}

export type ControlSchema =
  | ToggleControl
  | SliderControl
  | SelectControl
  | ActionControl;

// ── Perfis ────────────────────────────────────────────────────────────────────
// Perfis podem apontar controles por ID (modelo preferencial) ou carregar
// controles inline para compatibilidade retroativa.

export interface ProfileSchema {
  id: string;
  name: string;
  description: string;
  icon?: string;
  efficiencyLabel?: string;  // ex: "33% mais eficiente"
  preset?: PreferencePatch;
  controlIds?: string[];
  controls?: ControlSchema[];
}

// ── Categorias (opcionais) ───────────────────────────────────────────────────
// São agrupamentos/labels de UI para organização e navegação quando necessário.

export interface CategorySchema {
  id: string;
  name: string;
  icon?: string;
  controlIds?: string[];
  controls?: ControlSchema[];
}

// ── Schema raiz ───────────────────────────────────────────────────────────────

export interface PanelSchema {
  profiles: ProfileSchema[];
  controls?: ControlSchema[];
  categories?: CategorySchema[];
}

// ── Métricas ──────────────────────────────────────────────────────────────────

export interface MetricsData {
  carbon?: number;
  requests?: number;
  dataKB?: number;
  [key: string]: number | undefined;
}

// ── Runtime declarativo ──────────────────────────────────────────────────────

export type PreferencePrimitive = string | number | boolean | null;
export type PreferenceValue =
  | PreferencePrimitive
  | PreferenceValue[]
  | { [key: string]: PreferenceValue };
export type PreferencePatch = Record<string, PreferenceValue>;
export type PreferenceTree = Record<string, PreferenceValue>;

export interface SustainabilityImpact {
  requestsReduction?: number;
  dataReduction?: number;
  energyWh?: number;
  byValue?: Record<string, SustainabilityImpact>;
}

export interface MetricBaseline {
  requestsPerHour: number;
  dataKBPerHour: number;
  energyWhPerRequest: number;
  energyWhPerDataKB: number;
  carbonGramPerWh: number;
  maxMeasurementHours: number;
  version?: string;
}

export interface MetricSnapshot {
  carbon: number;
  requests: number;
  dataKB: number;
  energyWh: number;
  efficiencyPercent: number;
  source?: string;
  durationHours?: number;
  requestReductionRate?: number;
  dataReductionRate?: number;
  baselineVersion?: string;
}

export interface MetricAggregate {
  carbon: number;
  requests: number;
  dataKB: number;
  energyWh: number;
  measurementCount: number;
}

export interface MetricPayload {
  latest: MetricSnapshot;
  userAggregate?: MetricAggregate;
  globalAggregate?: MetricAggregate;
}

export interface PreferencesAdapter {
  defaults?: PreferenceTree;
  load?: () => Promise<PreferenceTree | { preferences?: PreferenceTree; activeProfileId?: string | null }>;
  save?: (patch: PreferencePatch, preferences: PreferenceTree) => Promise<PreferenceTree | { preferences?: PreferenceTree; activeProfileId?: string | null } | void>;
}

export interface MetricsAdapter {
  save?: (snapshot: MetricSnapshot) => Promise<MetricPayload | MetricsData | void>;
  loadAggregate?: () => Promise<MetricPayload | MetricsData | void>;
  baseline?: Partial<MetricBaseline>;
}

// ── Estado interno ────────────────────────────────────────────────────────────

export type PanelScreen = 'onboarding' | 'controls' | 'dashboard';

export interface PanelState {
  currentScreen: PanelScreen;
  schema: PanelSchema;
  hostApp?: HostAppConfig;
  metrics: MetricsData | null;
  selectedProfile: string | null;
  activeCategory: string | null;
}

// ── Opções de inicialização ───────────────────────────────────────────────────

export type PanelPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export type TriggerMode = 'internal' | 'external' | 'both' | 'none';
export type ExternalTriggerTarget = string | HTMLElement;
export type TriggerBehavior = 'toggle' | 'open' | 'close';
export type SimplePanelTrigger =
  | TriggerMode
  | ExternalTriggerTarget;

export interface PanelTriggerOptions {
  mode?: TriggerMode;
  externalTargets?: ExternalTriggerTarget | ExternalTriggerTarget[];
  externalEvent?: keyof DocumentEventMap;
  behavior?: TriggerBehavior;
}

export interface PanelOptions {
  position?: PanelPosition;
  schema?: PanelSchema;
  schemaProvider?: () => PanelSchema | Promise<PanelSchema>;
  userId?: string | number | null;
  preferences?: PreferencesAdapter;
  metrics?: MetricsAdapter;
  trigger?: PanelTriggerOptions | SimplePanelTrigger;
  listeners?: PanelListeners;
  hostApp?: HostAppConfig;
  initialProfileId?: string | null;
}

export interface PanelListeners {
  onCommand?: (detail: { controlId: string; value: boolean | number | string }) => void;
  onCommands?: (detail: { commands: Array<{ controlId: string; value: boolean | number | string }>; patch?: PreferencePatch | null }) => void;
  onProfileSelected?: (detail: { profileId: string }) => void;
}

export interface HostAppConfig {
  appName?: string;
  organizationName?: string;
  websiteUrl?: string;
}
