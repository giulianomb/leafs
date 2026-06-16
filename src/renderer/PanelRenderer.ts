// ─────────────────────────────────────────────────────────────────────────────
// PanelRenderer.ts
// Único arquivo do projeto que manipula o DOM diretamente.
// ─────────────────────────────────────────────────────────────────────────────

import type { PanelCore } from '../core/PanelCore';
import type { CommunicationBridge } from '../bridge/CommunicationBridge';
import { renderOnboarding } from './screens/onboarding';
import { renderControls, resolveProfileControls } from './screens/controls';
import { renderDashboard } from './screens/dashboard';

type DashboardPeriod = 'year' | 'month' | 'week' | 'day' | 'hour';

export class PanelRenderer {
  private shadowRoot: ShadowRoot;
  private core: PanelCore;
  private bridge: CommunicationBridge;
  private container: HTMLElement;
  private factIndex = 0;
  private dashboardSeries: number[] = [];
  private dashboardHoveredPoint: number | null = null;
  private dashboardPeriod: DashboardPeriod = 'year';
  private dashboardMetricKey = '';
  private pendingScrollTop = 0;
  private lastRenderedScreen: string | null = null;

  private boundHandleClick: (e: Event) => void;
  private boundHandleChange: (e: Event) => void;
  private boundHandleKeydown: (e: Event) => void;
  private boundHandleMouseOver: (e: Event) => void;
  private boundHandleMouseOut: (e: Event) => void;
  private boundHandlePointerUp: (e: Event) => void;

  constructor(shadowRoot: ShadowRoot, core: PanelCore, bridge: CommunicationBridge) {
    this.shadowRoot = shadowRoot;
    this.core = core;
    this.bridge = bridge;

    this.container = document.createElement('div');
    this.container.className = 'panel-screen-container';
    this.shadowRoot.appendChild(this.container);

    this.boundHandleClick = this.handleClick.bind(this);
    this.boundHandleChange = this.handleChange.bind(this);
    this.boundHandleKeydown = this.handleKeydown.bind(this);
    this.boundHandleMouseOver = this.handleMouseOver.bind(this);
    this.boundHandleMouseOut = this.handleMouseOut.bind(this);
    this.boundHandlePointerUp = this.handlePointerUp.bind(this);

    this.shadowRoot.addEventListener('click', this.boundHandleClick);
    this.shadowRoot.addEventListener('change', this.boundHandleChange);
    this.shadowRoot.addEventListener('keydown', this.boundHandleKeydown);
    this.shadowRoot.addEventListener('mouseover', this.boundHandleMouseOver);
    this.shadowRoot.addEventListener('mouseout', this.boundHandleMouseOut);
    this.shadowRoot.addEventListener('pointerup', this.boundHandlePointerUp);

    this.core.onStateChange(() => this.render());
    this.render();
  }

  render(): void {
    const state = this.core.getState();
    this.syncDashboardData(state);
    this.pendingScrollTop = this.lastRenderedScreen === state.currentScreen
      ? this.getCurrentScreenScrollTop()
      : 0;

    try {
      let html: string;

      switch (state.currentScreen) {
        case 'onboarding':
          html = renderOnboarding(state);
          break;
        case 'controls':
          html = renderControls(state);
          break;
        case 'dashboard':
          html = renderDashboard(
            state,
            this.factIndex,
            this.dashboardSeries,
            this.dashboardHoveredPoint,
            this.dashboardPeriod
          );
          break;
        default:
          html = renderOnboarding(state);
      }

      this.container.innerHTML = html;
      this.restoreScrollTop();
      this.lastRenderedScreen = state.currentScreen;
    } catch (err) {
      console.error('[LeafsPanel] Erro ao renderizar tela:', err);
      this.container.innerHTML = this.renderError();
    }
  }

  private restoreScrollTop(): void {
    const scrollTop = this.pendingScrollTop;
    this.setCurrentScreenScrollTop(scrollTop);

    requestAnimationFrame(() => {
      if (this.container.isConnected) {
        this.setCurrentScreenScrollTop(scrollTop);
      }
    });
  }

  private getCurrentScreenScrollTop(): number {
    const screen = this.container.querySelector<HTMLElement>('.screen');
    return screen?.scrollTop ?? this.container.scrollTop;
  }

  private setCurrentScreenScrollTop(scrollTop: number): void {
    const screen = this.container.querySelector<HTMLElement>('.screen');
    if (screen) {
      screen.scrollTop = scrollTop;
      return;
    }

    this.container.scrollTop = scrollTop;
  }

  private handleClick(event: Event): void {
    const target = event.target as HTMLElement;
    const el = target.closest<HTMLElement>('[data-action]');
    if (!el) return;

    const action = el.dataset.action;

    switch (action) {
      case 'select-profile': {
        const profileId = el.dataset.profileId;
        if (!profileId) return;
        this.core.selectProfile(profileId);
        break;
      }
      case 'confirm-profile': {
        const profileId = this.core.getState().selectedProfile;
        if (!profileId) return;
        this.core.navigateTo('dashboard');
        this.bridge.dispatchProfileSelected(profileId);
        if (!this.selectedProfileHasPreset()) {
          this.dispatchAllControls();
        }
        break;
      }
      case 'navigate-back': {
        const hasProfile = Boolean(this.core.getState().selectedProfile);
        this.core.navigateTo(hasProfile ? 'dashboard' : 'onboarding');
        break;
      }
      case 'navigate-to-controls':
        this.core.navigateTo('controls');
        break;
      case 'navigate-to-onboarding':
        this.core.navigateTo('onboarding');
        break;
      case 'save-changes':
        this.dispatchAllControls();
        break;
      case 'trigger-action': {
        const controlId = el.dataset.controlId;
        if (!controlId) return;
        this.bridge.dispatchCommand(controlId, 'trigger');
        break;
      }
      case 'close':
        this.dispatchClose();
        break;
      case 'refresh-fact':
        this.factIndex += 1;
        this.render();
        break;
      case 'refresh-progress':
        this.dispatchMetricsRefreshRequested('refresh-button');
        this.syncDashboardData(this.core.getState(), true);
        this.render();
        break;
      case 'carousel-prev':
        this.handleCarouselNav('prev');
        break;
      case 'carousel-next':
        this.handleCarouselNav('next');
        break;
    }
  }

  private handleChange(event: Event): void {
    const target = event.target as HTMLElement;

    const periodEl = target.closest<HTMLElement>('[data-action="change-period"]');
    if (periodEl) {
      const value = (target as HTMLSelectElement).value;
      this.dashboardPeriod = normalizePeriod(value);
      this.dispatchMetricsRefreshRequested('period-filter');
      this.syncDashboardData(this.core.getState(), true);
      this.render();
      return;
    }

    const el = target.closest<HTMLElement>('[data-action="change-control"]');
    if (!el) return;

    const controlId = el.dataset.controlId;
    const controlType = el.dataset.controlType;
    if (!controlId || !controlType) return;

    const value = this.extractValue(target, controlType);
    if (value === null) return;

    // Sliders: atualizar apenas o atributo e CSS do input sem re-renderizar
    // o container inteiro. Isso preserva o foco e evita flickering a cada
    // pixel de movimento. Os demais tipos (toggle, select) acionam o change
    // uma única vez (no commit), então o re-render completo é aceitável.
    if (controlType === 'slider' && typeof value === 'number') {
      const inputEl = target as HTMLInputElement;
      const min  = parseFloat(inputEl.min  || '0');
      const max  = parseFloat(inputEl.max  || '100');
      const range = max - min;
      const pct  = range > 0 ? ((value - min) / range) * 100 : 0;
      inputEl.setAttribute('aria-valuenow', String(value));
      inputEl.style.setProperty('--slider-pct', `${pct.toFixed(1)}%`);

      // Atualiza o estado silenciosamente (sem re-render) durante o arrastar.
      // O re-render completo acontece no pointerup; a persistência externa
      // fica concentrada no botão de salvar.
      this.core.updateControlValue(controlId, value, true);
      return;
    }

    this.core.updateControlValue(controlId, value);
  }

  // Commit final do slider: disparado quando o usuário solta o ponteiro.
  // Neste momento o estado já está atualizado silenciosamente via handleChange;
  // aqui apenas notificamos os listeners para re-renderizar com o valor final.
  private handlePointerUp(event: Event): void {
    const target = event.target as HTMLElement;
    const el = target.closest<HTMLElement>('[data-action="change-control"][data-control-type="slider"]');
    if (!el) return;

    const controlId = el.dataset.controlId;
    if (!controlId) return;

    const value = parseFloat((target as HTMLInputElement).value);
    if (!Number.isFinite(value)) return;

    // Notifica listeners (dispara re-render). A persistência externa acontece
    // apenas quando o usuário salva as alterações.
    this.core.updateControlValue(controlId, value);
  }

  private handleKeydown(event: Event): void {
    const keyEvent = event as KeyboardEvent;
    const target = keyEvent.target as HTMLElement;

    if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
      const card = target.closest<HTMLElement>('[data-action="select-profile"]');
      if (card) {
        keyEvent.preventDefault();
        card.click();
      }
    }
  }

  private handleMouseOver(event: Event): void {
    const target = event.target as HTMLElement;
    const point = target.closest<HTMLElement>('[data-chart-point]');
    if (!point) return;

    const raw = point.dataset.chartPoint;
    const index = raw ? Number(raw) : NaN;
    if (!Number.isFinite(index)) return;
    if (this.dashboardHoveredPoint === index) return;

    this.dashboardHoveredPoint = index;
    this.render();
  }

  private handleMouseOut(event: Event): void {
    const target = event.target as HTMLElement;
    const point = target.closest<HTMLElement>('[data-chart-point]');
    if (!point) return;

    const related = (event as MouseEvent).relatedTarget as HTMLElement | null;
    const stillInsidePoint = related?.closest?.('[data-chart-point]');
    if (stillInsidePoint) return;

    if (this.dashboardHoveredPoint === null) return;
    this.dashboardHoveredPoint = null;
    this.render();
  }

  private handleCarouselNav(direction: 'prev' | 'next'): void {
    const state = this.core.getState();
    const profiles = state.schema.profiles;
    if (profiles.length === 0) return;

    const currentId = state.selectedProfile;
    const currentIndex = currentId ? profiles.findIndex(p => p.id === currentId) : 0;

    const nextIndex = direction === 'next'
      ? Math.min(currentIndex + 1, profiles.length - 1)
      : Math.max(currentIndex - 1, 0);

    this.core.selectProfile(profiles[nextIndex].id);
  }

  private dispatchAllControls(): void {
    const state = this.core.getState();
    const profile = state.schema.profiles.find(p => p.id === state.selectedProfile);
    if (!profile) return;

    const commands: Array<{ controlId: string; value: boolean | number | string }> = [];

    resolveProfileControls(state, profile).forEach(control => {
      if (control.type === 'action') return;
      const value = control.value ?? control.defaultValue;
      if (typeof value !== 'boolean' && typeof value !== 'number' && typeof value !== 'string') return;
      commands.push({ controlId: control.id, value });
    });

    this.bridge.dispatchCommands(commands);
  }

  private selectedProfileHasPreset(): boolean {
    const state = this.core.getState();
    const profile = state.schema.profiles.find(p => p.id === state.selectedProfile);
    return Boolean(profile?.preset);
  }

  private dispatchClose(): void {
    document.dispatchEvent(
      new CustomEvent('sustainability:panel-closed', {
        bubbles: false,
        cancelable: false,
      })
    );
  }

  private dispatchMetricsRefreshRequested(reason: string): void {
    document.dispatchEvent(
      new CustomEvent('sustainability:metrics-refresh-requested', {
        detail: { reason },
        bubbles: false,
        cancelable: false,
      })
    );
  }

  private syncDashboardData(state: ReturnType<PanelCore['getState']>, forceRefresh = false): void {
    if (state.currentScreen !== 'dashboard') {
      this.dashboardHoveredPoint = null;
      return;
    }

    const metrics = state.metrics;
    const hasMetrics = Boolean(metrics) && (
      Number.isFinite(metrics?.carbon) ||
      Number.isFinite(metrics?.requests) ||
      Number.isFinite(metrics?.dataKB)
    );

    if (!hasMetrics) {
      this.dashboardSeries = [];
      return;
    }

    const metricKey = [
      metrics?.carbon ?? 0,
      metrics?.requests ?? 0,
      metrics?.dataKB ?? 0,
      metrics?.userAggregateCarbon ?? 0,
      metrics?.globalAggregateCarbon ?? 0,
      metrics?.globalAggregateEnergyWh ?? 0,
      this.dashboardPeriod,
    ].join('|');
    if (forceRefresh || metricKey !== this.dashboardMetricKey || this.dashboardSeries.length === 0) {
      this.dashboardMetricKey = metricKey;
      this.dashboardSeries = this.buildDashboardSeries(metrics ?? {}, this.dashboardPeriod);
    }
  }

  private buildDashboardSeries(
    metrics: { carbon?: number; requests?: number; dataKB?: number },
    period: DashboardPeriod
  ): number[] {
    const length = getPeriodPointCount(period);
    const carbon = Math.max(1, metrics.carbon ?? 120);
    const requests = Math.max(1, metrics.requests ?? 180);
    const dataKB = Math.max(1, metrics.dataKB ?? 900);
    const periodScale = getPeriodScale(period);
    const base = ((carbon * 0.07) + (requests * 0.02) + (dataKB * 0.01)) * periodScale;

    const values: number[] = [];
    let acc = Math.max(20, carbon * 0.16 * periodScale);
    for (let i = 0; i < length; i += 1) {
      const wave = Math.sin((i + 1) / 2.2) * (3.2 * periodScale);
      const jitter = (Math.random() - 0.5) * (base * 0.12);
      const step = Math.max(0.8 * periodScale, base * (0.16 + i / Math.max(5, length * 1.9)) + wave + jitter);
      acc += step;
      values.push(Number(acc.toFixed(2)));
    }
    return values;
  }

  private extractValue(target: HTMLElement, controlType: string): boolean | number | string | null {
    switch (controlType) {
      case 'toggle':
        return (target as HTMLInputElement).checked;
      case 'slider':
        return parseFloat((target as HTMLInputElement).value);
      case 'select':
        return (target as HTMLSelectElement).value;
      case 'action':
        return null;
      default:
        console.warn(`[LeafsPanel] extractValue: tipo desconhecido "${controlType}"`);
        return null;
    }
  }

  private renderError(): string {
    return `
      <div class="screen screen--error" role="alert">
        <p class="error-text">
          Não foi possível carregar esta tela.
          Tente fechar e reabrir o painel.
        </p>
      </div>
    `;
  }

  destroy(): void {
    this.shadowRoot.removeEventListener('click', this.boundHandleClick);
    this.shadowRoot.removeEventListener('change', this.boundHandleChange);
    this.shadowRoot.removeEventListener('keydown', this.boundHandleKeydown);
    this.shadowRoot.removeEventListener('mouseover', this.boundHandleMouseOver);
    this.shadowRoot.removeEventListener('mouseout', this.boundHandleMouseOut);
    this.shadowRoot.removeEventListener('pointerup', this.boundHandlePointerUp);
  }
}

function normalizePeriod(value: string): DashboardPeriod {
  switch (value) {
    case 'month':
    case 'week':
    case 'day':
    case 'hour':
      return value;
    case 'year':
    default:
      return 'year';
  }
}

function getPeriodPointCount(period: DashboardPeriod): number {
  switch (period) {
    case 'month': return 8;
    case 'week': return 7;
    case 'day': return 6;
    case 'hour': return 7;
    case 'year':
    default:
      return 12;
  }
}

function getPeriodScale(period: DashboardPeriod): number {
  switch (period) {
    case 'month': return 0.66;
    case 'week': return 0.44;
    case 'day': return 0.3;
    case 'hour': return 0.22;
    case 'year':
    default:
      return 1;
  }
}
