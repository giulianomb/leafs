import type {
  ControlSchema,
  PanelSchema,
  PreferencePatch,
  PreferenceTree,
  PreferenceValue,
} from '../types/schema.types';

export function clonePreferences<T extends PreferenceValue | PreferenceTree | PreferencePatch>(value: T): T {
  return JSON.parse(JSON.stringify(value ?? {})) as T;
}

export function mergePreferences(base: PreferenceTree, patch: PreferencePatch | PreferenceTree): PreferenceTree {
  const merged = clonePreferences(base);

  Object.entries(patch).forEach(([key, value]) => {
    if (key.includes('.')) {
      setByPath(merged, key, value);
      return;
    }

    const current = merged[key];
    if (isPlainObject(current) && isPlainObject(value)) {
      merged[key] = mergePreferences(current as PreferenceTree, value as PreferenceTree);
      return;
    }

    merged[key] = clonePreferences(value);
  });

  return merged;
}

export function getByPath<T = PreferenceValue>(
  preferences: PreferenceTree,
  path: string,
  fallback?: T
): T {
  const parts = path.split('.').filter(Boolean);
  let cursor: PreferenceValue | PreferenceTree | undefined = preferences;

  for (const part of parts) {
    if (!isPlainObject(cursor) || !(part in cursor)) {
      return fallback as T;
    }
    cursor = cursor[part] as PreferenceValue;
  }

  return (cursor === undefined ? fallback : cursor) as T;
}

export function setByPath(preferences: PreferenceTree, path: string, value: PreferenceValue): void {
  const parts = path.split('.').filter(Boolean);
  if (parts.length === 0) return;

  let cursor: PreferenceTree = preferences;
  parts.slice(0, -1).forEach(part => {
    if (!isPlainObject(cursor[part])) {
      cursor[part] = {};
    }
    cursor = cursor[part] as PreferenceTree;
  });

  cursor[parts[parts.length - 1]] = clonePreferences(value);
}

export function buildDefaultsFromSchema(schema: PanelSchema): PreferenceTree {
  const defaults: PreferenceTree = {};

  getAllControls(schema).forEach(control => {
    if (!control.bind) return;
    const value = control.defaultValue ?? getControlValue(control);
    if (value === undefined) return;
    setByPath(defaults, control.bind, value as PreferenceValue);
  });

  return defaults;
}

export function hydrateSchema(schema: PanelSchema, preferences: PreferenceTree): PanelSchema {
  const hydrateControl = (control: ControlSchema): ControlSchema => {
    if (!control.bind) {
      if (!control.valueMap) return control;
      const mappedValue = findMappedValue(control, preferences);
      if (mappedValue === undefined) return control;
      return { ...control, value: mappedValue } as ControlSchema;
    }

    const fallback = getControlValue(control) ?? control.defaultValue;
    const value = getByPath(preferences, control.bind, fallback as PreferenceValue);
    return { ...control, value: normalizeHydratedValue(control, value) } as ControlSchema;
  };

  return {
    ...schema,
    controls: schema.controls?.map(hydrateControl),
    categories: schema.categories?.map(category => ({
      ...category,
      controls: category.controls?.map(hydrateControl),
    })),
    profiles: schema.profiles.map(profile => ({
      ...profile,
      controls: profile.controls?.map(hydrateControl),
    })),
  };
}

export function getAllControls(schema: PanelSchema): ControlSchema[] {
  return [
    ...(schema.controls ?? []),
    ...(schema.categories ?? []).flatMap(category => category.controls ?? []),
    ...schema.profiles.flatMap(profile => profile.controls ?? []),
  ];
}

export function findControl(schema: PanelSchema, controlId: string): ControlSchema | null {
  return getAllControls(schema).find(control => control.id === controlId) ?? null;
}

export function normalizeAdapterPayload(
  payload: PreferenceTree | { preferences?: PreferenceTree; activeProfileId?: string | null } | void | null
): { preferences: PreferenceTree; activeProfileId?: string | null } {
  if (!payload) return { preferences: {} };
  if (isAdapterEnvelope(payload)) {
    return {
      preferences: payload.preferences ?? {},
      activeProfileId: payload.activeProfileId,
    };
  }

  return { preferences: payload };
}

export function findMappedValue(
  control: ControlSchema,
  preferences: PreferenceTree
): string | undefined {
  if (!control.valueMap) return undefined;

  return Object.entries(control.valueMap).find(([, patch]) => (
    patchMatchesPreferences(patch, preferences)
  ))?.[0];
}

function getControlValue(control: ControlSchema): PreferenceValue | undefined {
  return 'value' in control ? control.value as PreferenceValue | undefined : undefined;
}

function normalizeHydratedValue(
  control: ControlSchema,
  value: PreferenceValue
): PreferenceValue {
  if (control.type === 'select' && value !== undefined && value !== null) {
    return String(value);
  }

  if (control.type === 'slider' && typeof value === 'string') {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : value;
  }

  return value;
}

function isAdapterEnvelope(
  payload: PreferenceTree | { preferences?: PreferenceTree; activeProfileId?: string | null }
): payload is { preferences?: PreferenceTree; activeProfileId?: string | null } {
  return (
    'preferences' in payload
    && (payload.preferences === undefined || isPlainObject(payload.preferences))
  ) || (
    'activeProfileId' in payload
    && (typeof payload.activeProfileId === 'string' || payload.activeProfileId === null)
  );
}

function patchMatchesPreferences(
  patch: PreferencePatch,
  preferences: PreferenceTree
): boolean {
  return Object.entries(patch).every(([path, value]) => {
    if (path.includes('.')) {
      return valuesEqual(getByPath(preferences, path), value);
    }

    if (isPlainObject(value)) {
      const current = preferences[path];
      return isPlainObject(current)
        && patchMatchesPreferences(value as PreferencePatch, current as PreferenceTree);
    }

    return valuesEqual(preferences[path], value);
  });
}

function valuesEqual(left: PreferenceValue | undefined, right: PreferenceValue): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isPlainObject(value: unknown): value is PreferenceTree {
  return typeof value === 'object'
    && value !== null
    && !Array.isArray(value);
}
