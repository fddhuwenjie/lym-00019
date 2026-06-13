import { validateProcess } from '../core/validation.js';
import { initSimulation, stepSimulation, runFullSimulation } from '../core/simulation.js';
import { EXAMPLE_PROCESSES, loadExampleProcess } from '../core/examples.js';
import { exportToBPMNXML, importFromBPMNXML } from '../core/bpmnXml.js';

export function renderTopBar(container, store, canvas) {
  container.innerHTML = `
    <div class="topbar">
      <div class="topbar-left">
        <div class="logo">
          <span class="logo-icon">📊</span>
          <span class="logo-text">BPMN 编辑器</span>
        </div>
        <div class="process-name-wrap">
          <input type="text" id="processName" class="process-name-input" value="${escape(store.process.name)}"/>
        </div>
      </div>
      <div class="topbar-center">
        <div class="action-group">
          <button class="tb-btn" id="btn-undo" title="撤销 (Ctrl+Z)">↶ 撤销</button>
          <button class="tb-btn" id="btn-redo" title="重做 (Ctrl+Y)">↷ 重做</button>
        </div>
        <div class="action-divider"></div>
        <div class="action-group">
          <button class="tb-btn" id="btn-validate" title="校验流程">✓ 校验</button>
          <button class="tb-btn" id="btn-example" title="加载示例流程">📚 示例</button>
        </div>
        <div class="action-divider"></div>
        <div class="action-group">
          <button class="tb-btn btn-primary" id="btn-save" title="保存并校验">💾 保存</button>
          <button class="tb-btn" id="btn-import" title="导入 BPMN">⬆ 导入</button>
          <button class="tb-btn" id="btn-export" title="导出 BPMN">⬇ 导出</button>
        </div>
        <div class="action-divider"></div>
        <div class="action-group">
          <button class="tb-btn btn-success" id="btn-sim-panel" title="模拟执行">▶ 模拟</button>
        </div>
      </div>
      <div class="topbar-right">
        <div class="status-info" id="statusInfo"></div>
      </div>
    </div>
    <div id="examples-modal" class="modal hidden">
      <div class="modal-backdrop"></div>
      <div class="modal-content">
        <div class="modal-header">
          <h3>📚 流程库 - 选择示例流程</h3>
          <button class="modal-close" id="modal-close">×</button>
        </div>
        <div class="modal-body" id="examples-list"></div>
      </div>
    </div>
    <div id="simulation-panel" class="sim-panel hidden">
      <div class="sim-panel-header">
        <div class="sim-title">▶ 流程模拟器</div>
        <button class="sim-close" id="sim-close">×</button>
      </div>
      <div class="sim-panel-body" id="sim-body"></div>
    </div>
    <div id="validation-panel" class="val-panel hidden">
      <div class="val-panel-header">
        <div class="val-title">⚠ 流程校验结果</div>
        <button class="val-close" id="val-close">×</button>
      </div>
      <div class="val-panel-body" id="val-body"></div>
    </div>
    <input type="file" id="fileImport" accept=".xml,.bpmn" style="display:none"/>
  `;

  const pnInput = container.querySelector('#processName');
  pnInput.oninput = () => {
    store.process.name = pnInput.value;
    store.notify();
  };
  pnInput.onchange = () => {
    store.saveHistory();
    store.process.name = pnInput.value;
    store.notify();
  };

  container.querySelector('#btn-undo').onclick = () => store.undo();
  container.querySelector('#btn-redo').onclick = () => store.redo();

  container.querySelector('#btn-validate').onclick = () => {
    const errors = validateProcess(store);
    store.setValidationErrors(errors);
    showValidationPanel(container, store, errors);
  };

  container.querySelector('#btn-save').onclick = () => {
    const errors = validateProcess(store);
    store.setValidationErrors(errors);
    if (errors.length === 0) {
      flashStatus(container, '✅ 流程校验通过，保存成功！', 'success');
    } else {
      showValidationPanel(container, store, errors);
      flashStatus(container, `❌ 存在 ${errors.length} 个问题`, 'error');
    }
  };

  container.querySelector('#btn-example').onclick = () => {
    showExamplesModal(container, store, canvas);
  };

  container.querySelector('#modal-close').onclick = () => {
    container.querySelector('#examples-modal').classList.add('hidden');
  };

  container.querySelector('#btn-import').onclick = () => {
    const inp = container.querySelector('#fileImport');
    inp.value = '';
    inp.click();
  };
  container.querySelector('#fileImport').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const proc = importFromBPMNXML(text);
      store.setProcess(proc);
      setTimeout(() => canvas.recomputeAllWaypoints(), 50);
      flashStatus(container, `✅ 已导入：${proc.name}`, 'success');
    } catch (err) {
      alert('导入失败：' + err.message);
    }
  };

  container.querySelector('#btn-export').onclick = () => {
    const xml = exportToBPMNXML(store);
    const blob = new Blob([xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.process.name || 'bpmn'}.bpmn`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus(container, '✅ 导出成功！', 'success');
  };

  container.querySelector('#btn-sim-panel').onclick = () => {
    openSimulationPanel(container, store, canvas);
  };
  container.querySelector('#sim-close').onclick = () => {
    container.querySelector('#simulation-panel').classList.add('hidden');
    store.setSimulationState(null);
  };

  container.querySelector('#val-close').onclick = () => {
    container.querySelector('#validation-panel').classList.add('hidden');
  };
}

function showExamplesModal(container, store, canvas) {
  const list = container.querySelector('#examples-list');
  list.innerHTML = '';
  for (const key of Object.keys(EXAMPLE_PROCESSES)) {
    const ex = EXAMPLE_PROCESSES[key];
    const card = document.createElement('div');
    card.className = 'example-card';
    card.innerHTML = `
      <div class="example-icon">${key === 'leaveApproval' ? '🏖' : key === 'orderFulfillment' ? '📦' : key === 'reimbursement' ? '💰' : '👔'}</div>
      <div class="example-info">
        <div class="example-name">${ex.name}</div>
        <div class="example-desc">${ex.description}</div>
      </div>
      <button class="example-load">加载</button>
    `;
    card.querySelector('.example-load').onclick = () => {
      const proc = loadExampleProcess(key);
      store.setProcess(proc);
      container.querySelector('#examples-modal').classList.add('hidden');
      setTimeout(() => {
        canvas.recomputeAllWaypoints();
        canvas.fitView();
      }, 50);
      flashStatus(container, `✅ 已加载「${ex.name}」`, 'success');
    };
    list.appendChild(card);
  }
  container.querySelector('#examples-modal').classList.remove('hidden');
}

function showValidationPanel(container, store, errors) {
  const body = container.querySelector('#val-body');
  if (errors.length === 0) {
    body.innerHTML = `
      <div class="val-success">
        <div class="val-icon">✅</div>
        <div class="val-text">流程校验通过！没有发现问题。</div>
      </div>
    `;
  } else {
    body.innerHTML = `
      <div class="val-error-count">共发现 ${errors.length} 个问题：</div>
      <div class="val-error-list">
        ${errors.map((e, idx) => `
          <div class="val-error-item" data-ids='${JSON.stringify(e.elementIds)}'>
            <div class="val-icon-e">⚠</div>
            <div class="val-text">
              <div class="val-msg">${idx + 1}. ${escape(e.message)}</div>
              <div class="val-type">类型：${e.type}</div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }
  container.querySelector('#validation-panel').classList.remove('hidden');
  body.querySelectorAll('.val-error-item').forEach(item => {
    item.style.cursor = 'pointer';
    item.onclick = () => {
      const ids = JSON.parse(item.dataset.ids || '[]');
      if (ids.length > 0) {
        store.selectElement(ids[0]);
      }
    };
  });
}

function openSimulationPanel(container, store, canvas) {
  const body = container.querySelector('#sim-body');
  const errors = validateProcess(store);
  if (errors.length > 0) {
    body.innerHTML = `
      <div class="sim-error">
        <div class="sim-error-icon">⚠</div>
        <div>
          <div class="sim-error-title">流程存在 ${errors.length} 个问题，无法模拟</div>
          <div class="sim-error-hint">请先修复校验错误后再运行模拟</div>
        </div>
      </div>
      <div class="sim-err-list">${errors.slice(0, 5).map(e => `<div>• ${escape(e.message)}</div>`).join('')}
    `;
    container.querySelector('#simulation-panel').classList.remove('hidden');
    return;
  }

  const formFields = collectFormFields(store);
  const defaults = {};
  for (const f of formFields) {
    defaults[f.id] = parseDefault(f);
  }

  body.innerHTML = `
    <div class="sim-config">
      <div class="sim-section-title">🎯 触发数据</div>
      ${formFields.length > 0 ? formFields.map(f => `
        <div class="sim-field">
          <label>${escape(f.label || f.id)}</label>
          <input type="${f.type === 'long' || f.type === 'double' ? 'number' : f.type === 'boolean' ? 'checkbox' : f.type === 'date' ? 'date' : 'text'}"
            class="sim-input" data-vid="${f.id}" data-vtype="${f.type}"
            ${f.type === 'boolean' ? (f.defaultValue === 'true' ? 'checked' : '') : `value="${escape(f.defaultValue || '')}"`}/>
        </div>
      `).join('') : '<div class="sim-hint">此流程无可配置的启动字段</div>'}
      <div class="sim-custom-section">
        <div class="sim-section-title">➕ 自定义变量</div>
        <div id="customVars"></div>
        <button class="btn btn-sm btn-default" id="btn-add-var">+ 增加变量</button>
      </div>
      <div class="sim-actions">
        <button class="btn btn-primary" id="btn-sim-init">▶ 开始模拟</button>
        <button class="btn btn-success" id="btn-sim-runall">▶▶ 运行完成</button>
      </div>
    </div>
    <div class="sim-result hidden" id="sim-result"></div>
  `;

  container.querySelector('#simulation-panel').classList.remove('hidden');

  let customCount = 0;
  container.querySelector('#btn-add-var').onclick = () => {
    const cv = container.querySelector('#customVars');
    customCount++;
    const row = document.createElement('div');
    row.className = 'sim-field sim-custom';
    row.innerHTML = `
      <input type="text" class="sim-input sim-var-key" placeholder="变量名" style="flex:1"/>
      <input type="text" class="sim-input sim-var-val" placeholder="值" style="flex:1"/>
      <button class="sim-var-del">×</button>
    `;
    row.querySelector('.sim-var-del').onclick = () => row.remove();
    cv.appendChild(row);
  };

  container.querySelector('#btn-sim-init').onclick = () => {
    const vars = collectSimVariables(container, formFields);
    const state = initSimulation(store, vars);
    store.setSimulationState(state);
    renderSimResult(container, store, state);
  };

  container.querySelector('#btn-sim-runall').onclick = () => {
    const vars = collectSimVariables(container, formFields);
    const state = runFullSimulation(store, vars);
    store.setSimulationState(state);
    renderSimResult(container, store, state);
  };
}

function collectSimVariables(container, formFields) {
  const vars = {};
  for (const f of formFields) {
    const inp = container.querySelector(`[data-vid="${f.id}"]`);
    if (inp) {
      vars[f.id] = parseSimValue(inp, f.type);
    }
  }
  container.querySelectorAll('.sim-custom').forEach(row => {
    const k = row.querySelector('.sim-var-key').value.trim();
    const v = row.querySelector('.sim-var-val').value;
    if (k) vars[k] = v;
  });
  return vars;
}

function renderSimResult(container, store, state) {
  const resultDiv = container.querySelector('#sim-result');
  resultDiv.classList.remove('hidden');

  function update() {
    const activeTokens = state.tokens.length;
    const completed = state.completedElements.size;
    const activeText = state.active ? `🟡 运行中（步数 ${state.step}` : '🟢 已完成';
    const tokenHtml = state.tokens.length > 0
      ? state.tokens.map(t => {
          const el = store.getElement(t.elementId);
          return `<span class="sim-token">📍 ${el ? el.name : '?'}</span>`;
        }).join('')
      : '<span class="sim-token sim-token-empty">无活跃 Token</span>';

    const logs = state.log.slice(-50);
    resultDiv.innerHTML = `
      <div class="sim-status-row">
        <div class="sim-badge ${state.active ? 'running' : 'done'}">${activeText}</div>
        <div class="sim-stat">步数：<b>${state.step}</b></div>
        <div class="sim-stat">完成节点：<b>${completed}</b></div>
      </div>
      <div class="sim-tokens">
        <div class="sim-section-title small">当前 Token 位置</div>
        <div class="sim-token-list">${tokenHtml}</div>
      </div>
      <div class="sim-actions sim-actions-inline">
        <button class="btn btn-primary btn-sm" id="btn-step" ${!state.active ? 'disabled' : ''}>▶ 下一步</button>
        <button class="btn btn-sm" id="btn-reset">⟲ 重置</button>
      </div>
      <div class="sim-log">
        <div class="sim-section-title small">📝 执行日志</div>
        <div class="sim-log-list">
          ${logs.map(l => `
            <div class="sim-log-item">
              <span class="sim-log-step">S${l.step}</span>
              <span class="sim-log-msg">${escape(l.message)}</span>
            </div>
          `).join('') || '<div class="sim-log-empty">暂无日志</div>'}
        </div>
      </div>
    `;

    const stepBtn = resultDiv.querySelector('#btn-step');
    if (stepBtn) stepBtn.onclick = () => {
      const newState = stepSimulation(store, store.simulationState);
      store.setSimulationState(newState);
      update();
    };
    const resetBtn = resultDiv.querySelector('#btn-reset');
    if (resetBtn) resetBtn.onclick = () => {
      store.setSimulationState(null);
      resultDiv.classList.add('hidden');
    };
  }

  update();
}

function collectFormFields(store) {
  const start = store.process.elements.filter(e => e.type === 'startEvent');
  const result = [];
  const seen = new Set();
  for (const el of store.process.elements) {
    if (el.formFields && Array.isArray(el.formFields)) {
      for (const f of el.formFields) {
        if (f.id && !seen.has(f.id)) {
          seen.add(f.id);
          result.push(f);
        }
      }
    }
  }
  return result;
}

function parseDefault(f) {
  switch (f.type) {
    case 'long': return parseInt(f.defaultValue || '0', 10);
    case 'double': return parseFloat(f.defaultValue || '0');
    case 'boolean': return f.defaultValue === 'true';
    default: return f.defaultValue || '';
  }
}

function parseSimValue(inp, type) {
  if (type === 'boolean') return inp.checked;
  if (type === 'long') return parseInt(inp.value || '0', 10);
  if (type === 'double') return parseFloat(inp.value || '0');
  return inp.value;
}

function flashStatus(container, msg, type = 'info') {
  const el = container.querySelector('#statusInfo');
  if (!el) return;
  el.className = `status-info status-${type}`;
  el.textContent = msg;
  clearTimeout(el._t);
  el.classList.add('show');
  el._t = setTimeout(() => el.classList.remove('show'), 3000);
}

function escape(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
