// ─────────────────────────────────────────────────────────────────────────────
// controls.ts
// Funções puras de renderização para cada tipo de controle.
// Nenhuma função acessa o DOM, chama addEventListener ou lê variáveis globais.
// Input: schema do controle. Output: string de HTML.
//
// O HTML gerado será inserido no Shadow DOM pelo PanelRenderer.
// Event delegation no PanelRenderer captura as interações via data-action.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  ToggleControl,
  SliderControl,
  SelectControl,
  ActionControl,
  ControlSchema,
} from '../../types/schema.types';

// ── Toggle ────────────────────────────────────────────────────────────────────

export function renderToggle(control: ToggleControl): string {
  const checked = control.value ? 'checked' : '';
  const description = control.description
    ? `<p class="control-description">${escapeHtml(control.description)}</p>`
    : '';

  return `
    <div class="control-row">
      <div class="control-row__content">
        <span class="control-label">${escapeHtml(control.label)}</span>
        ${description}
      </div>
      <label class="toggle" aria-label="${escapeHtml(control.label)}">
        <input
          type="checkbox"
          ${checked}
          data-action="change-control"
          data-control-id="${escapeHtml(control.id)}"
          data-control-type="toggle"
        >
        <span class="toggle__track" aria-hidden="true"></span>
      </label>
    </div>
  `;
}

// ── Slider ────────────────────────────────────────────────────────────────────

export function renderSlider(control: SliderControl): string {
  const step  = control.step  ?? 1;
  const unit  = control.unit  ?? '';
  const value = typeof control.value === 'number'
    ? control.value
    : typeof control.defaultValue === 'number'
      ? control.defaultValue
      : control.min;
  const range = control.max - control.min;
  const pct   = range > 0
    ? ((value - control.min) / range) * 100
    : 0;

  const description = control.description
    ? `<p class="control-description">${escapeHtml(control.description)}</p>`
    : '';

  return `
    <div class="control-block">
      <p class="control-label control-label--block">${escapeHtml(control.label)}</p>
      <div class="slider-wrapper">
        <input
          type="range"
          class="slider-input"
          min="${control.min}"
          max="${control.max}"
          step="${step}"
          value="${value}"
          style="--slider-pct: ${pct.toFixed(1)}%"
          data-action="change-control"
          data-control-id="${escapeHtml(control.id)}"
          data-control-type="slider"
          aria-label="${escapeHtml(control.label)}"
          aria-valuemin="${control.min}"
          aria-valuemax="${control.max}"
          aria-valuenow="${value}"
        >
        <div class="slider-ticks" aria-hidden="true">
          <span class="slider-tick">${control.min}${unit}</span>
          <span class="slider-tick">${control.max}${unit}</span>
        </div>
      </div>
      ${description}
    </div>
  `;
}

// ── Select ────────────────────────────────────────────────────────────────────

export function renderSelect(control: SelectControl): string {
  const value = typeof control.value === 'string'
    ? control.value
    : typeof control.defaultValue === 'string'
      ? control.defaultValue
      : control.options[0]?.value ?? '';
  const optionsHtml = control.options
    .map(opt => {
      const selected = opt.value === value ? 'selected' : '';
      return `<option value="${escapeHtml(opt.value)}" ${selected}>${escapeHtml(opt.label)}</option>`;
    })
    .join('');

  const description = control.description
    ? `<p class="control-description">${escapeHtml(control.description)}</p>`
    : '';

  return `
    <div class="control-select-row">
      <label class="control-select-label" for="control-${escapeHtml(control.id)}">
        ${escapeHtml(control.label)}
      </label>
      <select
        id="control-${escapeHtml(control.id)}"
        class="control-select"
        data-action="change-control"
        data-control-id="${escapeHtml(control.id)}"
        data-control-type="select"
        aria-label="${escapeHtml(control.label)}"
      >
        ${optionsHtml}
      </select>
      ${description}
    </div>
  `;
}

// ── Action ────────────────────────────────────────────────────────────────────

export function renderAction(control: ActionControl): string {
  const description = control.description
    ? `<p class="control-description">${escapeHtml(control.description)}</p>`
    : '';

  return `
    <div class="control-block">
      <button
        type="button"
        class="btn-action"
        data-action="trigger-action"
        data-control-id="${escapeHtml(control.id)}"
      >
        ${escapeHtml(control.label)}
      </button>
      ${description}
    </div>
  `;
}

// ── Default (tipos desconhecidos) ─────────────────────────────────────────────
// Nunca lança erro — renderiza um placeholder neutro para manter o painel
// funcional mesmo se a biblioteca complementar enviar um tipo novo.

export function renderUnknown(control: { type: string; id: string; label: string }): string {
  return `
    <div class="control-unknown" role="note" aria-label="Controle não suportado">
      <span class="control-unknown__label">${escapeHtml(control.label)}</span>
      <span class="control-unknown__type">Tipo não suportado: ${escapeHtml(control.type)}</span>
    </div>
  `;
}

// ── Dispatcher ────────────────────────────────────────────────────────────────
// Ponto de entrada único para o PanelRenderer: recebe qualquer ControlSchema
// e delega para a função correta via switch discriminado.

export function renderControl(control: ControlSchema): string {
  switch (control.type) {
    case 'toggle': return renderToggle(control);
    case 'slider': return renderSlider(control);
    case 'select': return renderSelect(control);
    case 'action': return renderAction(control);
    default:       return renderUnknown(control);
  }
}

// ── Utilitário ────────────────────────────────────────────────────────────────
// Escapa caracteres HTML para evitar XSS ao inserir dados do schema no DOM.
// Essencial porque o schema vem de fora da biblioteca.

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#39;');
}
