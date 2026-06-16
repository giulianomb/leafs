// ─────────────────────────────────────────────────────────────────────────────
// CommunicationBridge.ts
// Protocolo de Custom Events entre a biblioteca de UI e a biblioteca
// complementar. Nenhuma das duas se conhece — apenas conhecem os nomes
// e payloads dos eventos definidos aqui.
//
// Padrão acadêmico: Observer/Pub-Sub (Gamma et al., 1994; Osmani, patterns.dev)
//
// EVENTOS ESCUTADOS (recebidos da biblioteca complementar):
//   sustainability:schema-update   → atualiza o schema em runtime
//   sustainability:metrics-update  → atualiza os dados do dashboard
//
// EVENTOS DISPARADOS (enviados para a biblioteca complementar):
//   sustainability:command          → usuário interagiu com um controle
//   sustainability:profile-selected → usuário confirmou um perfil
// ─────────────────────────────────────────────────────────────────────────────

import type { PanelCore } from '../core/PanelCore';
import type { PanelSchema, MetricsData } from '../types/schema.types';

// ── Tipos dos payloads dos eventos ────────────────────────────────────────────
// Exportados para que a biblioteca complementar possa tipar seus listeners.

export interface CommandEventDetail {
  controlId: string;
  value: boolean | number | string;
}

export interface CommandsEventDetail {
  commands: CommandEventDetail[];
}

export interface ProfileSelectedEventDetail {
  profileId: string;
}

export interface SchemaUpdateEventDetail {
  schema: PanelSchema;
}

export interface MetricsUpdateEventDetail {
  metrics: MetricsData;
}

// ── Nomes dos eventos como constantes ─────────────────────────────────────────
// Centralizados aqui para evitar strings espalhadas pelo código.

export const EVENTS = {
  SCHEMA_UPDATE:    'sustainability:schema-update',
  METRICS_UPDATE:   'sustainability:metrics-update',
  COMMAND:          'sustainability:command',
  COMMANDS:         'sustainability:commands',
  PROFILE_SELECTED: 'sustainability:profile-selected',
} as const;

// ── CommunicationBridge ───────────────────────────────────────────────────────

export class CommunicationBridge {
  private core: PanelCore;

  // Referências guardadas para poder remover os listeners no destroy()
  private onSchemaUpdate: (e: Event) => void;
  private onMetricsUpdate: (e: Event) => void;

  constructor(core: PanelCore) {
    this.core = core;

    // Bind para garantir o this correto ao remover listeners
    this.onSchemaUpdate  = this.handleSchemaUpdate.bind(this);
    this.onMetricsUpdate = this.handleMetricsUpdate.bind(this);

    // Registrar listeners no document
    document.addEventListener(EVENTS.SCHEMA_UPDATE,  this.onSchemaUpdate);
    document.addEventListener(EVENTS.METRICS_UPDATE, this.onMetricsUpdate);
  }

  // ── Handlers de eventos recebidos ────────────────────────────────────────────

  private handleSchemaUpdate(event: Event): void {
    const detail = (event as CustomEvent<SchemaUpdateEventDetail>).detail;

    if (!detail?.schema) {
      console.warn('[LeafsPanel] schema-update recebido sem payload válido.');
      return;
    }

    this.core.updateSchema(detail.schema);
  }

  private handleMetricsUpdate(event: Event): void {
    const detail = (event as CustomEvent<MetricsUpdateEventDetail>).detail;

    if (!detail?.metrics) {
      console.warn('[LeafsPanel] metrics-update recebido sem payload válido.');
      return;
    }

    this.core.updateMetrics(detail.metrics);
  }

  // ── Dispatchers de eventos enviados ──────────────────────────────────────────

  dispatchCommand(controlId: string, value: boolean | number | string): void {
    document.dispatchEvent(
      new CustomEvent<CommandEventDetail>(EVENTS.COMMAND, {
        detail: { controlId, value },
        bubbles: false,
        cancelable: false,
      })
    );
  }

  dispatchCommands(commands: CommandEventDetail[]): void {
    document.dispatchEvent(
      new CustomEvent<CommandsEventDetail>(EVENTS.COMMANDS, {
        detail: { commands },
        bubbles: false,
        cancelable: false,
      })
    );
  }

  dispatchProfileSelected(profileId: string): void {
    document.dispatchEvent(
      new CustomEvent<ProfileSelectedEventDetail>(EVENTS.PROFILE_SELECTED, {
        detail: { profileId },
        bubbles: false,
        cancelable: false,
      })
    );
  }

  // ── Limpeza ───────────────────────────────────────────────────────────────────
  // Chamado pelo Shell quando o componente é removido do DOM (disconnectedCallback)
  // para não deixar listeners órfãos no document.

  destroy(): void {
    document.removeEventListener(EVENTS.SCHEMA_UPDATE,  this.onSchemaUpdate);
    document.removeEventListener(EVENTS.METRICS_UPDATE, this.onMetricsUpdate);
  }
}
