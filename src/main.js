import { store } from './core/store.js';
import { loadExampleProcess } from './core/examples.js';
import { Canvas } from './ui/canvas.js';
import { renderToolbar } from './ui/toolbar.js';
import { renderPropertiesPanel } from './ui/properties.js';
import { renderTopBar } from './ui/topbar.js';

function renderApp() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="app-layout">
      <div id="topbar-container"></div>
      <div class="main-layout">
        <div class="toolbar" id="toolbar-container"></div>
        <div class="canvas-area" id="canvas-container"></div>
        <div class="properties-panel">
          <div class="panel-header">
            <h3>📋 属性面板</h3>
          </div>
          <div class="panel-content" id="properties-container"></div>
        </div>
      </div>
    </div>
  `;
}

function init() {
  renderApp();

  const initialProcess = loadExampleProcess('leaveApproval');
  if (initialProcess) {
    store.process = JSON.parse(JSON.stringify(initialProcess));
  }

  const toolbarContainer = document.getElementById('toolbar-container');
  renderToolbar(toolbarContainer, () => {});

  const canvasContainer = document.getElementById('canvas-container');
  const canvas = new Canvas(canvasContainer, store);

  const propertiesContainer = document.getElementById('properties-container');
  const propPanel = renderPropertiesPanel(propertiesContainer, store, (key, value, isConn, skipHistory) => {
    if (isConn || store.selectedConnectionId) {
      const conn = store.getSelectedConnection();
      if (conn) {
        if (!skipHistory) store.saveHistory();
        conn[key] = value;
        store.notify();
      }
    } else {
      const el = store.getSelectedElement();
      if (el) {
        if (!skipHistory) store.saveHistory();
        el[key] = value;
        store.notify();
        if (key === 'x' || key === 'y' || key === 'width' || key === 'height') {
          canvas.recomputeAllWaypoints();
          store.notify();
        }
      }
    }
  });

  const topbarContainer = document.getElementById('topbar-container');
  renderTopBar(topbarContainer, store, canvas);

  let renderPending = false;
  store.subscribe(() => {
    if (renderPending) return;
    renderPending = true;
    requestAnimationFrame(() => {
      renderPending = false;
      canvas.render();
      propPanel.render();
      const pnInput = document.getElementById('processName');
      if (pnInput && pnInput !== document.activeElement) {
        pnInput.value = store.process.name;
      }
    });
  });

  setTimeout(() => {
    canvas.recomputeAllWaypoints();
    canvas.render();
    setTimeout(() => {
      canvas.fitView();
      store.notify();
    }, 150);
  }, 250);

  console.log('%c✨ BPMN 业务流程编辑器已启动',
    'color: #1890ff; font-size: 14px; font-weight: bold;');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
