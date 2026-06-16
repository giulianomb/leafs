import { expect } from '@esm-bundle/chai';
import { LeafsRuntime } from '../src/runtime/LeafsRuntime';
import type { PanelSchema, PreferencePatch, PreferenceTree } from '../src/types/schema.types';

const schema: PanelSchema = {
  profiles: [
    {
      id: 'eco',
      name: 'Economico',
      description: 'Reduz carga da interface',
      controlIds: ['show-news', 'show-sidebar', 'show-shortcuts'],
    },
  ],
  controls: [
    {
      id: 'show-news',
      type: 'toggle',
      label: 'Noticias',
      bind: 'layout.news',
      defaultValue: true,
    },
    {
      id: 'show-sidebar',
      type: 'toggle',
      label: 'Barra lateral',
      bind: 'layout.sidebar',
      defaultValue: true,
    },
    {
      id: 'show-shortcuts',
      type: 'toggle',
      label: 'Atalhos',
      bind: 'layout.shortcuts',
      defaultValue: true,
    },
  ],
};

describe('LeafsRuntime declarative preferences', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('applies multiple controls as one atomic patch and one save call', async () => {
    const saveCalls: Array<{ patch: PreferencePatch; preferences: PreferenceTree }> = [];
    let schemaUpdates = 0;

    const runtime = new LeafsRuntime({
      schema,
      userId: 'user-1',
      preferences: {
        save: async (patch, preferences) => {
          saveCalls.push({ patch, preferences });
          return { preferences };
        },
      },
      onSchemaChange: () => {
        schemaUpdates += 1;
      },
    });

    await runtime.initialize();
    const patch = await runtime.applyControls([
      { controlId: 'show-news', value: false },
      { controlId: 'show-sidebar', value: false },
      { controlId: 'show-shortcuts', value: false },
    ]);

    expect(patch).to.deep.equal({
      layout: {
        news: false,
        sidebar: false,
        shortcuts: false,
      },
    });
    expect(saveCalls).to.have.length(1);
    expect(saveCalls[0].patch).to.deep.equal(patch);
    expect(saveCalls[0].preferences).to.deep.equal({
      layout: {
        news: false,
        sidebar: false,
        shortcuts: false,
      },
    });
    expect(schemaUpdates).to.equal(1);
  });

  it('does not save, publish schema or metrics when the patch does not change preferences', async () => {
    let saves = 0;
    let schemaUpdates = 0;
    let metricSaves = 0;
    let metricLoads = 0;

    const runtime = new LeafsRuntime({
      schema,
      userId: 'user-2',
      preferences: {
        save: async () => {
          saves += 1;
        },
      },
      metrics: {
        save: async snapshot => {
          metricSaves += 1;
          return { latest: snapshot };
        },
        loadAggregate: async () => {
          metricLoads += 1;
        },
      },
      onSchemaChange: () => {
        schemaUpdates += 1;
      },
    });

    await runtime.initialize();
    metricLoads = 0;

    await runtime.applyControls([
      { controlId: 'show-news', value: true },
      { controlId: 'show-sidebar', value: true },
      { controlId: 'show-shortcuts', value: true },
    ]);

    expect(saves).to.equal(0);
    expect(schemaUpdates).to.equal(0);
    expect(metricSaves).to.equal(0);
    expect(metricLoads).to.equal(0);
  });
});
