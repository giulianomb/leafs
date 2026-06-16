# LEAFS Sustainability Panel

Biblioteca JavaScript/TypeScript independente que injeta um painel de sustentabilidade em qualquer site, sem dependências de runtime. Permite que usuários finais controlem comportamentos energéticos de aplicações web.

> Desenvolvida como prova de conceito para dissertação de mestrado.  
> Modelo de interface validado em Figma · Implementação em Web Components nativos.

> A arquitetura do estudo de caso Conecta Servidor está documentada fora da biblioteca, em `../docs/LEAFS_ARQUITETURA_FINAL.md`.

---

## Instalação

### Via CDN (zero configuração)

```html
<script src="https://cdn.jsdelivr.net/npm/leafs-sustainability-panel/dist/leafs-sustainability-panel.umd.js"></script>

<script>
  LeafsPanel.init({
    position: 'bottom-right',
    schema: {
      profiles: [
        {
          id: 'eco',
          name: 'Uso Sustentável',
          description: 'Reduz animações.\nCarrega imagens em qualidade menor.',
          efficiencyLabel: '33% mais eficiente',
          controls: [
            { id: 'reduce-anim', type: 'toggle', label: 'Reduzir animações', value: false },
            { id: 'img-quality', type: 'slider', label: 'Qualidade de imagens', value: 80, min: 0, max: 100, step: 10, unit: '%' }
          ]
        }
      ]
    }
  });
</script>
```

### Via npm

```bash
npm install leafs-sustainability-panel
```

```typescript
import { LeafsPanel } from 'leafs-sustainability-panel';

await LeafsPanel.init({
  position: 'bottom-right',
  schema: { /* ver seção Schema */ },
  listeners: {
    onCommand: ({ controlId, value }) => {
      // Aplicar a mudança no site hospedeiro
      applyFeature(controlId, value);
    },
    onProfileSelected: ({ profileId }) => {
      console.log('Perfil ativo:', profileId);
    }
  }
});
```

### Integração mínima

Para o caso comum, a aplicação hospedeira precisa apenas importar a biblioteca
e fornecer um schema:

```typescript
import { LeafsPanel } from 'leafs-sustainability-panel';
import { schema } from './leafs.schema';

await LeafsPanel.init({
  schema,
  hostApp: {
    appName: 'Portal Institucional'
  }
});
```

### Integração declarativa com preferências

Quando o schema define `bind`, `defaultValue`, `preset` e `valueMap`, o LEAFS
passa a aplicar e persistir as escolhas sem exigir que a aplicação traduza cada
controle manualmente.

```typescript
import { LeafsPanel } from 'leafs-sustainability-panel';
import { schema } from './leafs.schema';

await LeafsPanel.init({
  userId: usuario.id,
  schema,
  preferences: {
    defaults: {
      disableTours: false,
      table: { itemsPerPage: 10 }
    },
    load: async () => {
      const response = await api.get('/me/leafs/preferences');
      return {
        preferences: response.data.preferences,
        activeProfileId: response.data.activeProfileId
      };
    },
    save: async (patch, preferences) => {
      const response = await api.put('/me/leafs/preferences', { preferences });
      return {
        preferences: response.data.preferences,
        activeProfileId: response.data.activeProfileId
      };
    }
  }
});
```

Nesse modelo, a aplicação hospedeira continua responsável por aplicar as
políticas no próprio domínio. A leitura deve ser feita pela fachada:

```typescript
const guidanceDisabled = LeafsPanel.policy.enabled('disableGuidance');
const tableConfig = LeafsPanel.policy.table('table');
```

Quando a aplicação já possui um botão próprio para abrir o painel, informe
diretamente o seletor ou o elemento:

```typescript
await LeafsPanel.init({
  schema,
  trigger: '#leafs-trigger-btn'
});
```

---

## Schema

O schema é o contrato central. Define os perfis disponíveis e os controles que cada um expõe. Passado uma única vez na inicialização; pode ser atualizado em runtime via evento (ver seção de Eventos).

### Estrutura completa

```typescript
interface PanelSchema {
  profiles:    ProfileSchema[];
  controls?:   ControlSchema[];   // catálogo global — referenciado por controlIds
  categories?: CategorySchema[];  // agrupa controles na tela de detalhes
}

interface ProfileSchema {
  id:               string;
  name:             string;
  description:      string;         // suporta \n para múltiplas linhas
  icon?:            string;
  efficiencyLabel?: string;         // ex: "33% mais eficiente"
  preset?:          PreferencePatch; // preferências aplicadas ao selecionar o perfil
  controlIds?:      string[];       // referencia controles do catálogo por ID
  controls?:        ControlSchema[]; // controles inline (alternativa ao controlIds)
}

interface CategorySchema {
  id:          string;
  name:        string;
  icon?:       string;
  controlIds?: string[];
  controls?:   ControlSchema[];
}

// Controles são um union type discriminado pelo campo "type"
type ControlSchema =
  | { type: 'toggle'; id: string; label: string; description?: string; value?: boolean; bind?: string; defaultValue?: PreferenceValue; impact?: SustainabilityImpact }
  | { type: 'slider'; id: string; label: string; description?: string; value?: number; bind?: string; defaultValue?: PreferenceValue; impact?: SustainabilityImpact; min: number; max: number; step?: number; unit?: string }
  | { type: 'select'; id: string; label: string; description?: string; value?: string; bind?: string; defaultValue?: PreferenceValue; impact?: SustainabilityImpact; valueMap?: Record<string, PreferencePatch>; options: Array<{ value: string; label: string }> }
  | { type: 'action'; id: string; label: string; description?: string }

interface SustainabilityImpact {
  requestsReduction?: number;
  dataReduction?: number;
  energyWh?: number;
  byValue?: Record<string, SustainabilityImpact>;
}
```

### Controles declarativos

`bind` liga um controle a um caminho de preferência. Caminhos aninhados usam
notação com ponto:

```typescript
{
  id: 'table-page-size',
  type: 'select',
  label: 'Itens por página',
  bind: 'table.itemsPerPage',
  defaultValue: 10,
  impact: {
    byValue: {
      '5': { requestsReduction: 0.07, dataReduction: 0.18 }
    }
  },
  options: [
    { value: '5', label: '5 itens' },
    { value: '10', label: '10 itens' }
  ]
}
```

`valueMap` cobre controles em que o valor selecionado precisa aplicar um patch
maior do que um único campo:

```typescript
{
  id: 'table-columns',
  type: 'select',
  label: 'Colunas da tabela',
  defaultValue: 'complete',
  impact: {
    byValue: {
      compact: { dataReduction: 0.35 }
    }
  },
  valueMap: {
    complete: { table: { columns: ['id', 'status', 'owner', 'date'] } },
    compact: { table: { columns: ['id', 'status', 'date'] } }
  },
  options: [
    { value: 'complete', label: 'Completa' },
    { value: 'compact', label: 'Compacta' }
  ]
}
```

`preset` aplica um conjunto de preferências quando um perfil é selecionado:

```typescript
{
  id: 'eco',
  name: 'Econômico',
  description: 'Reduz atualizações, dados carregados e recursos secundários.',
  preset: {
    disableTours: true,
    table: { itemsPerPage: 5, columns: ['id', 'status', 'date'] }
  },
  controlIds: ['table-page-size', 'table-columns']
}
```

### Exemplo completo com catálogo compartilhado

Quando múltiplos perfis compartilham controles, defina-os no catálogo global (`controls` raiz ou em `categories`) e referencie por `controlIds`. Isso garante que alterações no controle reflitam automaticamente em todos os perfis.

```typescript
await LeafsPanel.init({
  schema: {
    profiles: [
      {
        id: 'eco-max',
        name: 'Máxima Eficiência',
        description: 'Minimiza consumo energético.\nDesativa recursos não essenciais.',
        efficiencyLabel: '50% mais eficiente',
        controlIds: ['reduce-anim', 'img-quality', 'render-mode']
      },
      {
        id: 'balanced',
        name: 'Balanceado',
        description: 'Equilíbrio entre experiência e sustentabilidade.',
        efficiencyLabel: '20% mais eficiente',
        controlIds: ['reduce-anim']
      }
    ],
    categories: [
      {
        id: 'visual',
        name: 'Experiência Visual',
        controls: [
          { id: 'reduce-anim',  type: 'toggle', label: 'Reduzir animações',     value: false },
          { id: 'img-quality',  type: 'slider', label: 'Qualidade de imagens',  value: 80, min: 0, max: 100, step: 10, unit: '%' }
        ]
      },
      {
        id: 'rendering',
        name: 'Renderização',
        controls: [
          {
            id: 'render-mode',
            type: 'select',
            label: 'Modo de renderização',
            value: 'full',
            options: [
              { value: 'full', label: 'Completo' },
              { value: 'lite', label: 'Leve'     }
            ]
          }
        ]
      }
    ]
  }
});
```

---

## Opções de inicialização

```typescript
interface PanelOptions {
  schema?:         PanelSchema;
  schemaProvider?: () => PanelSchema | Promise<PanelSchema>; // alternativa assíncrona
  position?:       'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'; // padrão: 'bottom-right'
  trigger?:        PanelTriggerOptions | SimplePanelTrigger;
  listeners?:      PanelListeners;
  hostApp?:        HostAppConfig;
  userId?:         string | number | null;
  preferences?:    PreferencesAdapter;
  metrics?:        MetricsAdapter;
  initialProfileId?: string | null;
}

type SimplePanelTrigger =
  | 'internal'
  | 'external'
  | 'both'
  | 'none'
  | string      // seletor CSS
  | HTMLElement;

interface PanelTriggerOptions {
  mode?:             'internal' | 'external' | 'both' | 'none'; // padrão: 'internal'
  externalTargets?:  string | HTMLElement | Array<string | HTMLElement>; // seletores CSS ou elementos
  externalEvent?:    keyof DocumentEventMap;                             // padrão: 'click'
  behavior?:         'toggle' | 'open' | 'close';                       // padrão: 'toggle'
}

interface HostAppConfig {
  appName?: string;
  organizationName?: string;
  websiteUrl?: string;
}

interface PanelListeners {
  onCommand?:        (detail: { controlId: string; value: boolean | number | string }) => void;
  onProfileSelected?: (detail: { profileId: string }) => void;
}

interface PreferencesAdapter {
  defaults?: PreferenceTree;
  load?: () => Promise<PreferenceTree | { preferences?: PreferenceTree; activeProfileId?: string | null }>;
  save?: (patch: PreferencePatch, preferences: PreferenceTree) => Promise<PreferenceTree | { preferences?: PreferenceTree; activeProfileId?: string | null } | void>;
}

interface MetricsAdapter {
  save?: (snapshot: MetricSnapshot) => Promise<MetricPayload | MetricsData | void>;
  loadAggregate?: () => Promise<MetricPayload | MetricsData | void>;
  baseline?: Partial<MetricBaseline>;
}

interface MetricBaseline {
  requestsPerHour: number;
  dataKBPerHour: number;
  energyWhPerRequest: number;
  energyWhPerDataKB: number;
  carbonGramPerWh: number;
  maxMeasurementHours: number;
  version?: string;
}
```

### Schema via provider assíncrono

```typescript
await LeafsPanel.init({
  schemaProvider: async () => {
    const res = await fetch('/api/leafs-schema');
    return res.json();
  }
});
```

### Trigger externo

```typescript
await LeafsPanel.init({
  schema: { /* ... */ },
  trigger: '#meu-botao-eco'
});
```

O formato completo continua suportado para cenários que precisam customizar
evento ou comportamento:

```typescript
await LeafsPanel.init({
  schema: { /* ... */ },
  trigger: {
    mode: 'external',
    externalTargets: '#meu-botao-eco',
    externalEvent: 'click',
    behavior: 'toggle'
  }
});
```

---

## API imperativa

```typescript
LeafsPanel.open();    // abre o painel
LeafsPanel.close();   // fecha o painel
LeafsPanel.toggle();  // alterna
LeafsPanel.policy.get('table.itemsPerPage', 10); // lê uma preferência
LeafsPanel.policy.enabled('disableTours');       // lê uma preferência booleana
LeafsPanel.policy.number('table.itemsPerPage', 10); // lê número com fallback
LeafsPanel.policy.object('homeBlocks', {});      // lê objeto/subárvore
LeafsPanel.policy.list('table.columns', []);     // lê lista
LeafsPanel.policy.table('table');                // lê uma subárvore de preferência

// Registrar listeners depois da inicialização
const unsubscribe = LeafsPanel.listen({
  onCommand: ({ controlId, value }) => { /* ... */ }
});
unsubscribe(); // remove os listeners
```

---

## Contrato de Eventos (Custom Events)

O painel se comunica com sistemas externos via Custom Events no `document`. Nenhuma das partes precisa conhecer a outra — apenas o contrato abaixo.

### Eventos emitidos pelo painel

| Evento | Direção | Payload |
|---|---|---|
| `sustainability:command` | Painel → Host | `{ controlId: string, value: boolean \| number \| string }` |
| `sustainability:profile-selected` | Painel → Host | `{ profileId: string }` |

```typescript
// Escutar comandos do painel via Custom Event (alternativa aos listeners do init)
document.addEventListener('sustainability:command', (event) => {
  const { controlId, value } = (event as CustomEvent).detail;
  applyFeature(controlId, value);
});
```

### Eventos aceitos pelo painel

| Evento | Direção | Payload |
|---|---|---|
| `sustainability:schema-update` | Host → Painel | `{ schema: PanelSchema }` |
| `sustainability:metrics-update` | Host → Painel | `{ metrics: MetricsData }` |

```typescript
// Atualizar o schema em runtime
document.dispatchEvent(new CustomEvent('sustainability:schema-update', {
  detail: { schema: novoSchema }
}));

// Enviar métricas para o dashboard
document.dispatchEvent(new CustomEvent('sustainability:metrics-update', {
  detail: {
    metrics: {
      carbon:   120,   // g CO²e estimados na sessão
      requests: 45,    // número de requisições HTTP
      dataKB:   1240   // KB transferidos
    }
  }
}));
```

### Importando tipos dos eventos (TypeScript)

```typescript
import type {
  CommandEventDetail,
  ProfileSelectedEventDetail
} from 'leafs-sustainability-panel';
import { EVENTS } from 'leafs-sustainability-panel';

document.addEventListener(EVENTS.COMMAND, (event) => {
  const detail = (event as CustomEvent<CommandEventDetail>).detail;
  console.log(detail.controlId, detail.value);
});
```

---

## Métricas do dashboard (`MetricsData`)

```typescript
interface MetricsData {
  carbon?:   number;          // g CO²e estimados economizados na sessão
  requests?: number;          // requisições HTTP estimadas como evitadas
  dataKB?:   number;          // KB estimados como evitados
  energyWh?: number;          // energia estimada economizada
  efficiencyPercent?: number; // percentual estimado de eficiência
  [key: string]: number | undefined; // campos adicionais aceitos mas não exibidos
}
```

Quando controles declaram `impact`, o runtime gera uma medição simulada a cada
abertura do painel, clique no botão de atualização do dashboard ou aplicação de
filtros/controles. A aplicação pode persistir e agregar essas medições usando
`metrics.save`.

```typescript
await LeafsPanel.init({
  schema,
  metrics: {
    baseline: {
      requestsPerHour: 420,
      dataKBPerHour: 18000,
      energyWhPerRequest: 0.12,
      energyWhPerDataKB: 0.002,
      carbonGramPerWh: 0.09,
      maxMeasurementHours: 1,
      version: 'my-app-v1'
    },
    save: async (snapshot) => {
      const response = await api.post('/me/leafs/metrics', snapshot);
      return response.data; // MetricPayload ou MetricsData
    }
  }
});
```

Se `baseline` não for informada, o LEAFS usa uma baseline padrão para simulação.
Aplicações reais devem calibrar esses valores com seus próprios dados.

O evento `sustainability:metrics-update` continua suportado para
compatibilidade e integrações que queiram enviar métricas próprias.

---

## Limitações conhecidas

| Limitação | Impacto | Planejamento |
|---|---|---|
| **SSR não suportado** | Custom Elements requerem browser; falha em renderização no servidor | Trabalho futuro — detectar ambiente e adiar registro |
| **CSP restritiva** | Políticas `Content-Security-Policy` que bloqueiam `style-src 'unsafe-inline'` impedem a injeção de estilos no Shadow DOM | Trabalho futuro — distribuir CSS como folha de estilos externa |
| **Schema não atualiza em runtime sem `schema-update`** | Mudanças no schema após `init()` requerem despachar o evento | Comportamento esperado — documentado na Decisão 03 |
| **Sem busca e filtros** | Perfis com muitos controles requerem scroll manual | Fase 2 |
| **Sem internacionalização** | Interface em português; i18n não implementado | Fase 2 |
| **ActionControl não persiste estado** | Controles do tipo `action` disparam um comando mas não têm valor persistido | Comportamento por especificação |

---

## Arquitetura

O painel segue uma separação estrita em quatro camadas internas:

```
Shell (LeafsPanelElement / index.ts)
  └── Ponto de entrada público. Gerencia ciclo de vida do Custom Element.
      Coordena inicialização das demais camadas.

PanelCore (core/PanelCore.ts)
  └── State Machine (Harel, 1987) + Observer (Gamma et al., 1994).
      Fonte única da verdade. Notifica o Renderer a cada mudança de estado.

PanelRenderer (renderer/PanelRenderer.ts)
  └── Lê o estado do Core e atualiza o Shadow DOM.
      Event delegation para todas as interações do usuário.
      Patch cirúrgico para sliders (sem re-render completo durante arrastar).

CommunicationBridge (bridge/CommunicationBridge.ts)
  └── Protocolo de Custom Events. Desacopla o painel da aplicação hospedeira.
      Exporta tipos dos payloads para consumidores TypeScript.

LeafsRuntime (runtime/LeafsRuntime.ts)
  └── Runtime declarativo. Carrega preferências por usuário, hidrata schema,
      aplica bind/valueMap/preset, publica políticas e calcula métricas
      simuladas a partir de impact.
```

As decisões arquiteturais (tecnologia, protocolo, schema, navegação, renderização, distribuição) estão documentadas com contexto, alternativas e consequências na dissertação e nos comentários do código-fonte.

---

## Desenvolvimento e testes

```bash
npm test          # executa os 89 testes unitários
npm run test:watch  # modo watch
```

Os testes cobrem `PanelCore` (State Machine, Observer, controles), `CommunicationBridge` (Custom Events, destroy) e as funções de renderização de controles (todos os 4 tipos, escapeHtml, dispatcher).

---

## Referências

- Harel, D. (1987). *Statecharts: A Visual Formalism for Complex Systems.* Information Sciences, 43(1–2), 69–120. DOI: 10.1016/0167-6423(87)90035-9
- Gamma, E. et al. (1994). *Design Patterns: Elements of Reusable Object-Oriented Software.* Addison-Wesley.
- Peltonen, Mezzalira, Taibi (2021). *Motivations, Benefits, and Issues for Adopting Micro-Frontends.* Information and Software Technology, Elsevier. DOI: 10.1016/j.infsof.2021.106571
- W3C Web Sustainability Guidelines 1.0 — w3.org/TR/web-sustainability-guidelines/
- Green Software Foundation, SCI Specification — greensoftware.foundation/projects/sci
