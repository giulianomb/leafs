// ─────────────────────────────────────────────────────────────────────────────
// onboarding.ts
// Tela de seleção de perfil. Renderiza os cards de perfil disponíveis no schema,
// gerencia o estado de seleção visual e exibe o botão de confirmação.
//
// @screen      onboarding
// @consumes    PanelState.schema.profiles, PanelState.selectedProfile
// @emits       data-action="select-profile"   → core.selectProfile()
//              data-action="confirm-profile"  → core.navigateTo("dashboard")
// @dispatches  CustomEvent "sustainability:profile-selected" (via Bridge)
// ─────────────────────────────────────────────────────────────────────────────

import type { PanelState, ProfileSchema } from '../../types/schema.types';
import { escapeHtml } from '../components/controls';

export function renderOnboarding(state: PanelState): string {
  const { profiles } = state.schema;
  const currentIndex = getCurrentProfileIndex(profiles, state.selectedProfile);

  const hostAppName = state.hostApp?.appName ?? 'seu sistema';

  if (profiles.length === 0) {
    return renderEmptyState();
  }

  const cardsHtml = profiles.map((profile, index) =>
    renderProfileCard(profile, state.selectedProfile, index)
  ).join('');

  const dotsHtml = profiles.map((_, index) => {
    const active = index === currentIndex;
    return `<div class="carousel-dot ${active ? 'carousel-dot--active' : ''}" aria-hidden="true"></div>`;
  }).join('');

  const confirmButton = state.selectedProfile !== null
    ? `<button class="btn-cta" data-action="confirm-profile" type="button">COMEÇAR</button>`
    : `<button class="btn-cta btn-cta--disabled" type="button" disabled aria-disabled="true">COMEÇAR</button>`;

  return `
    <div class="screen screen--onboarding">

      <div class="screen__header">
        <span class="screen__title">LEAFS início</span>
        <button class="btn-close" data-action="close" type="button" aria-label="Fechar painel">
          ${iconClose()}
        </button>
      </div>
      <p class="screen__subtitle">Como reduzir minha pegada de carbono?</p>

      <div class="divider" aria-hidden="true"></div>

      <section aria-labelledby="what-is-leafs">
        <h2 class="section-heading" id="what-is-leafs">O que é o LEAFS?</h2>
        <p class="body-text">
          LEAFS é uma ferramenta livre e aberta integrada ao ${escapeHtml(hostAppName)}
          para ajudar na redução do impacto ambiental durante o uso da plataforma.
        </p>
        <a
          href="https://leafs.org"
          target="_blank"
          rel="noopener noreferrer"
          class="external-link"
        >
          Saiba mais sobre o projeto
          ${iconExternalLink()}
        </a>
      </section>

      <section aria-labelledby="choose-profile">
        <div class="carousel-header">
          <h2 class="section-heading" id="choose-profile">Escolha um perfil</h2>
          <div class="carousel-nav" aria-label="Navegação do carrossel">
            <button class="carousel-btn" data-action="carousel-prev" type="button" aria-label="Perfil anterior">
              ${iconChevronLeft()}
            </button>
            <button class="carousel-btn" data-action="carousel-next" type="button" aria-label="Próximo perfil">
              ${iconChevronRight()}
            </button>
          </div>
        </div>

        <div class="carousel-viewport" role="region" aria-label="Carrossel de perfis">
          <div
            class="carousel-track"
            role="listbox"
            aria-label="Perfis disponíveis"
            style="transform: translateX(-${currentIndex * 100}%);"
          >
            ${cardsHtml}
          </div>
        </div>

        <div class="carousel-dots" aria-hidden="true">
          ${dotsHtml}
        </div>
      </section>

      <div class="info-box" role="note">
        ${iconInfo()}
        <p class="info-box__text">
          Você pode sempre verificar o quanto reduziu suas emissões ao utilizar o LEAFS.
        </p>
      </div>

      ${confirmButton}

    </div>
  `;
}

// ── Cards de perfil ───────────────────────────────────────────────────────────

function renderProfileCard(
  profile: ProfileSchema,
  selectedProfileId: string | null,
  index: number
): string {
  const isActive  = profile.id === selectedProfileId;

  const badge = profile.efficiencyLabel
    ? `<span class="profile-card__badge">${escapeHtml(profile.efficiencyLabel)}</span>`
    : '';

  const checkmark = isActive
    ? `<div class="profile-card__check" aria-hidden="true">${iconCheck()}</div>`
    : '';

  const bulletPoints = profile.description
    .split('\n')
    .filter(line => line.trim().length > 0)
    .map(line => `<li>${escapeHtml(line.trim())}</li>`)
    .join('');

  return `
    <div
      class="profile-card ${isActive ? 'profile-card--active' : ''}"
      role="option"
      aria-selected="${isActive}"
      data-action="select-profile"
      data-profile-id="${escapeHtml(profile.id)}"
      data-profile-index="${index}"
      tabindex="0"
    >
      ${badge}
      ${checkmark}
      <p class="profile-card__name">${escapeHtml(profile.name)}</p>
      <ul class="profile-card__list" aria-label="Características do perfil">
        ${bulletPoints}
      </ul>
    </div>
  `;
}

// ── Estado vazio ──────────────────────────────────────────────────────────────

function renderEmptyState(): string {
  return `
    <div class="screen screen--onboarding">
      <div class="screen__header">
        <span class="screen__title">LEAFS início</span>
        <button class="btn-close" data-action="close" type="button" aria-label="Fechar painel">
          ${iconClose()}
        </button>
      </div>
      <div class="empty-state" role="status" aria-live="polite">
        <p class="empty-state__text">Carregando perfis disponíveis...</p>
      </div>
    </div>
  `;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getCurrentProfileIndex(
  profiles: ProfileSchema[],
  selectedId: string | null
): number {
  if (selectedId === null) return 0;
  const index = profiles.findIndex(p => p.id === selectedId);
  return index === -1 ? 0 : index;
}

// ── Ícones SVG inline ─────────────────────────────────────────────────────────

function iconClose(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12"/>
  </svg>`;
}

function iconCheck(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" aria-hidden="true">
    <path d="m5 12 5 5L20 7"/>
  </svg>`;
}

function iconChevronLeft(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
    <path d="m15 18-6-6 6-6"/>
  </svg>`;
}

function iconChevronRight(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
    <path d="m9 18 6-6-6-6"/>
  </svg>`;
}

function iconExternalLink(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>
  </svg>`;
}

function iconInfo(): string {
  return `<svg class="info-box__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/>
    <path d="M12 16v-4M12 8h.01"/>
  </svg>`;
}
