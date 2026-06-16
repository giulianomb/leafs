// ─────────────────────────────────────────────────────────────────────────────
// index.ts
// Shell do Web Component e ponto de entrada público da biblioteca.
// Define e registra o Custom Element <leafs-panel> no browser.
//
// USO VIA CDN:
//   <script src="leafs-sustainability-panel.umd.js"></script>
//   <leafs-panel position="bottom-right"></leafs-panel>
//   <script>
//     LeafsPanel.init({ schema: { profiles: [...] } });
//   </script>
//
// USO VIA NPM:
//   import { LeafsPanel } from 'leafs-sustainability-panel';
//   LeafsPanel.init({ schema: { profiles: [...] } });
// ─────────────────────────────────────────────────────────────────────────────

import { PanelCore }            from './core/PanelCore';
import { CommunicationBridge }  from './bridge/CommunicationBridge';
import { PanelRenderer }        from './renderer/PanelRenderer';
import { LeafsPolicy, LeafsRuntime, setCurrentRuntime } from './runtime/LeafsRuntime';
import type {
  PanelOptions,
  PanelPosition,
  PanelSchema,
  PanelListeners,
  PanelTriggerOptions,
  SimplePanelTrigger,
  TriggerMode,
  ExternalTriggerTarget,
  TriggerBehavior,
  HostAppConfig,
  PreferencePatch,
  MetricsData,
} from './types/schema.types';
import type { CommandEventDetail, ProfileSelectedEventDetail } from './bridge/CommunicationBridge';

// ── Estilos ───────────────────────────────────────────────────────────────────
// Importado como string pelo Vite e injetado no Shadow DOM.
// Zero vazamento para o site hospedeiro.
import panelStyles from './styles/panel.css?inline';

// ── Custom Element ────────────────────────────────────────────────────────────

class LeafsPanelElement extends HTMLElement {
  private core:     PanelCore     | null = null;
  private bridge:   CommunicationBridge | null = null;
  private renderer: PanelRenderer | null = null;
  private shadow:   ShadowRoot;
  private triggerEl: HTMLButtonElement | null = null;
  private onPanelClosed: () => void;
  private currentTriggerMode: TriggerMode = 'internal';

  // Atributos observados pelo browser — attributeChangedCallback é chamado
  // quando qualquer um deles muda no HTML
  static get observedAttributes(): string[] {
    return ['position', 'open'];
  }

  constructor() {
    super();
    // Shadow DOM fechado — scripts externos não conseguem acessar o interior
    this.shadow = this.attachShadow({ mode: 'closed' });
    this.onPanelClosed = () => this.closePanel();
  }

  // ── Ciclo de vida ───────────────────────────────────────────────────────────

  connectedCallback(): void {
    // Injetar estilos no Shadow DOM
    const style = document.createElement('style');
    style.textContent = panelStyles;
    this.shadow.appendChild(style);

    // Trigger padrão (compatibilidade retroativa)
    this.applyTriggerOptions({ mode: 'internal' });
    document.addEventListener('sustainability:panel-closed', this.onPanelClosed);
  }

  disconnectedCallback(): void {
    // Limpar listeners para evitar memory leaks
    this.renderer?.destroy();
    this.bridge?.destroy();
    this.core     = null;
    this.bridge   = null;
    this.renderer = null;
    this.removeTrigger();
    document.removeEventListener('sustainability:panel-closed', this.onPanelClosed);
  }

  attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null
  ): void {
    if (oldValue === newValue) return;

    if (name === 'position') {
      this.updatePosition(newValue as PanelPosition ?? 'bottom-right');
      return;
    }

    if (name === 'open') {
      const isOpen = this.hasAttribute('open');
      if (isOpen) this.syncScreenForOpen();
      this.syncTriggerExpanded(isOpen);
    }
  }

  // ── Inicialização com schema ────────────────────────────────────────────────
  // Chamado pelo desenvolvedor após definir o schema.
  // Pode ser chamado antes ou depois de connectedCallback — o Shell aguarda.

  initialize(
    schema: PanelSchema,
    position: PanelPosition = 'bottom-right',
    trigger?: PanelTriggerOptions,
    hostApp?: HostAppConfig,
    initialProfileId?: string | null
  ): void {
    // Reinicialização segura
    this.renderer?.destroy();
    this.bridge?.destroy();

    // Instanciar as camadas na ordem correta
    this.core     = new PanelCore(schema, hostApp ?? {}, initialProfileId ?? null);
    this.bridge   = new CommunicationBridge(this.core);
    this.renderer = new PanelRenderer(this.shadow, this.core, this.bridge);

    // Aplicar posição
    this.setAttribute('position', position);
    this.applyTriggerOptions(trigger);
  }

  // ── Trigger (botão flutuante) ───────────────────────────────────────────────

  openPanel(): void {
    this.syncScreenForOpen();
    this.setAttribute('open', '');
    this.dispatchOpen();
  }

  closePanel(): void {
    this.removeAttribute('open');
  }

  togglePanel(): void {
    if (this.hasAttribute('open')) {
      this.closePanel();
    } else {
      this.openPanel();
    }
  }

  private applyTriggerOptions(trigger?: PanelTriggerOptions): void {
    const mode = trigger?.mode ?? 'internal';
    this.currentTriggerMode = mode;
    const useInternal = mode === 'internal' || mode === 'both';

    if (useInternal) {
      this.renderTrigger();
      return;
    }

    this.removeTrigger();
  }

  private renderTrigger(): void {
    if (this.triggerEl) return;

    const trigger = document.createElement('button');
    trigger.className  = 'panel-trigger';
    trigger.type       = 'button';
    trigger.setAttribute('aria-label', 'Abrir painel LEAFS');
    trigger.setAttribute('aria-expanded', this.hasAttribute('open') ? 'true' : 'false');
    trigger.innerHTML  = triggerIcon();

    trigger.addEventListener('click', () => {
      this.togglePanel();
    });

    this.triggerEl = trigger;
    this.shadow.appendChild(trigger);
  }

  private removeTrigger(): void {
    if (!this.triggerEl) return;
    this.triggerEl.remove();
    this.triggerEl = null;
  }

  private syncTriggerExpanded(isOpen: boolean): void {
    if (!this.triggerEl) return;
    this.triggerEl.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  private syncScreenForOpen(): void {
    if (!this.core) return;
    const state = this.core.getState();
    if (state.selectedProfile) {
      this.core.navigateTo('dashboard');
    } else {
      this.core.navigateTo('onboarding');
    }
  }

  private dispatchOpen(): void {
    document.dispatchEvent(
      new CustomEvent('sustainability:panel-opened', {
        bubbles: false,
        cancelable: false,
      })
    );
  }

  private updatePosition(position: PanelPosition): void {
    // Remove todas as classes de posição anteriores
    const positions: PanelPosition[] = [
      'bottom-right', 'bottom-left', 'top-right', 'top-left'
    ];
    positions.forEach(p => this.shadow.host.classList.remove(`panel--${p}`));
    this.shadow.host.classList.add(`panel--${position}`);
  }
}

// ── Registro do Custom Element ────────────────────────────────────────────────
// Verifica se já está registrado para evitar erro em hot-reload

if (!customElements.get('leafs-panel')) {
  customElements.define('leafs-panel', LeafsPanelElement);
}

// ── API pública ───────────────────────────────────────────────────────────────
// Fachada estática que o desenvolvedor usa para inicializar o painel.
// Padrão: Facade (Gamma et al., 1994)

export const LeafsPanel = {
  /**
   * Inicializa o painel com o schema fornecido.
   * Busca o elemento <leafs-panel> no DOM e chama initialize() nele.
   * Se o elemento ainda não existir, cria e insere automaticamente.
   *
   * @example
   * LeafsPanel.init({
   *   position: 'bottom-right',
   *   schema: {
   *     profiles: [
   *       {
   *         id: 'eco-max',
   *         name: 'Perfil mais sustentável',
   *         description: 'Esconde notícias.\nReduz animações.',
   *         efficiencyLabel: '33% mais eficiente',
   *         controls: [
   *           { id: 'hide-news', type: 'toggle', label: 'Esconder notícias', value: false }
   *         ]
   *       }
   *     ]
   *   }
   * });
   */
  async init(options: PanelOptions): Promise<void> {
    // Aguardar o DOM estar pronto
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        void this.init(options);
      });
      return;
    }

    const sourceSchema = await resolveSchema(options);
    let runtime: LeafsRuntime | null = null;
    let schema = sourceSchema;
    let initialProfileId = options.initialProfileId;

    if (options.preferences || options.metrics || options.userId !== undefined) {
      runtime = new LeafsRuntime({
        schema: sourceSchema,
        userId: options.userId,
        preferences: options.preferences,
        metrics: options.metrics,
        initialProfileId: options.initialProfileId,
        onSchemaChange: (updatedSchema, activeProfileId) => {
          document.dispatchEvent(
            new CustomEvent('sustainability:schema-update', {
              detail: { schema: updatedSchema },
              bubbles: false,
              cancelable: false,
            })
          );
          if (activeProfileId) {
            initialProfileId = activeProfileId;
          }
        },
        onMetricsChange: (metrics: MetricsData) => {
          document.dispatchEvent(
            new CustomEvent('sustainability:metrics-update', {
              detail: { metrics },
              bubbles: false,
              cancelable: false,
            })
          );
        },
      });
      await runtime.initialize();
      schema = runtime.getSchema();
      initialProfileId = runtime.getActiveProfileId() ?? initialProfileId;
      setCurrentRuntime(runtime);
    } else {
      setCurrentRuntime(null);
    }

    const el = getOrCreatePanelElement();
    const trigger = normalizeTriggerOptions(options.trigger);
    el.initialize(schema, options.position, trigger, options.hostApp, initialProfileId);

    if (listenersCleanup) listenersCleanup();
    listenersCleanup = attachRuntimeListeners(runtime, options.listeners);

    if (triggerCleanup) triggerCleanup();
    triggerCleanup = attachExternalTriggers(el, trigger);
  },

  listen(listeners: PanelListeners): () => void {
    return attachListeners(listeners);
  },

  open(): void {
    getOrCreatePanelElement().openPanel();
  },

  close(): void {
    const el = document.querySelector<LeafsPanelElement>('leafs-panel');
    el?.closePanel();
  },

  toggle(): void {
    getOrCreatePanelElement().togglePanel();
  },

  policy: LeafsPolicy,

  /**
   * Versão atual da biblioteca.
   */
  version: '0.1.0',
} as const;

// ── Re-exportações públicas ───────────────────────────────────────────────────
// Apenas os tipos que o consumidor da biblioteca precisa para tipar o schema.

export type {
  PanelOptions,
  PanelTriggerOptions,
  SimplePanelTrigger,
  TriggerMode,
  ExternalTriggerTarget,
  TriggerBehavior,
  PanelListeners,
  PanelSchema,
  ProfileSchema,
  CategorySchema,
  ControlSchema,
  ToggleControl,
  SliderControl,
  SelectControl,
  ActionControl,
  MetricsData,
  MetricSnapshot,
  MetricPayload,
  MetricAggregate,
  PreferencePatch,
  PreferenceTree,
  PreferenceValue,
  PreferencesAdapter,
  MetricsAdapter,
  SustainabilityImpact,
  HostAppConfig,
} from './types/schema.types';

export { LeafsPolicy };
export { EVENTS } from './bridge/CommunicationBridge';
export type {
  CommandEventDetail,
  CommandsEventDetail,
  ProfileSelectedEventDetail,
} from './bridge/CommunicationBridge';

// ── Ícone do trigger ──────────────────────────────────────────────────────────

function triggerIcon(): string {
  return `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8
               0 3.8-2.5 6.48-6.5 7.5L11 20z"/>
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>
    </svg>
  `;
}

let listenersCleanup: (() => void) | null = null;
let triggerCleanup: (() => void) | null = null;

async function resolveSchema(options: PanelOptions): Promise<PanelSchema> {
  if (options.schema) return options.schema;
  if (options.schemaProvider) return await options.schemaProvider();
  throw new Error('[LeafsPanel] init requer "schema" ou "schemaProvider".');
}

function attachListeners(listeners: PanelListeners): () => void {
  const unsubs: Array<() => void> = [];

  if (listeners.onCommand) {
    const handler = (event: Event) => {
      listeners.onCommand?.((event as CustomEvent<CommandEventDetail>).detail);
    };
    document.addEventListener('sustainability:command', handler);
    unsubs.push(() => document.removeEventListener('sustainability:command', handler));
  }

  if (listeners.onCommands) {
    const handler = (event: Event) => {
      listeners.onCommands?.((event as CustomEvent<{ commands: CommandEventDetail[] }>).detail);
    };
    document.addEventListener('sustainability:commands', handler);
    unsubs.push(() => document.removeEventListener('sustainability:commands', handler));
  }

  if (listeners.onProfileSelected) {
    const handler = (event: Event) => {
      listeners.onProfileSelected?.((event as CustomEvent<ProfileSelectedEventDetail>).detail);
    };
    document.addEventListener('sustainability:profile-selected', handler);
    unsubs.push(() => document.removeEventListener('sustainability:profile-selected', handler));
  }

  return () => {
    unsubs.forEach(unsub => unsub());
  };
}

function attachRuntimeListeners(
  runtime: LeafsRuntime | null,
  listeners?: PanelListeners
): () => void {
  if (!runtime) {
    return listeners ? attachListeners(listeners) : () => undefined;
  }

  const unsubs: Array<() => void> = [];

  const commandHandler = (event: Event) => {
    const detail = (event as CustomEvent<CommandEventDetail>).detail;
    void (async () => {
      const patch = await runtime.applyControl(detail.controlId, detail.value);
      listeners?.onCommand?.({ ...detail, patch } as CommandEventDetail & { patch: PreferencePatch | null });
    })();
  };
  document.addEventListener('sustainability:command', commandHandler);
  unsubs.push(() => document.removeEventListener('sustainability:command', commandHandler));

  const commandsHandler = (event: Event) => {
    const detail = (event as CustomEvent<{ commands: CommandEventDetail[] }>).detail;
    void (async () => {
      const commands = detail?.commands ?? [];
      const patch = await runtime.applyControls(commands);
      listeners?.onCommands?.({ commands, patch });
    })();
  };
  document.addEventListener('sustainability:commands', commandsHandler);
  unsubs.push(() => document.removeEventListener('sustainability:commands', commandsHandler));

  const profileHandler = (event: Event) => {
    const detail = (event as CustomEvent<ProfileSelectedEventDetail>).detail;
    void (async () => {
      const patch = await runtime.applyProfile(detail.profileId);
      listeners?.onProfileSelected?.({ ...detail, patch } as ProfileSelectedEventDetail & { patch: PreferencePatch | null });
    })();
  };
  document.addEventListener('sustainability:profile-selected', profileHandler);
  unsubs.push(() => document.removeEventListener('sustainability:profile-selected', profileHandler));

  const panelOpenedHandler = () => {
    void runtime.publishMetrics();
  };
  document.addEventListener('sustainability:panel-opened', panelOpenedHandler);
  document.addEventListener('sustainability:metrics-refresh-requested', panelOpenedHandler);
  unsubs.push(() => {
    document.removeEventListener('sustainability:panel-opened', panelOpenedHandler);
    document.removeEventListener('sustainability:metrics-refresh-requested', panelOpenedHandler);
  });

  return () => {
    unsubs.forEach(unsub => unsub());
  };
}

function getOrCreatePanelElement(): LeafsPanelElement {
  let el = document.querySelector<LeafsPanelElement>('leafs-panel');
  if (!el) {
    el = document.createElement('leafs-panel') as LeafsPanelElement;
    document.body.appendChild(el);
  }
  return el;
}

function normalizeTriggerOptions(
  trigger?: PanelTriggerOptions | SimplePanelTrigger
): PanelTriggerOptions | undefined {
  if (!trigger) return undefined;

  if (typeof trigger === 'string') {
    if (isTriggerMode(trigger)) {
      return { mode: trigger };
    }

    return {
      mode: 'external',
      externalTargets: trigger,
      externalEvent: 'click',
      behavior: 'toggle',
    };
  }

  if (isHTMLElement(trigger)) {
    return {
      mode: 'external',
      externalTargets: trigger,
      externalEvent: 'click',
      behavior: 'toggle',
    };
  }

  return trigger;
}

function isTriggerMode(value: string): value is TriggerMode {
  return value === 'internal'
    || value === 'external'
    || value === 'both'
    || value === 'none';
}

function isHTMLElement(value: unknown): value is HTMLElement {
  return typeof HTMLElement !== 'undefined' && value instanceof HTMLElement;
}

function attachExternalTriggers(
  panelElement: LeafsPanelElement,
  trigger?: PanelTriggerOptions
): (() => void) | null {
  const mode = trigger?.mode ?? 'internal';
  const useExternal = mode === 'external' || mode === 'both';
  if (!useExternal) return null;

  const eventName = trigger?.externalEvent ?? 'click';
  const behavior = trigger?.behavior ?? 'toggle';
  const targets = normalizeTargets(trigger?.externalTargets);

  if (targets.length === 0) {
    console.warn('[LeafsPanel] trigger.mode externo sem "externalTargets".');
    return null;
  }

  const unsubs: Array<() => void> = [];

  targets.forEach(target => {
    if (typeof target === 'string') {
      const selector = target;
      const delegated = (event: Event) => {
        const origin = event.target as Element | null;
        if (!origin) return;
        if (!origin.closest(selector)) return;
        executeTriggerBehavior(panelElement, behavior);
      };

      document.addEventListener(eventName, delegated);
      unsubs.push(() => document.removeEventListener(eventName, delegated));
      return;
    }

    const direct = () => executeTriggerBehavior(panelElement, behavior);
    target.addEventListener(eventName, direct);
    unsubs.push(() => target.removeEventListener(eventName, direct));
  });

  return () => {
    unsubs.forEach(unsub => unsub());
  };
}

function normalizeTargets(
  input: PanelTriggerOptions['externalTargets']
): ExternalTriggerTarget[] {
  if (!input) return [];
  return Array.isArray(input) ? input : [input];
}

function executeTriggerBehavior(
  panelElement: LeafsPanelElement,
  behavior: TriggerBehavior
): void {
  switch (behavior) {
    case 'open':
      panelElement.openPanel();
      return;
    case 'close':
      panelElement.closePanel();
      return;
    case 'toggle':
    default:
      panelElement.togglePanel();
  }
}
