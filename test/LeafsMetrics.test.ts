import { expect } from '@esm-bundle/chai';
import { calculateMetricSnapshot, resetMetricClock } from '../src/runtime/metrics';
import type { PanelSchema } from '../src/types/schema.types';

const baseline = {
  requestsPerHour: 100,
  dataKBPerHour: 1000,
  energyWhPerRequest: 1,
  energyWhPerDataKB: 0.1,
  carbonGramPerWh: 0.5,
  maxMeasurementHours: 1,
  version: 'test-baseline',
};

describe('LEAFS sustainability metrics', () => {
  it('uses value-specific impacts and caps the measurement window', () => {
    const schema: PanelSchema = {
      profiles: [],
      controls: [
        {
          id: 'data-mode',
          type: 'select',
          label: 'Data mode',
          bind: 'mode',
          defaultValue: 'standard',
          value: 'eco',
          options: [
            { value: 'standard', label: 'Standard' },
            { value: 'eco', label: 'Eco' },
          ],
          impact: {
            byValue: {
              eco: { requestsReduction: 0.2, dataReduction: 0.5 },
            },
          },
        },
      ],
    };

    resetMetricClock(0);
    const snapshot = calculateMetricSnapshot(
      schema,
      { mode: 'eco' },
      2 * 3_600_000,
      baseline
    );

    expect(snapshot.requests).to.equal(20);
    expect(snapshot.dataKB).to.equal(500);
    expect(snapshot.energyWh).to.equal(70);
    expect(snapshot.carbon).to.equal(35);
    expect(snapshot.efficiencyPercent).to.equal(35);
    expect(snapshot.durationHours).to.equal(1);
    expect(snapshot.requestReductionRate).to.equal(0.2);
    expect(snapshot.dataReductionRate).to.equal(0.5);
    expect(snapshot.baselineVersion).to.equal('test-baseline');
  });

  it('does not infer savings for values without declared impact', () => {
    const schema: PanelSchema = {
      profiles: [],
      controls: [
        {
          id: 'page-size',
          type: 'select',
          label: 'Page size',
          bind: 'pageSize',
          defaultValue: 10,
          value: '25',
          options: [
            { value: '5', label: '5' },
            { value: '10', label: '10' },
            { value: '25', label: '25' },
          ],
          impact: {
            byValue: {
              '5': { requestsReduction: 0.1, dataReduction: 0.2 },
            },
          },
        },
      ],
    };

    resetMetricClock(0);
    const snapshot = calculateMetricSnapshot(schema, { pageSize: 25 }, 3_600_000, baseline);

    expect(snapshot.requests).to.equal(0);
    expect(snapshot.dataKB).to.equal(0);
    expect(snapshot.energyWh).to.equal(0);
    expect(snapshot.efficiencyPercent).to.equal(0);
  });
});
