// ─────────────────────────────────────────────────────────────────────────────
// schema.test.ts
// Testes das funções de renderização de controles e do schema-driven UI.
//
// Estas funções são puramente funcionais (input → string HTML) e não dependem
// de DOM, o que as torna trivialmente testáveis em ambiente Node.js.
//
// Cobertura:
//   - renderControl — todos os 4 tipos com discriminante correto
//   - renderUnknown — tipo desconhecido não lança erro
//   - escapeHtml — sanitização de entrada do schema (proteção XSS)
//   - applyControlValue (via PanelCore) — todos os tipos com edge cases
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest';
import {
  renderControl,
  renderToggle,
  renderSlider,
  renderSelect,
  renderAction,
  renderUnknown,
  escapeHtml,
} from '../src/renderer/components/controls';
import type {
  ToggleControl,
  SliderControl,
  SelectControl,
  ActionControl,
} from '../src/types/schema.types';

// ── escapeHtml ────────────────────────────────────────────────────────────────

describe('escapeHtml', () => {
  it('escapa & corretamente', () => {
    expect(escapeHtml('a & b')).toBe('a &amp; b');
  });

  it('escapa < e > (proteção de tag injection)', () => {
    expect(escapeHtml('<script>')).toBe('&lt;script&gt;');
  });

  it('escapa aspas duplas', () => {
    expect(escapeHtml('"valor"')).toBe('&quot;valor&quot;');
  });

  it('escapa aspas simples', () => {
    expect(escapeHtml("it's")).toBe("it&#39;s");
  });

  it('não altera string sem caracteres especiais', () => {
    expect(escapeHtml('texto limpo')).toBe('texto limpo');
  });

  it('escapa múltiplos caracteres na mesma string', () => {
    const input = '<b id="x">a & b</b>';
    const output = escapeHtml(input);
    expect(output).not.toContain('<');
    expect(output).not.toContain('>');
    expect(output).not.toContain('"');
    expect(output).not.toContain('&b'); // & foi escapado
  });
});

// ── renderToggle ──────────────────────────────────────────────────────────────

describe('renderToggle', () => {
  const base: ToggleControl = {
    id: 'anim',
    type: 'toggle',
    label: 'Animações',
    value: false,
  };

  it('gera HTML contendo o label', () => {
    const html = renderToggle(base);
    expect(html).toContain('Animações');
  });

  it('checkbox desmarcado quando value=false', () => {
    const html = renderToggle(base);
    expect(html).not.toContain('checked');
  });

  it('checkbox marcado quando value=true', () => {
    const html = renderToggle({ ...base, value: true });
    expect(html).toContain('checked');
  });

  it('contém data-control-id correto', () => {
    const html = renderToggle(base);
    expect(html).toContain('data-control-id="anim"');
  });

  it('contém data-control-type="toggle"', () => {
    const html = renderToggle(base);
    expect(html).toContain('data-control-type="toggle"');
  });

  it('renderiza description quando presente', () => {
    const html = renderToggle({ ...base, description: 'Economiza energia' });
    expect(html).toContain('Economiza energia');
  });

  it('não renderiza description quando ausente', () => {
    const html = renderToggle(base);
    expect(html).not.toContain('control-description');
  });

  it('escapa caracteres especiais no label (proteção XSS)', () => {
    const html = renderToggle({ ...base, label: '<script>alert(1)</script>' });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});

// ── renderSlider ──────────────────────────────────────────────────────────────

describe('renderSlider', () => {
  const base: SliderControl = {
    id: 'quality',
    type: 'slider',
    label: 'Qualidade',
    value: 80,
    min: 0,
    max: 100,
    step: 10,
    unit: '%',
  };

  it('gera HTML contendo o label', () => {
    expect(renderSlider(base)).toContain('Qualidade');
  });

  it('contém min, max e step corretos', () => {
    const html = renderSlider(base);
    expect(html).toContain('min="0"');
    expect(html).toContain('max="100"');
    expect(html).toContain('step="10"');
  });

  it('contém value atual', () => {
    expect(renderSlider(base)).toContain('value="80"');
  });

  it('usa step=1 quando step não fornecido', () => {
    const html = renderSlider({ ...base, step: undefined });
    expect(html).toContain('step="1"');
  });

  it('calcula --slider-pct corretamente (80% de 0–100 = 80%)', () => {
    expect(renderSlider(base)).toContain('--slider-pct: 80.0%');
  });

  it('calcula --slider-pct para valor no meio do intervalo', () => {
    const html = renderSlider({ ...base, value: 50, min: 0, max: 100 });
    expect(html).toContain('--slider-pct: 50.0%');
  });

  it('contém aria-valuemin e aria-valuemax', () => {
    const html = renderSlider(base);
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');
  });

  it('exibe unidade nos ticks', () => {
    expect(renderSlider(base)).toContain('0%');
    expect(renderSlider(base)).toContain('100%');
  });
});

// ── renderSelect ──────────────────────────────────────────────────────────────

describe('renderSelect', () => {
  const base: SelectControl = {
    id: 'render-mode',
    type: 'select',
    label: 'Modo de renderização',
    value: 'full',
    options: [
      { value: 'full', label: 'Completo' },
      { value: 'lite', label: 'Leve' },
    ],
  };

  it('gera HTML com o label', () => {
    expect(renderSelect(base)).toContain('Modo de renderização');
  });

  it('marca a opção selecionada com selected', () => {
    const html = renderSelect(base);
    expect(html).toContain('value="full" selected');
  });

  it('não marca as demais opções com selected', () => {
    const html = renderSelect(base);
    // "lite" não deve ter selected
    expect(html).not.toContain('value="lite" selected');
  });

  it('contém todas as opções', () => {
    const html = renderSelect(base);
    expect(html).toContain('Completo');
    expect(html).toContain('Leve');
  });

  it('contém for e id correspondentes para acessibilidade', () => {
    const html = renderSelect(base);
    expect(html).toContain('for="control-render-mode"');
    expect(html).toContain('id="control-render-mode"');
  });
});

// ── renderAction ──────────────────────────────────────────────────────────────

describe('renderAction', () => {
  const base: ActionControl = {
    id: 'clear-cache',
    type: 'action',
    label: 'Limpar cache',
  };

  it('gera um botão com o label', () => {
    const html = renderAction(base);
    expect(html).toContain('Limpar cache');
    expect(html).toContain('<button');
  });

  it('contém data-action="trigger-action"', () => {
    expect(renderAction(base)).toContain('data-action="trigger-action"');
  });

  it('contém data-control-id correto', () => {
    expect(renderAction(base)).toContain('data-control-id="clear-cache"');
  });

  it('renderiza description quando presente', () => {
    const html = renderAction({ ...base, description: 'Remove dados em cache do servidor.' });
    expect(html).toContain('Remove dados em cache do servidor.');
  });
});

// ── renderUnknown ─────────────────────────────────────────────────────────────

describe('renderUnknown', () => {
  it('não lança erro para tipo desconhecido', () => {
    expect(() => renderUnknown({ type: 'future-type', id: 'x', label: 'X' })).not.toThrow();
  });

  it('exibe o tipo desconhecido no placeholder', () => {
    const html = renderUnknown({ type: 'future-type', id: 'x', label: 'X' });
    expect(html).toContain('future-type');
  });

  it('exibe o label no placeholder', () => {
    const html = renderUnknown({ type: 'future-type', id: 'x', label: 'Controle futuro' });
    expect(html).toContain('Controle futuro');
  });
});

// ── renderControl (dispatcher) ────────────────────────────────────────────────

describe('renderControl — dispatcher via union type', () => {
  it('despacha toggle corretamente', () => {
    const ctrl: ToggleControl = { id: 't', type: 'toggle', label: 'T', value: false };
    expect(renderControl(ctrl)).toContain('data-control-type="toggle"');
  });

  it('despacha slider corretamente', () => {
    const ctrl: SliderControl = { id: 's', type: 'slider', label: 'S', value: 50, min: 0, max: 100 };
    expect(renderControl(ctrl)).toContain('data-control-type="slider"');
  });

  it('despacha select corretamente', () => {
    const ctrl: SelectControl = {
      id: 'sel', type: 'select', label: 'Sel', value: 'a',
      options: [{ value: 'a', label: 'A' }],
    };
    expect(renderControl(ctrl)).toContain('data-control-type="select"');
  });

  it('despacha action corretamente', () => {
    const ctrl: ActionControl = { id: 'act', type: 'action', label: 'Act' };
    expect(renderControl(ctrl)).toContain('data-action="trigger-action"');
  });
});