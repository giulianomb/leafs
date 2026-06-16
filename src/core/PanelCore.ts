// ─────────────────────────────────────────────────────────────────────────────
// PanelCore.ts
// State Machine do painel. Padrão: State Machine (Harel, 1987) + Observer
// (Gamma et al., 1994)
// ─────────────────────────────────────────────────────────────────────────────

import type {
  PanelState,
  PanelScreen,
  PanelSchema,
  MetricsData,
  ControlSchema,
  ProfileSchema,
  HostAppConfig,
} from '../types/schema.types';

export class PanelCore {
  private state: PanelState;
  private listeners: Array<() => void> = [];

  constructor(schema: PanelSchema, hostApp: HostAppConfig = {}, selectedProfile: string | null = null) {
    const hasSelectedProfile = selectedProfile !== null
      && schema.profiles.some(profile => profile.id === selectedProfile);

    this.state = {
      currentScreen: 'onboarding',
      schema,
      metrics: null,
      selectedProfile: hasSelectedProfile ? selectedProfile : null,
      activeCategory: null,
      hostApp,
    };
  }

  // ── Leitura ─────────────────────────────────────────────────────────────────

  getState(): Readonly<PanelState> {
    return this.state;
  }

  // ── Navegação ───────────────────────────────────────────────────────────────

  navigateTo(screen: PanelScreen): void {
    if (this.state.currentScreen === screen) return;
    this.state = { ...this.state, currentScreen: screen };
    this.notify();
  }

  // ── Perfis ──────────────────────────────────────────────────────────────────

  selectProfile(profileId: string): void {
    const exists = this.state.schema.profiles.some(p => p.id === profileId);
    if (!exists) {
      console.warn(`[LeafsPanel] selectProfile: perfil "${profileId}" não encontrado.`);
      return;
    }
    if (this.state.selectedProfile === profileId) return;
    this.state = { ...this.state, selectedProfile: profileId };
    this.notify();
  }

  // ── Controles ───────────────────────────────────────────────────────────────

  updateControlValue(controlId: string, value: boolean | number | string, silent = false): void {
    let found = false;
    const update = (control: ControlSchema): ControlSchema => {
      if (control.id !== controlId) return control;
      found = true;
      return applyControlValue(control, value);
    };

    const updatedProfiles = this.state.schema.profiles.map(profile => {
      if (!profile.controls) return profile;
      return { ...profile, controls: profile.controls.map(update) };
    });

    const updatedRootControls = this.state.schema.controls
      ? this.state.schema.controls.map(update)
      : undefined;

    const updatedCategories = this.state.schema.categories?.map(category => {
      if (!category.controls) return category;
      return { ...category, controls: category.controls.map(update) };
    });

    if (!found) {
      console.warn(`[LeafsPanel] updateControlValue: controle "${controlId}" não encontrado.`);
      return;
    }

    this.state = {
      ...this.state,
      schema: {
        ...this.state.schema,
        profiles: updatedProfiles,
        controls: updatedRootControls,
        categories: updatedCategories,
      },
    };
    // silent=true: usado pelo slider durante o arrastar para manter o estado
    // interno sincronizado sem disparar re-render (o DOM já foi atualizado
    // diretamente pelo PanelRenderer via patch cirúrgico).
    if (!silent) this.notify();
  }

  // ── Métricas ────────────────────────────────────────────────────────────────

  updateMetrics(metrics: MetricsData): void {
    this.state = { ...this.state, metrics };
    this.notify();
  }

  // ── Schema (extensibilidade futura — Opção B da decisão 03) ─────────────────

  updateSchema(schema: PanelSchema): void {
    const selectedProfile = this.state.selectedProfile;
    const hasSelectedProfile = selectedProfile !== null
      && schema.profiles.some(profile => profile.id === selectedProfile);

    this.state = {
      ...this.state,
      schema,
      selectedProfile: hasSelectedProfile ? selectedProfile : null,
      activeCategory: null,
    };
    this.notify();
  }

  // ── Auxiliares de leitura de schema ───────────────────────────────────────

  getControlsForProfile(profileId: string | null = this.state.selectedProfile): ControlSchema[] {
    if (!profileId) return [];
    const profile = this.state.schema.profiles.find(p => p.id === profileId);
    if (!profile) return [];
    return resolveProfileControls(this.state.schema, profile);
  }

  // ── Observer ────────────────────────────────────────────────────────────────

  onStateChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  offStateChange(listener: () => void): void {
    this.listeners = this.listeners.filter(l => l !== listener);
  }

  private notify(): void {
    [...this.listeners].forEach(listener => {
      try {
        listener();
      } catch (err) {
        console.error('[LeafsPanel] Erro em listener de estado:', err);
      }
    });
  }
}

// ── Funções auxiliares (puras, fora da classe) ────────────────────────────────
// Exportadas para evitar duplicação em outros módulos.
// Fonte única da verdade para resolução de controles de um perfil.

export function applyControlValue(
  control: ControlSchema,
  value: boolean | number | string
): ControlSchema {
  switch (control.type) {
    case 'toggle':
      if (typeof value !== 'boolean') {
        console.warn(`[LeafsPanel] toggle "${control.id}" espera boolean.`);
        return control;
      }
      return { ...control, value };

    case 'slider': {
      if (typeof value !== 'number') {
        console.warn(`[LeafsPanel] slider "${control.id}" espera number.`);
        return control;
      }
      const clamped = Math.min(control.max, Math.max(control.min, value));
      return { ...control, value: clamped };
    }

    case 'select':
      if (typeof value !== 'string') {
        console.warn(`[LeafsPanel] select "${control.id}" espera string.`);
        return control;
      }
      if (!control.options.some(o => o.value === value)) {
        console.warn(`[LeafsPanel] select "${control.id}": "${value}" não é opção válida.`);
        return control;
      }
      return { ...control, value };

    case 'action':
      return control;
  }
}

export function resolveProfileControls(schema: PanelSchema, profile: ProfileSchema): ControlSchema[] {
  if (profile.controlIds?.length) {
    const catalog = buildControlCatalog(schema);
    return profile.controlIds
      .map(id => catalog.get(id))
      .filter((control): control is ControlSchema => Boolean(control));
  }

  return profile.controls ?? [];
}

export function buildControlCatalog(schema: PanelSchema): Map<string, ControlSchema> {
  const map = new Map<string, ControlSchema>();

  (schema.controls ?? []).forEach(control => map.set(control.id, control));
  (schema.categories ?? []).forEach(category => {
    (category.controls ?? []).forEach(control => map.set(control.id, control));
  });
  schema.profiles.forEach(profile => {
    (profile.controls ?? []).forEach(control => map.set(control.id, control));
  });

  return map;
}
