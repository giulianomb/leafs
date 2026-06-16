// ─────────────────────────────────────────────────────────────────────────────
// controls.ts
// Tela de detalhes do perfil ativo. Exibe os controles do perfil selecionado
// e permite que o usuário os modifique individualmente.
//
// @screen      controls
// @consumes    PanelState.schema.profiles, PanelState.selectedProfile
// @emits       data-action="change-control"  → core.updateControlValue()
//              data-action="navigate-back"   → core.navigateTo("dashboard|onboarding")
//              data-action="save-changes"    → bridge.dispatchCommand() por controle do perfil
// @dispatches  CustomEvent "sustainability:command" (via Bridge)
// ─────────────────────────────────────────────────────────────────────────────

import type { PanelState, ProfileSchema, ControlSchema } from '../../types/schema.types';
import { resolveProfileControls as coreResolveProfileControls } from '../../core/PanelCore';
import { renderControl, escapeHtml } from '../components/controls';

export function renderControls(state: PanelState): string {
  const profile = getActiveProfile(state);

  if (profile === null) {
    return renderNoProfileSelected();
  }

  const controls = resolveProfileControls(state, profile);
  const groupedHtml = renderGroupedControls(state, controls);
  const controlsHtml = controls.length > 0
    ? groupedHtml
    : `<div class="empty-state empty-state--inline" role="status"><p class="empty-state__text">Este perfil não possui controles configuráveis.</p></div>`;

  const reductionBadge = profile.efficiencyLabel
    ? `<span class="reduction-pill">${escapeHtml(profile.efficiencyLabel)}</span>`
    : '';

  const bulletPoints = profile.description
    .split('\n')
    .filter(line => line.trim().length > 0)
    .map(line => `<li>${escapeHtml(line.trim())}</li>`)
    .join('');

  const detailsHtml = bulletPoints
    ? `<ul class="detail-list" aria-label="Características do perfil">${bulletPoints}</ul>`
    : `<div class="empty-state empty-state--inline" role="status"><p class="empty-state__text">Este perfil não possui descrição detalhada.</p></div>`;

  return `
    <div class="screen screen--controls">

      <div class="screen__header">
        <button class="btn-back" data-action="navigate-back" type="button">
          ${iconBack()}
          Voltar
        </button>
        <button class="btn-close" data-action="close" type="button" aria-label="Fechar painel">
          ${iconClose()}
        </button>
      </div>

      <h1 class="screen__title">Detalhes do perfil</h1>
      <p class="screen__subtitle">Veja detalhes e modifique seu perfil.</p>

      <section class="profile-summary" aria-label="Resumo do perfil ativo">
        <div class="section-header">
          <div class="section-icon section-icon--blue" aria-hidden="true">👤</div>
          <span class="section-title">Meu perfil</span>
          <button
            class="btn-alter"
            data-action="navigate-to-onboarding"
            type="button"
          >
            ${iconSettings()}
            Alterar
          </button>
        </div>

        <p class="profile-summary__name">${escapeHtml(profile.name)}</p>
        ${reductionBadge}
        ${detailsHtml}
      </section>

      <div class="divider" aria-hidden="true"></div>

      <section aria-labelledby="available-options">
        <div class="section-header">
          <div class="section-icon section-icon--orange" aria-hidden="true">⚙️</div>
          <h2 class="section-title" id="available-options">Opções disponíveis</h2>
        </div>

        <div class="controls-list" role="group" aria-label="Controles do perfil">
          ${controlsHtml}
        </div>
      </section>

      <button class="btn-cta" data-action="save-changes" type="button">
        SALVAR ALTERAÇÕES
      </button>

    </div>
  `;
}

// ── Estado sem perfil selecionado ─────────────────────────────────────────────

function renderNoProfileSelected(): string {
  return `
    <div class="screen screen--controls">
      <div class="screen__header">
        <button class="btn-back" data-action="navigate-back" type="button">
          ${iconBack()}
          Voltar
        </button>
        <button class="btn-close" data-action="close" type="button" aria-label="Fechar painel">
          ${iconClose()}
        </button>
      </div>
      <div class="empty-state" role="status">
        <p class="empty-state__text">Nenhum perfil selecionado. Volte e escolha um perfil.</p>
      </div>
    </div>
  `;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getActiveProfile(state: PanelState): ProfileSchema | null {
  if (state.selectedProfile === null) return null;
  return state.schema.profiles.find(p => p.id === state.selectedProfile) ?? null;
}

// ── Resolução de controles ────────────────────────────────────────────────────
// Re-exporta a função canônica do PanelCore para que o PanelRenderer possa
// importá-la daqui sem criar uma segunda dependência circular.
// Adapta a assinatura (state: PanelState) → (schema: PanelSchema) do Core.
export function resolveProfileControls(
  state: PanelState,
  profile: ProfileSchema
): ControlSchema[] {
  return coreResolveProfileControls(state.schema, profile);
}

function renderGroupedControls(state: PanelState, controls: ControlSchema[]): string {
  const controlsById = new Map(controls.map(control => [control.id, control] as const));
  const categories = state.schema.categories ?? [];

  if (!categories.length) {
    return controls.map(renderControl).join('');
  }

  const sections = categories.map(category => {
    const idsFromCategory = category.controlIds
      ?? (category.controls ?? []).map(control => control.id);

    const sectionControls = idsFromCategory
      .map(id => controlsById.get(id))
      .filter((control): control is ControlSchema => Boolean(control));

    if (!sectionControls.length) return '';

    return `
      <section class="controls-group" aria-label="${escapeHtml(category.name)}">
        <h3 class="controls-group__title">${escapeHtml(category.name)}</h3>
        ${sectionControls.map(renderControl).join('')}
      </section>
    `;
  }).filter(Boolean);

  if (!sections.length) {
    return controls.map(renderControl).join('');
  }

  return sections.join('');
}

// ── Ícones SVG inline ─────────────────────────────────────────────────────────

function iconBack(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
    <path d="M9 14 4 9l5-5"/>
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>
  </svg>`;
}

function iconClose(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12"/>
  </svg>`;
}

function iconSettings(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14"/>
  </svg>`;
}
