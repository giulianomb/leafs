import { expect } from '@esm-bundle/chai';
import { PanelCore } from '../src/core/PanelCore';
import { CommunicationBridge, EVENTS } from '../src/bridge/CommunicationBridge';
import { PanelRenderer } from '../src/renderer/PanelRenderer';
import type { PanelSchema } from '../src/types/schema.types';

const schema: PanelSchema = {
  profiles: [
    {
      id: 'eco',
      name: 'Eco',
      description: 'Modo economico',
      controls: [
        { id: 'disable-tour', type: 'toggle', label: 'Desativar tour', value: false },
      ],
    },
  ],
};

function setupRenderer() {
  const host = document.createElement('div');
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const core = new PanelCore(schema);
  const bridge = new CommunicationBridge(core);
  const renderer = new PanelRenderer(shadow, core, bridge);

  core.selectProfile('eco');
  core.navigateTo('controls');

  return { host, shadow, core, bridge, renderer };
}

function cleanupRenderer(
  resources: ReturnType<typeof setupRenderer> | null,
  commandsHandler?: (event: Event) => void
) {
  resources?.renderer.destroy();
  resources?.bridge.destroy();
  resources?.host.remove();
  document.body.innerHTML = '';

  if (commandsHandler) {
    document.removeEventListener(EVENTS.COMMANDS, commandsHandler);
  }
}

describe('PanelRenderer controls', () => {
  let resources: ReturnType<typeof setupRenderer> | null = null;
  let commandsHandler: ((event: Event) => void) | undefined;

  afterEach(() => {
    cleanupRenderer(resources, commandsHandler);
    resources = null;
    commandsHandler = undefined;
  });

  it('updates control locally and dispatches commands only when saving', () => {
    const commands: Array<Array<{ controlId: string; value: boolean | number | string }>> = [];
    commandsHandler = (event: Event) => {
      commands.push((event as CustomEvent).detail.commands);
    };
    document.addEventListener(EVENTS.COMMANDS, commandsHandler);

    resources = setupRenderer();

    const toggle = resources.shadow.querySelector<HTMLInputElement>(
      '[data-action="change-control"][data-control-id="disable-tour"]'
    );
    expect(toggle).to.not.equal(null);

    toggle!.checked = true;
    toggle!.dispatchEvent(new Event('change', { bubbles: true }));

    expect(commands).to.deep.equal([]);
    expect(resources.core.getControlsForProfile()[0].value).to.equal(true);

    const saveButton = resources.shadow.querySelector<HTMLButtonElement>(
      '[data-action="save-changes"]'
    );
    expect(saveButton).to.not.equal(null);

    saveButton!.click();

    expect(commands).to.deep.equal([[
      { controlId: 'disable-tour', value: true },
    ]]);
  });

  it('preserves scroll position when a control re-renders the same screen', () => {
    resources = setupRenderer();

    const container = resources.shadow.querySelector<HTMLElement>('.panel-screen-container');
    const toggle = resources.shadow.querySelector<HTMLInputElement>(
      '[data-action="change-control"][data-control-id="disable-tour"]'
    );

    expect(container).to.not.equal(null);
    expect(toggle).to.not.equal(null);

    container!.style.height = '20px';
    container!.style.overflow = 'auto';
    const spacer = document.createElement('div');
    spacer.style.height = '1000px';
    container!.appendChild(spacer);

    container!.scrollTop = 140;
    toggle!.checked = true;
    toggle!.dispatchEvent(new Event('change', { bubbles: true }));

    expect(container!.scrollTop).to.equal(140);
  });
});
