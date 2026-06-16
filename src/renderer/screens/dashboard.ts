// ─────────────────────────────────────────────────────────────────────────────
// dashboard.ts
// Tela de progresso do usuário.
// ─────────────────────────────────────────────────────────────────────────────

import type { PanelState, MetricsData, ProfileSchema } from '../../types/schema.types';
import { escapeHtml } from '../components/controls';

interface FactItem {
  text: string;
  source: string;
}

const FACTS: FactItem[] = [
  {
    text: 'Uma piscina olímpica pode conter até 2.5 milhões de litros de água.',
    source: 'http://un.org',
  },
  {
    text: 'Compactar imagens reduz transferência de dados e consumo energético.',
    source: 'web.dev',
  },
  {
    text: 'Reduzir scripts de terceiros melhora desempenho e eficiência.',
    source: 'HTTP Archive',
  },
  {
    text: 'Cache de assets evita downloads repetidos e reduz tráfego de rede.',
    source: 'MDN Web Docs',
  },
];

const BASE_INFO = {
  carbon: 465,
  days: 346,
  trees: 23,
  liters: 126,
};

export function renderDashboard(
  state: PanelState,
  factIndex = 0,
  series: number[] = [],
  hoveredPoint: number | null = null,
  period: 'year' | 'month' | 'week' | 'day' | 'hour' = 'year'
): string {
  const profile = getActiveProfile(state);
  const fact = FACTS[Math.abs(factIndex) % FACTS.length];
  const isEmptyMetrics = !hasCoreMetrics(state.metrics);
  const info = resolveInfoMetrics(state.metrics);

  return `
    <div class="screen screen--dashboard">

      <div class="screen__header">
        <span class="screen__title">Meu LEAFS</span>
        <button class="btn-close" data-action="close" type="button" aria-label="Fechar painel">
          ${iconClose()}
        </button>
      </div>
      <p class="screen__subtitle">Receba informações sobre o seu progresso.</p>

      ${renderFactSection(fact)}

      <div class="divider" aria-hidden="true"></div>

      ${renderProgressSection(info, isEmptyMetrics, series, hoveredPoint, period)}

      <div class="divider" aria-hidden="true"></div>

      ${renderPerformanceSection(state.metrics, isEmptyMetrics, state)}

      <div class="divider" aria-hidden="true"></div>

      ${renderActiveProfileSection(profile)}

      <div class="divider" aria-hidden="true"></div>

      <footer class="dash-footer">
        <button class="dash-footer__link" type="button">
          ${iconInfo()}
          Sobre o projeto
        </button>
        <button class="dash-footer__link" type="button">
          ${iconHelp()}
          Ajuda
        </button>
      </footer>

    </div>
  `;
}

function renderFactSection(fact: FactItem): string {
  return `
    <section aria-labelledby="fact-title">
      <div class="section-header">
        <div class="section-icon section-icon--green" aria-hidden="true">💡</div>
        <h2 class="section-title" id="fact-title">Você sabia?</h2>
        <button class="section-action" data-action="refresh-fact" type="button" aria-label="Atualizar curiosidade">
          ${iconRefresh()}
        </button>
      </div>
      <div class="fact-box" role="note">
        <p class="fact-box__text">${escapeHtml(fact.text)}</p>
        <p class="fact-box__source">
          Fonte: <span class="fact-box__source-url">${escapeHtml(fact.source)}</span>
        </p>
      </div>
    </section>
  `;
}

function renderProgressSection(
  info: { carbon: number; energyWh: number; dataKB: number; efficiencyPercent: number },
  isEmptyMetrics: boolean,
  series: number[],
  hoveredPoint: number | null,
  period: 'year' | 'month' | 'week' | 'day' | 'hour'
): string {
  const hasSeries = !isEmptyMetrics && series.length > 0;
  const labels = getPeriodLabels(period);
  const periodLabel = getPeriodText(period);
  const chartAriaLabel = `Gráfico de progresso de ${periodLabel}`;

  return `
    <section aria-labelledby="progress-title">
      <div class="section-header">
        <div class="section-icon section-icon--orange" aria-hidden="true">🍪</div>
        <h2 class="section-title" id="progress-title">Meu progresso</h2>
        <div class="section-tools">
          <select class="period-selector" data-action="change-period" aria-label="Período do gráfico">
            <option value="year" ${period === 'year' ? 'selected' : ''}>último ano</option>
            <option value="month" ${period === 'month' ? 'selected' : ''}>último mês</option>
            <option value="week" ${period === 'week' ? 'selected' : ''}>última semana</option>
            <option value="day" ${period === 'day' ? 'selected' : ''}>último dia</option>
            <option value="hour" ${period === 'hour' ? 'selected' : ''}>última hora</option>
          </select>
          <button class="section-action" data-action="refresh-progress" type="button" aria-label="Atualizar gráfico">
            ${iconRefresh()}
          </button>
        </div>
      </div>
      <p class="chart-subtitle">
        Redução total da minha pegada de carbono em gramas de equivalente de CO² (${periodLabel}).
      </p>
      ${isEmptyMetrics ? '<p class="chart-caption">Dados iniciais em processamento.</p>' : ''}
      <div class="chart-container" role="img" aria-label="${chartAriaLabel}">
        ${hasSeries
          ? renderChart(series, hoveredPoint)
          : renderChartEmpty()
        }
      </div>
      <div class="chart-x-labels" aria-hidden="true">
        ${labels.map(label => `<span>${label}</span>`).join('')}
      </div>
      <div class="progress-metrics-head">
        <h3 class="progress-metrics-title">Eficiência estimada <span class="section-title__sub">(${periodLabel})</span></h3>
      </div>
      ${renderProgressIndicators(info, isEmptyMetrics)}
    </section>
  `;
}

function renderProgressIndicators(
  info: { carbon: number; energyWh: number; dataKB: number; efficiencyPercent: number },
  isEmptyMetrics: boolean
): string {
  const valueClass = isEmptyMetrics
    ? 'metric-item__value metric-item__value--empty'
    : 'metric-item__value';
  const badgeClass = isEmptyMetrics
    ? 'metric-item__delta metric-item__delta--empty'
    : 'metric-item__delta';
  const status = isEmptyMetrics ? '0%' : '';

  return `
    <div class="metrics-grid" role="list">
      <div class="metric-item">
        <p class="metric-item__label">Carbono evitado</p>
        <p class="${valueClass}">${isEmptyMetrics ? '0g CO²e' : `${info.carbon.toFixed(0)}g CO²e`}</p>
        <span class="${badgeClass}">${isEmptyMetrics ? status : `${info.efficiencyPercent.toFixed(0)}%`}</span>
      </div>
      <div class="metric-item">
        <p class="metric-item__label">Energia estimada</p>
        <p class="${valueClass}">${isEmptyMetrics ? '0 Wh' : `${formatBRDecimal(info.energyWh, 1)} Wh`}</p>
        <span class="${badgeClass}">${isEmptyMetrics ? status : 'evitada'}</span>
      </div>
      <div class="metric-item">
        <p class="metric-item__label">Dados não trafegados</p>
        <p class="${valueClass}">${isEmptyMetrics ? '0 KB' : `${formatBRDecimal(info.dataKB, 0)} KB`}</p>
        <span class="${badgeClass}">${isEmptyMetrics ? status : 'sessão'}</span>
      </div>
      <div class="metric-item">
        <p class="metric-item__label">Eficiência atual</p>
        <p class="${valueClass}">${isEmptyMetrics ? '0%' : `${info.efficiencyPercent.toFixed(0)}%`}</p>
        <span class="${badgeClass}">${isEmptyMetrics ? status : 'simulada'}</span>
      </div>
    </div>
    ${isEmptyMetrics ? '<div class="empty-state empty-state--inline"><p class="empty-state__text">O cálculo inicial pode levar alguns minutos para ser concluído.</p></div>' : ''}
  `;
}

function renderPerformanceSection(metrics: MetricsData | null, isEmptyMetrics: boolean, state: PanelState): string {
  const aggregateCarbon = Math.max(0, metrics?.globalAggregateCarbon ?? metrics?.carbon ?? 0);
  const aggregateEnergyWh = Math.max(0, metrics?.globalAggregateEnergyWh ?? metrics?.energyWh ?? 0);
  const aggregateDataKB = Math.max(0, metrics?.globalAggregateDataKB ?? metrics?.dataKB ?? 0);
  const aggregateRequests = Math.max(0, metrics?.globalAggregateRequests ?? metrics?.requests ?? 0);
  const measurementCount = Math.max(0, metrics?.globalMeasurementCount ?? 0);

  const deltaClass = isEmptyMetrics ? 'metric-item__delta metric-item__delta--empty' : 'metric-item__delta';
  const deltaValue = isEmptyMetrics ? '0%' : '';
  const valueReduction = isEmptyMetrics ? '0g CO²e' : `${formatBRDecimal(aggregateCarbon, 1)}g CO²e`;
  const valueEnergy = isEmptyMetrics ? '0 Wh' : `${formatBRDecimal(aggregateEnergyWh, 1)} Wh`;
  const valueData = isEmptyMetrics ? '0 KB' : `${formatBRDecimal(aggregateDataKB, 0)} KB`;
  const valueRequests = isEmptyMetrics ? '0 chamadas' : `${formatBRDecimal(aggregateRequests, 0)} chamadas`;
  const valueClass = isEmptyMetrics ? 'metric-item__value metric-item__value--empty' : 'metric-item__value';
  const hostAppName = state.hostApp?.appName ?? 'sistema';

  return `
    <section aria-labelledby="performance-title">
      <div class="section-header">
        <div class="section-icon section-icon--red" aria-hidden="true">📍</div>
        <h2 class="section-title" id="performance-title">Como está o desempenho do ${escapeHtml(hostAppName)}?</h2>
      </div>
      <div class="metrics-grid">
        <div class="metric-item">
          <p class="metric-item__label">Carbono evitado</p>
          <p class="${valueClass}">${valueReduction}</p>
          <span class="${deltaClass}">${isEmptyMetrics ? deltaValue : `${measurementCount} medições`}</span>
        </div>
        <div class="metric-item">
          <p class="metric-item__label">Energia evitada</p>
          <p class="${valueClass}">${valueEnergy}</p>
          <span class="${deltaClass}">${isEmptyMetrics ? deltaValue : 'agregado'}</span>
        </div>
        <div class="metric-item">
          <p class="metric-item__label">Dados não trafegados</p>
          <p class="${valueClass}">${valueData}</p>
          <span class="${deltaClass}">${isEmptyMetrics ? deltaValue : 'agregado'}</span>
        </div>
        <div class="metric-item">
          <p class="metric-item__label">Requisições evitadas</p>
          <p class="${valueClass}">${valueRequests}</p>
          <span class="${deltaClass}">${isEmptyMetrics ? deltaValue : 'agregado'}</span>
        </div>
      </div>
      ${isEmptyMetrics ? '<div class="empty-state empty-state--inline"><p class="empty-state__text">O cálculo inicial pode levar alguns minutos para ser concluído.</p></div>' : ''}
    </section>
  `;
}

function renderActiveProfileSection(profile: ProfileSchema | null): string {
  if (profile === null) {
    return `
      <section class="active-profile-section" aria-label="Perfil ativo">
        <div class="section-header">
          <div class="section-icon section-icon--blue" aria-hidden="true">👤</div>
          <span class="section-title">Meu perfil</span>
        </div>
        <div class="empty-state empty-state--inline" role="status">
          <p class="empty-state__text">Nenhum perfil ativo no momento.</p>
        </div>
        <button class="btn-alter" data-action="navigate-to-onboarding" type="button">
          Escolher perfil
        </button>
      </section>
    `;
  }

  const reductionBadge = profile.efficiencyLabel
    ? `<span class="profile-reduction-badge">+ ${escapeHtml(profile.efficiencyLabel)}</span>`
    : '';

  const bullets = profile.description
    .split('\n')
    .filter(line => line.trim().length > 0)
    .map(line => `<li>${escapeHtml(line.trim())}</li>`)
    .join('');

  const detailsHtml = bullets
    ? `<ul class="detail-list" aria-label="Características do perfil ativo">${bullets}</ul>`
    : `<div class="empty-state empty-state--inline"><p class="empty-state__text">Sem detalhes disponíveis para este perfil.</p></div>`;

  return `
    <section class="active-profile-section" aria-label="Perfil ativo">
      <div class="section-header">
        <div class="section-icon section-icon--blue" aria-hidden="true">👤</div>
        <span class="section-title">Meu perfil</span>
        <button class="btn-alter" data-action="navigate-to-onboarding" type="button">
          ${iconSettings()}
          Alterar
        </button>
      </div>
      <div class="active-profile__body">
        <div class="active-profile__name-row">
          <p class="active-profile__name">${escapeHtml(profile.name)}</p>
          ${reductionBadge}
        </div>
        ${detailsHtml}
        <button class="btn-details" data-action="navigate-to-controls" type="button">
          ${iconSearch()}
          Ver detalhes
        </button>
      </div>
    </section>
  `;
}

function renderChartEmpty(): string {
  const xMin = 26;
  const xMax = 338;
  return `
    <svg viewBox="0 0 342 140" preserveAspectRatio="none" class="chart-svg">
      <text x="0" y="10"  font-size="9" fill="#bbb" font-family="monospace">6k</text>
      <text x="0" y="34"  font-size="9" fill="#bbb" font-family="monospace">5k</text>
      <text x="0" y="58"  font-size="9" fill="#bbb" font-family="monospace">4k</text>
      <text x="0" y="82"  font-size="9" fill="#bbb" font-family="monospace">3k</text>
      <text x="0" y="106" font-size="9" fill="#bbb" font-family="monospace">2k</text>
      <text x="0" y="130" font-size="9" fill="#bbb" font-family="monospace">1k</text>
      <line x1="${xMin}" y1="6" x2="${xMax}" y2="6" stroke="#e8edf4" stroke-width="1"/>
      <line x1="${xMin}" y1="30" x2="${xMax}" y2="30" stroke="#e8edf4" stroke-width="1"/>
      <line x1="${xMin}" y1="54" x2="${xMax}" y2="54" stroke="#e8edf4" stroke-width="1"/>
      <line x1="${xMin}" y1="78" x2="${xMax}" y2="78" stroke="#e8edf4" stroke-width="1"/>
      <line x1="${xMin}" y1="102" x2="${xMax}" y2="102" stroke="#e8edf4" stroke-width="1"/>
      <line x1="${xMin}" y1="126" x2="${xMax}" y2="126" stroke="#e8edf4" stroke-width="1"/>
      <rect x="${xMin}" y="40" width="${xMax - xMin}" height="86" fill="rgba(59,130,246,0.04)" rx="6"/>
      <text x="182" y="86" text-anchor="middle" font-size="10" fill="#98a2b3" font-family="DM Sans, sans-serif">
        Aguardando dados para iniciar o gráfico
      </text>
    </svg>
  `;
}

function renderChart(series: number[], hoveredPoint: number | null): string {
  const width = 342;
  const xMin = 26;
  const xMax = 338;
  const yTop = 6;
  const yBottom = 126;
  const rawMax = Math.max(...series, 1);
  const minVal = 0;
  const maxVal = getNiceCeil(rawMax * 1.1);
  const span = Math.max(1, maxVal - minVal);
  const step = (xMax - xMin) / Math.max(1, series.length - 1);
  const yTicks = buildYAxisTicks(minVal, maxVal, 6, yTop, yBottom);

  const points = series.map((value, idx) => {
    const x = xMin + idx * step;
    const y = yBottom - ((value - minVal) / span) * (yBottom - yTop);
    return { index: idx, value, x, y };
  });

  const line = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
    .join(' ');
  const area = `${line} L${xMax},${yBottom} L${xMin},${yBottom} Z`;

  const mainPointIdx = series.map((_, idx) => idx);

  const hovered = hoveredPoint !== null ? points[hoveredPoint] : null;
  const tooltipX = hovered ? Math.max(58, Math.min(width - 58, hovered.x)) : 0;
  const tooltipY = hovered ? Math.max(18, hovered.y - 16) : 0;
  const tooltipValue = hovered
    ? `${hovered.value.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} g CO²e`
    : '';

  return `
    <svg viewBox="0 0 342 140" preserveAspectRatio="none" class="chart-svg">
      <defs>
        <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${yTicks.map(tick => `
        <text x="0" y="${(tick.y + 3).toFixed(2)}" font-size="9" fill="#bbb" font-family="monospace">
          ${formatChartAxisValue(tick.value)}
        </text>
        <line x1="${xMin}" y1="${tick.y.toFixed(2)}" x2="${xMax}" y2="${tick.y.toFixed(2)}" stroke="#e8edf4" stroke-width="1"/>
      `).join('')}
      <path d="${area}" fill="url(#chartGrad)"/>
      <path d="${line}" fill="none" stroke="#3b82f6" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${mainPointIdx.map(idx => {
        const p = points[idx];
        return `
          <g class="chart-point-group">
            <circle
              class="chart-point-hit"
              data-chart-point="${p.index}"
              cx="${p.x.toFixed(2)}"
              cy="${p.y.toFixed(2)}"
              r="8"
            />
            <circle
              class="chart-point ${hoveredPoint === p.index ? 'chart-point--active' : ''}"
              cx="${p.x.toFixed(2)}"
              cy="${p.y.toFixed(2)}"
              r="${hoveredPoint === p.index ? '4.2' : '3'}"
            />
          </g>
        `;
      }).join('')}
      ${hovered ? `
        <g class="chart-tooltip">
          <rect x="${(tooltipX - 48).toFixed(2)}" y="${(tooltipY - 14).toFixed(2)}" width="96" height="16" rx="5"/>
          <text x="${tooltipX.toFixed(2)}" y="${(tooltipY - 2).toFixed(2)}" text-anchor="middle">${tooltipValue}</text>
        </g>
      ` : ''}
    </svg>
  `;
}

function buildYAxisTicks(minVal: number, maxVal: number, count: number, yTop: number, yBottom: number): Array<{ value: number; y: number }> {
  const safeCount = Math.max(2, count);
  const ticks: Array<{ value: number; y: number }> = [];
  for (let i = 0; i < safeCount; i += 1) {
    const ratio = i / (safeCount - 1);
    const value = maxVal - (maxVal - minVal) * ratio;
    const y = yTop + (yBottom - yTop) * ratio;
    ticks.push({ value, y });
  }
  return ticks;
}

function formatChartAxisValue(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
  }
  return Math.round(value).toLocaleString('pt-BR');
}

function getNiceCeil(value: number): number {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const factor = 10 ** exponent;
  const normalized = value / factor;
  let rounded: number;
  if (normalized <= 1) rounded = 1;
  else if (normalized <= 2) rounded = 2;
  else if (normalized <= 5) rounded = 5;
  else rounded = 10;
  return rounded * factor;
}

function getPeriodLabels(period: 'year' | 'month' | 'week' | 'day' | 'hour'): string[] {
  switch (period) {
    case 'month':
      return ['01', '05', '09', '13', '17', '21', '25', '29'];
    case 'week':
      return ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
    case 'day':
      return ['00h', '04h', '08h', '12h', '16h', '20h'];
    case 'hour':
      return ['-55m', '-45m', '-35m', '-25m', '-15m', '-5m', 'agora'];
    case 'year':
    default:
      return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  }
}

function getPeriodText(period: 'year' | 'month' | 'week' | 'day' | 'hour'): string {
  switch (period) {
    case 'month':
      return 'último mês';
    case 'week':
      return 'última semana';
    case 'day':
      return 'último dia';
    case 'hour':
      return 'última hora';
    case 'year':
    default:
      return 'último ano';
  }
}

function resolveInfoMetrics(metrics: MetricsData | null): { carbon: number; energyWh: number; dataKB: number; efficiencyPercent: number } {
  if (!hasCoreMetrics(metrics)) {
    return {
      carbon: BASE_INFO.carbon,
      energyWh: 0,
      dataKB: BASE_INFO.liters * 10,
      efficiencyPercent: 0,
    };
  }

  const carbon = Math.max(1, Math.round(metrics?.carbon ?? BASE_INFO.carbon));
  const energyWh = Math.max(0, metrics?.userAggregateEnergyWh ?? metrics?.energyWh ?? carbon / 0.09);
  const dataKB = Math.max(0, metrics?.userAggregateDataKB ?? metrics?.dataKB ?? BASE_INFO.liters * 10);
  const efficiencyPercent = Math.max(0, Math.min(100, metrics?.efficiencyPercent ?? 0));
  const aggregateCarbon = Math.max(1, Math.round(metrics?.userAggregateCarbon ?? carbon));

  return { carbon: aggregateCarbon, energyWh, dataKB, efficiencyPercent };
}

function hasCoreMetrics(metrics: MetricsData | null): boolean {
  if (!metrics) return false;
  return Number.isFinite(metrics.carbon) || Number.isFinite(metrics.requests) || Number.isFinite(metrics.dataKB);
}

function formatBRDecimal(value: number, digits: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function getActiveProfile(state: PanelState): ProfileSchema | null {
  if (state.selectedProfile === null) return null;
  return state.schema.profiles.find(p => p.id === state.selectedProfile) ?? null;
}

function iconClose(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12"/>
  </svg>`;
}

function iconInfo(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/>
    <path d="M12 16v-4M12 8h.01"/>
  </svg>`;
}

function iconHelp(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/>
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>
  </svg>`;
}

function iconRefresh(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
    <path d="M21 3v5h-5"/>
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
    <path d="M8 16H3v5"/>
  </svg>`;
}

function iconSettings(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14"/>
  </svg>`;
}

function iconSearch(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="11" cy="11" r="8"/>
    <path d="m21 21-4.35-4.35"/>
  </svg>`;
}
