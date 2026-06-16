// ─────────────────────────────────────────────────────────────────────────────
// PanelCore.test.ts
// Testes unitários da State Machine central da biblioteca.
//
// Cobertura:
//   - Inicialização e estado inicial
//   - Navegação entre telas (navigateTo)
//   - Seleção de perfil (selectProfile)
//   - Atualização de controles (updateControlValue) — todos os tipos
//   - Comportamento defensivo (IDs inválidos, tipos errados)
//   - Atualização de schema (updateSchema)
//   - Atualização de métricas (updateMetrics)
//   - Padrão Observer (onStateChange / offStateChange)
//   - Atualização silenciosa (silent=true)
//   - resolveProfileControls e buildControlCatalog (funções exportadas)
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PanelCore, resolveProfileControls, buildControlCatalog } from '../src/core/PanelCore';
import type { PanelSchema } from '../src/types/schema.types';

// ── Schema de fixture reutilizável ────────────────────────────────────────────

function makeSchema(): PanelSchema {
  return {
    profiles: [
      {
        id: 'eco',
        name: 'Eco',
        description: 'Modo econômico',
        controlIds: ['anim', 'quality'],
      },
      {
        id: 'balanced',
        name: 'Balanceado',
        description: 'Equilíbrio',
        controls: [
          { id: 'inline-toggle', type: 'toggle', label: 'Inline', value: false },
        ],
      },
    ],
    controls: [
      { id: 'anim',    type: 'toggle', label: 'Animações',        value: false },
      { id: 'quality', type: 'slider', label: 'Qualidade', value: 80, min: 0, max: 100, step: 10, unit: '%' },
    ],
    categories: [
      {
        id: 'visual',
        name: 'Visual',
        controls: [
          { id: 'render', type: 'select', label: 'Modo', value: 'full', options: [{ value: 'full', label: 'Completo' }, { value: 'lite', label: 'Leve' }] },
        ],
      },
    ],
  };
}

// ── Inicialização ─────────────────────────────────────────────────────────────

describe('PanelCore — inicialização', () => {
  it('começa na tela onboarding', () => {
    const core = new PanelCore(makeSchema());
    expect(core.getState().currentScreen).toBe('onboarding');
  });

  it('estado inicial tem selectedProfile null', () => {
    const core = new PanelCore(makeSchema());
    expect(core.getState().selectedProfile).toBeNull();
  });

  it('estado inicial tem metrics null', () => {
    const core = new PanelCore(makeSchema());
    expect(core.getState().metrics).toBeNull();
  });

  it('estado inicial tem activeCategory null', () => {
    const core = new PanelCore(makeSchema());
    expect(core.getState().activeCategory).toBeNull();
  });

  it('getState retorna objeto readonly (não é referência mutável)', () => {
    const core = new PanelCore(makeSchema());
    const state1 = core.getState();
    core.navigateTo('controls');
    const state2 = core.getState();
    // state1 ainda deve ser onboarding se for snapshot, mas getState retorna
    // o estado atual — o teste confirma que a mudança foi aplicada
    expect(state2.currentScreen).toBe('controls');
    expect(state1).not.toBe(state2);
  });
});

// ── Navegação ─────────────────────────────────────────────────────────────────

describe('PanelCore — navigateTo', () => {
  it('transita para controls', () => {
    const core = new PanelCore(makeSchema());
    core.navigateTo('controls');
    expect(core.getState().currentScreen).toBe('controls');
  });

  it('transita para dashboard', () => {
    const core = new PanelCore(makeSchema());
    core.navigateTo('dashboard');
    expect(core.getState().currentScreen).toBe('dashboard');
  });

  it('transita de volta para onboarding', () => {
    const core = new PanelCore(makeSchema());
    core.navigateTo('controls');
    core.navigateTo('onboarding');
    expect(core.getState().currentScreen).toBe('onboarding');
  });

  it('não notifica listeners se a tela já é a atual', () => {
    const core = new PanelCore(makeSchema());
    const listener = vi.fn();
    core.onStateChange(listener);
    core.navigateTo('onboarding'); // já está em onboarding
    expect(listener).not.toHaveBeenCalled();
  });

  it('notifica listeners ao trocar de tela', () => {
    const core = new PanelCore(makeSchema());
    const listener = vi.fn();
    core.onStateChange(listener);
    core.navigateTo('controls');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

// ── Seleção de perfil ─────────────────────────────────────────────────────────

describe('PanelCore — selectProfile', () => {
  it('seleciona um perfil existente', () => {
    const core = new PanelCore(makeSchema());
    core.selectProfile('eco');
    expect(core.getState().selectedProfile).toBe('eco');
  });

  it('emite aviso e não altera estado para ID inexistente', () => {
    const core = new PanelCore(makeSchema());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    core.selectProfile('inexistente');
    expect(core.getState().selectedProfile).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('inexistente'));
    warn.mockRestore();
  });

  it('não notifica se o mesmo perfil já está selecionado', () => {
    const core = new PanelCore(makeSchema());
    core.selectProfile('eco');
    const listener = vi.fn();
    core.onStateChange(listener);
    core.selectProfile('eco'); // mesmo ID
    expect(listener).not.toHaveBeenCalled();
  });

  it('troca de perfil notifica listeners', () => {
    const core = new PanelCore(makeSchema());
    core.selectProfile('eco');
    const listener = vi.fn();
    core.onStateChange(listener);
    core.selectProfile('balanced');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(core.getState().selectedProfile).toBe('balanced');
  });
});

// ── Atualização de controles ──────────────────────────────────────────────────

describe('PanelCore — updateControlValue', () => {
  it('atualiza toggle em controls raiz', () => {
    const core = new PanelCore(makeSchema());
    core.updateControlValue('anim', true);
    const ctrl = core.getState().schema.controls?.find(c => c.id === 'anim');
    expect(ctrl?.type === 'toggle' && ctrl.value).toBe(true);
  });

  it('atualiza slider com clamping — valor acima do max', () => {
    const core = new PanelCore(makeSchema());
    core.updateControlValue('quality', 200); // max é 100
    const ctrl = core.getState().schema.controls?.find(c => c.id === 'quality');
    expect(ctrl?.type === 'slider' && ctrl.value).toBe(100);
  });

  it('atualiza slider com clamping — valor abaixo do min', () => {
    const core = new PanelCore(makeSchema());
    core.updateControlValue('quality', -50); // min é 0
    const ctrl = core.getState().schema.controls?.find(c => c.id === 'quality');
    expect(ctrl?.type === 'slider' && ctrl.value).toBe(0);
  });

  it('atualiza select com valor válido', () => {
    const core = new PanelCore(makeSchema());
    core.updateControlValue('render', 'lite');
    const cat = core.getState().schema.categories?.find(c => c.id === 'visual');
    const ctrl = cat?.controls?.find(c => c.id === 'render');
    expect(ctrl?.type === 'select' && ctrl.value).toBe('lite');
  });

  it('select com valor fora das opções: emite aviso e mantém valor anterior', () => {
    const core = new PanelCore(makeSchema());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    core.updateControlValue('render', 'invalido');
    const cat = core.getState().schema.categories?.find(c => c.id === 'visual');
    const ctrl = cat?.controls?.find(c => c.id === 'render');
    expect(ctrl?.type === 'select' && ctrl.value).toBe('full'); // manteve
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('invalido'));
    warn.mockRestore();
  });

  it('toggle com tipo errado (string): emite aviso e mantém valor', () => {
    const core = new PanelCore(makeSchema());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    core.updateControlValue('anim', 'sim');
    const ctrl = core.getState().schema.controls?.find(c => c.id === 'anim');
    expect(ctrl?.type === 'toggle' && ctrl.value).toBe(false); // manteve
    warn.mockRestore();
  });

  it('ID inexistente: emite aviso e não altera estado', () => {
    const core = new PanelCore(makeSchema());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stateBefore = core.getState();
    core.updateControlValue('nao-existe', true);
    expect(core.getState()).toBe(stateBefore); // mesma referência = não mudou
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('nao-existe'));
    warn.mockRestore();
  });

  it('silent=true não notifica listeners', () => {
    const core = new PanelCore(makeSchema());
    const listener = vi.fn();
    core.onStateChange(listener);
    core.updateControlValue('anim', true, true); // silent
    expect(listener).not.toHaveBeenCalled();
    // mas o estado deve estar atualizado
    const ctrl = core.getState().schema.controls?.find(c => c.id === 'anim');
    expect(ctrl?.type === 'toggle' && ctrl.value).toBe(true);
  });

  it('silent=false (padrão) notifica listeners', () => {
    const core = new PanelCore(makeSchema());
    const listener = vi.fn();
    core.onStateChange(listener);
    core.updateControlValue('anim', true);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

// ── Métricas ──────────────────────────────────────────────────────────────────

describe('PanelCore — updateMetrics', () => {
  it('armazena métricas e notifica', () => {
    const core = new PanelCore(makeSchema());
    const listener = vi.fn();
    core.onStateChange(listener);
    core.updateMetrics({ carbon: 120, requests: 40, dataKB: 800 });
    expect(core.getState().metrics).toEqual({ carbon: 120, requests: 40, dataKB: 800 });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

// ── Atualização de schema ─────────────────────────────────────────────────────

describe('PanelCore — updateSchema', () => {
  it('preserva o perfil selecionado quando ele continua existindo no novo schema', () => {
    const core = new PanelCore(makeSchema());
    core.selectProfile('eco');

    const novoSchema: PanelSchema = {
      profiles: [
        { id: 'eco', name: 'Eco', description: 'Modo econômico atualizado' },
        { id: 'novo', name: 'Novo', description: 'Novo perfil' },
      ],
      controls: [
        { id: 'anim', type: 'toggle', label: 'Animações', value: true },
      ],
    };

    core.updateSchema(novoSchema);

    expect(core.getState().schema.profiles[0].id).toBe('eco');
    expect(core.getState().selectedProfile).toBe('eco');
    expect(core.getState().activeCategory).toBeNull();
  });

  it('limpa o perfil selecionado quando ele não existe mais no novo schema', () => {
    const core = new PanelCore(makeSchema());
    core.selectProfile('eco');
    const novoSchema: PanelSchema = {
      profiles: [{ id: 'novo', name: 'Novo', description: 'Novo perfil' }],
    };
    core.updateSchema(novoSchema);
    expect(core.getState().schema.profiles[0].id).toBe('novo');
    expect(core.getState().selectedProfile).toBeNull();
    expect(core.getState().activeCategory).toBeNull();
  });

  it('notifica listeners após updateSchema', () => {
    const core = new PanelCore(makeSchema());
    const listener = vi.fn();
    core.onStateChange(listener);
    core.updateSchema({ profiles: [] });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

// ── Observer ──────────────────────────────────────────────────────────────────

describe('PanelCore — Observer', () => {
  it('registra e chama múltiplos listeners', () => {
    const core = new PanelCore(makeSchema());
    const a = vi.fn();
    const b = vi.fn();
    core.onStateChange(a);
    core.onStateChange(b);
    core.navigateTo('controls');
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('offStateChange remove apenas o listener especificado', () => {
    const core = new PanelCore(makeSchema());
    const a = vi.fn();
    const b = vi.fn();
    core.onStateChange(a);
    core.onStateChange(b);
    core.offStateChange(a);
    core.navigateTo('controls');
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('listener que lança erro não derruba os demais', () => {
    const core = new PanelCore(makeSchema());
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const quebrado = vi.fn(() => { throw new Error('falha intencional'); });
    const saudavel = vi.fn();
    core.onStateChange(quebrado);
    core.onStateChange(saudavel);
    core.navigateTo('controls');
    expect(saudavel).toHaveBeenCalledTimes(1); // sobreviveu ao erro
    error.mockRestore();
  });
});

// ── getControlsForProfile ─────────────────────────────────────────────────────

describe('PanelCore — getControlsForProfile', () => {
  it('retorna controles do perfil via controlIds', () => {
    const core = new PanelCore(makeSchema());
    const controls = core.getControlsForProfile('eco');
    const ids = controls.map(c => c.id);
    expect(ids).toContain('anim');
    expect(ids).toContain('quality');
  });

  it('retorna controles inline quando não há controlIds', () => {
    const core = new PanelCore(makeSchema());
    const controls = core.getControlsForProfile('balanced');
    expect(controls.map(c => c.id)).toContain('inline-toggle');
  });

  it('retorna array vazio para ID inexistente', () => {
    const core = new PanelCore(makeSchema());
    const controls = core.getControlsForProfile('inexistente');
    expect(controls).toHaveLength(0);
  });

  it('retorna array vazio quando selectedProfile é null', () => {
    const core = new PanelCore(makeSchema());
    const controls = core.getControlsForProfile(null);
    expect(controls).toHaveLength(0);
  });
});

// ── Funções exportadas ────────────────────────────────────────────────────────

describe('resolveProfileControls (exportada)', () => {
  it('resolve controlIds a partir do catálogo raiz', () => {
    const schema = makeSchema();
    const profile = schema.profiles[0]; // eco, controlIds: ['anim', 'quality']
    const controls = resolveProfileControls(schema, profile);
    expect(controls).toHaveLength(2);
    expect(controls[0].id).toBe('anim');
    expect(controls[1].id).toBe('quality');
  });

  it('retorna controls inline quando controlIds ausente', () => {
    const schema = makeSchema();
    const profile = schema.profiles[1]; // balanced, controls inline
    const controls = resolveProfileControls(schema, profile);
    expect(controls).toHaveLength(1);
    expect(controls[0].id).toBe('inline-toggle');
  });

  it('ignora IDs não encontrados no catálogo sem quebrar', () => {
    const schema = makeSchema();
    const profile = { id: 'test', name: 'T', description: 'T', controlIds: ['anim', 'id-fantasma'] };
    const controls = resolveProfileControls(schema, profile);
    expect(controls).toHaveLength(1); // só 'anim' foi encontrado
    expect(controls[0].id).toBe('anim');
  });
});

describe('buildControlCatalog (exportada)', () => {
  it('indexa controles raiz por ID', () => {
    const schema = makeSchema();
    const catalog = buildControlCatalog(schema);
    expect(catalog.has('anim')).toBe(true);
    expect(catalog.has('quality')).toBe(true);
  });

  it('indexa controles de categorias por ID', () => {
    const schema = makeSchema();
    const catalog = buildControlCatalog(schema);
    expect(catalog.has('render')).toBe(true);
  });

  it('indexa controles inline de perfis por ID', () => {
    const schema = makeSchema();
    const catalog = buildControlCatalog(schema);
    expect(catalog.has('inline-toggle')).toBe(true);
  });
});
