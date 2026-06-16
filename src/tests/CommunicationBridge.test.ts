// @vitest-environment happy-dom
// ─────────────────────────────────────────────────────────────────────────────
// CommunicationBridge.test.ts
// Testes unitários do protocolo de Custom Events.
//
// Cobertura:
//   - dispatchCommand — dispara evento com payload correto
//   - dispatchProfileSelected — dispara evento com profileId correto
//   - handleSchemaUpdate — atualiza Core ao receber schema-update
//   - handleMetricsUpdate — atualiza Core ao receber metrics-update
//   - Payloads inválidos — emitem aviso e não alteram Core
//   - destroy — remove listeners sem memory leak
//   - EVENTS — constante com os nomes corretos
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CommunicationBridge, EVENTS } from '../src/bridge/CommunicationBridge';
import { PanelCore } from '../src/core/PanelCore';
import type { PanelSchema } from '../src/types/schema.types';

// ── Ambiente de teste (simula document com EventTarget) ───────────────────────
// Node.js 22 expõe EventTarget e CustomEvent globalmente — não é necessário mock.

function makeSchema(): PanelSchema {
  return {
    profiles: [
      { id: 'eco', name: 'Eco', description: 'Modo econômico' },
    ],
    controls: [
      { id: 'anim', type: 'toggle', label: 'Animações', value: false },
    ],
  };
}

function makeCore(): PanelCore {
  return new PanelCore(makeSchema());
}

// ── Constantes de eventos ─────────────────────────────────────────────────────

describe('EVENTS', () => {
  it('define os quatro nomes de evento esperados', () => {
    expect(EVENTS.SCHEMA_UPDATE).toBe('sustainability:schema-update');
    expect(EVENTS.METRICS_UPDATE).toBe('sustainability:metrics-update');
    expect(EVENTS.COMMAND).toBe('sustainability:command');
    expect(EVENTS.PROFILE_SELECTED).toBe('sustainability:profile-selected');
  });
});

// ── dispatchCommand ───────────────────────────────────────────────────────────

describe('CommunicationBridge — dispatchCommand', () => {
  it('dispara sustainability:command com controlId e value corretos (boolean)', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);

    let captured: { controlId: string; value: boolean | number | string } | null = null;
    document.addEventListener(EVENTS.COMMAND, (e) => {
      captured = (e as CustomEvent).detail;
    });

    bridge.dispatchCommand('anim', true);

    expect(captured).not.toBeNull();
    expect(captured!.controlId).toBe('anim');
    expect(captured!.value).toBe(true);

    bridge.destroy();
  });

  it('dispara com value numérico', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);

    let captured: { value: boolean | number | string } | null = null;
    document.addEventListener(EVENTS.COMMAND, (e) => {
      captured = (e as CustomEvent).detail;
    }, { once: true });

    bridge.dispatchCommand('quality', 75);
    expect(captured!.value).toBe(75);

    bridge.destroy();
  });

  it('dispara com value string', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);

    let captured: { value: boolean | number | string } | null = null;
    document.addEventListener(EVENTS.COMMAND, (e) => {
      captured = (e as CustomEvent).detail;
    }, { once: true });

    bridge.dispatchCommand('render', 'lite');
    expect(captured!.value).toBe('lite');

    bridge.destroy();
  });
});

// ── dispatchProfileSelected ───────────────────────────────────────────────────

describe('CommunicationBridge — dispatchProfileSelected', () => {
  it('dispara sustainability:profile-selected com profileId correto', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);

    let captured: { profileId: string } | null = null;
    document.addEventListener(EVENTS.PROFILE_SELECTED, (e) => {
      captured = (e as CustomEvent).detail;
    }, { once: true });

    bridge.dispatchProfileSelected('eco');

    expect(captured).not.toBeNull();
    expect(captured!.profileId).toBe('eco');

    bridge.destroy();
  });
});

// ── handleSchemaUpdate (entrada de eventos) ───────────────────────────────────

describe('CommunicationBridge — recebe schema-update', () => {
  it('atualiza o Core com o novo schema ao receber o evento', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);

    const novoSchema: PanelSchema = {
      profiles: [{ id: 'novo', name: 'Novo', description: 'Schema atualizado via evento' }],
    };

    document.dispatchEvent(
      new CustomEvent(EVENTS.SCHEMA_UPDATE, { detail: { schema: novoSchema } })
    );

    expect(core.getState().schema.profiles[0].id).toBe('novo');
    expect(core.getState().selectedProfile).toBeNull(); // resetado pelo updateSchema

    bridge.destroy();
  });

  it('emite aviso e não altera Core para payload sem schema', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const stateBefore = core.getState();
    document.dispatchEvent(
      new CustomEvent(EVENTS.SCHEMA_UPDATE, { detail: {} }) // schema ausente
    );

    expect(core.getState()).toBe(stateBefore); // nada mudou
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('schema-update'));

    warn.mockRestore();
    bridge.destroy();
  });

  it('emite aviso para evento sem detail algum', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    document.dispatchEvent(new CustomEvent(EVENTS.SCHEMA_UPDATE)); // sem detail

    expect(warn).toHaveBeenCalled();

    warn.mockRestore();
    bridge.destroy();
  });
});

// ── handleMetricsUpdate (entrada de eventos) ──────────────────────────────────

describe('CommunicationBridge — recebe metrics-update', () => {
  it('atualiza métricas no Core ao receber o evento', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);

    document.dispatchEvent(
      new CustomEvent(EVENTS.METRICS_UPDATE, {
        detail: { metrics: { carbon: 200, requests: 50, dataKB: 1200 } },
      })
    );

    expect(core.getState().metrics).toEqual({ carbon: 200, requests: 50, dataKB: 1200 });

    bridge.destroy();
  });

  it('emite aviso e não altera métricas para payload inválido', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    document.dispatchEvent(
      new CustomEvent(EVENTS.METRICS_UPDATE, { detail: {} }) // metrics ausente
    );

    expect(core.getState().metrics).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('metrics-update'));

    warn.mockRestore();
    bridge.destroy();
  });
});

// ── destroy — limpeza de listeners ────────────────────────────────────────────

describe('CommunicationBridge — destroy', () => {
  it('para de escutar schema-update após destroy', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);
    bridge.destroy();

    const novoSchema: PanelSchema = {
      profiles: [{ id: 'pos-destroy', name: 'Pós-destroy', description: 'Não deveria chegar' }],
    };

    document.dispatchEvent(
      new CustomEvent(EVENTS.SCHEMA_UPDATE, { detail: { schema: novoSchema } })
    );

    // Core não foi atualizado — listener foi removido
    expect(core.getState().schema.profiles[0].id).toBe('eco');
  });

  it('para de escutar metrics-update após destroy', () => {
    const core = makeCore();
    const bridge = new CommunicationBridge(core);
    bridge.destroy();

    document.dispatchEvent(
      new CustomEvent(EVENTS.METRICS_UPDATE, {
        detail: { metrics: { carbon: 999 } },
      })
    );

    expect(core.getState().metrics).toBeNull(); // não foi atualizado
  });
});