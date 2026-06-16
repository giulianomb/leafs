import { expect } from '@esm-bundle/chai';
import { LeafsPanel, EVENTS } from '../dist/index.es.js';

const schema = {
  profiles: [
    {
      id: 'eco',
      name: 'Eco',
      description: 'Modo econômico',
      controls: [
        { id: 'anim', type: 'toggle', label: 'Animações', value: false },
      ],
    },
  ],
};

function cleanupDom() {
  LeafsPanel.close();
  document.querySelectorAll('leafs-panel').forEach(el => el.remove());
  document.body.innerHTML = '';
}

describe('LeafsPanel public API', () => {
  afterEach(() => {
    cleanupDom();
  });

  it('initializes with hostApp and creates the Web Component automatically', async () => {
    await LeafsPanel.init({
      schema,
      hostApp: {
        appName: 'Example Portal',
        organizationName: 'Example Organization',
      },
    });

    expect(document.querySelector('leafs-panel')).to.not.equal(null);
  });

  it('accepts simplified CSS selector trigger', async () => {
    const button = document.createElement('button');
    button.id = 'leafs-trigger-btn';
    document.body.appendChild(button);

    await LeafsPanel.init({
      schema,
      trigger: '#leafs-trigger-btn',
    });

    const panel = document.querySelector('leafs-panel');
    expect(panel?.hasAttribute('open')).to.equal(false);

    button.click();

    expect(panel?.hasAttribute('open')).to.equal(true);
  });

  it('keeps compatibility with full trigger object', async () => {
    const button = document.createElement('button');
    button.id = 'legacy-trigger';
    document.body.appendChild(button);

    await LeafsPanel.init({
      schema,
      trigger: {
        mode: 'external',
        externalTargets: '#legacy-trigger',
        externalEvent: 'click',
        behavior: 'toggle',
      },
    });

    const panel = document.querySelector('leafs-panel');
    button.click();

    expect(panel?.hasAttribute('open')).to.equal(true);
  });

  it('registers listeners passed to init', async () => {
    let commandDetail = null;

    await LeafsPanel.init({
      schema,
      listeners: {
        onCommand: detail => {
          commandDetail = detail;
        },
      },
    });

    document.dispatchEvent(
      new CustomEvent(EVENTS.COMMAND, {
        detail: { controlId: 'anim', value: true },
      })
    );

    expect(commandDetail).to.deep.equal({ controlId: 'anim', value: true });
  });
});
