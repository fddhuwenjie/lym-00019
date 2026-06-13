import { ELEMENT_TYPES, ELEMENT_CONFIG } from '../core/model.js';

export function renderPropertiesPanel(container, store, onChange) {
  function render() {
    const el = store.getSelectedElement();
    const conn = store.getSelectedConnection();

    if (!el && !conn) {
      renderEmpty(container);
      return;
    }

    if (conn) {
      renderConnectionProps(container, conn, store, onChange);
      return;
    }

    renderElementProps(container, el, store, onChange);
  }

  render();
  return { render };
}

function renderEmpty(container) {
  container.innerHTML = `
    <div class="panel-empty">
      <div class="empty-icon">📋</div>
      <div class="empty-text">选择元素或连线查看属性</div>
      <div class="empty-hint">点击画布中的元素进行属性编辑</div>
    </div>
  `;
}

function renderConnectionProps(container, conn, store, onChange) {
  const source = store.getElement(conn.sourceId);
  const target = store.getElement(conn.targetId);

  container.innerHTML = `
    <div class="panel-section">
      <div class="section-title">🔗 顺序流属性</div>
      <div class="prop-row">
        <label>连接信息</label>
        <div class="conn-info">
          <div class="conn-node">${source ? source.name : '?'}</div>
          <div class="conn-arrow">→</div>
          <div class="conn-node">${target ? target.name : '?'}</div>
        </div>
      </div>
    </div>
    <div class="panel-section">
      <div class="prop-row">
        <label>连线名称</label>
        <input type="text" id="prop-name" value="${escape(conn.name)}" placeholder="连线名称"/>
      </div>
      <div class="prop-row">
        <label>条件表达式</label>
        <textarea id="prop-condition" rows="3" placeholder="如：amount > 5000">${escape(conn.conditionExpression)}</textarea>
        <div class="prop-hint">支持 JS 表达式，用于排他网关分支判断</div>
      </div>
    </div>
    <div class="panel-section">
      <div class="panel-actions">
        <button class="btn btn-danger" id="btn-delete-conn">🗑 删除连线</button>
      </div>
    </div>
  `;

  bindInput(container, '#prop-name', (v) => onChange('name', v));
  bindInput(container, '#prop-condition', (v) => onChange('conditionExpression', v, true));

  container.querySelector('#btn-delete-conn').onclick = () => {
    store.deleteConnection(conn.id);
  };
}

function renderElementProps(container, el, store, onChange) {
  const config = ELEMENT_CONFIG[el.type] || {};
  const incoming = store.getIncomingConnections(el.id);
  const outgoing = store.getOutgoingConnections(el.id);

  container.innerHTML = `
    <div class="panel-section">
      <div class="section-title">
        <span style="color:${config.color || '#1890ff'}">${config.icon}</span>
        ${config.name || '属性'}
      </div>
      <div class="prop-row">
        <label>元素 ID</label>
        <div class="prop-value mono">${el.id}</div>
      </div>
      <div class="prop-row">
        <label>名称</label>
        <input type="text" id="prop-name" value="${escape(el.name)}" placeholder="元素名称"/>
      </div>
      <div class="prop-row">
        <label>文档说明</label>
        <textarea id="prop-docs" rows="3" placeholder="对该节点的详细说明">${escape(el.documentation)}</textarea>
      </div>
    </div>
    <div class="panel-section">
      <div class="section-title">📍 位置和大小</div>
      <div class="prop-row prop-inline">
        <label>X</label>
        <input type="number" id="prop-x" value="${Math.round(el.x)}"/>
        <label>Y</label>
        <input type="number" id="prop-y" value="${Math.round(el.y)}"/>
      </div>
      <div class="prop-row prop-inline">
        <label>宽</label>
        <input type="number" id="prop-w" value="${Math.round(el.width)}" min="40"/>
        <label>高</label>
        <input type="number" id="prop-h" value="${Math.round(el.height)}" min="40"/>
      </div>
    </div>
    ${renderTypeSpecific(el)}
    <div class="panel-section">
      <div class="section-title">🔀 连接统计</div>
      <div class="stat-row">
        <span>入站连接</span>
        <span class="stat-val">${incoming.length}</span>
      </div>
      <div class="stat-row">
        <span>出站连接</span>
        <span class="stat-val">${outgoing.length}</span>
      </div>
    </div>
    <div class="panel-section">
      <div class="panel-actions">
        <button class="btn btn-danger" id="btn-delete">🗑 删除元素</button>
      </div>
    </div>
  `;

  bindInput(container, '#prop-name', (v) => onChange('name', v));
  bindInput(container, '#prop-docs', (v) => onChange('documentation', v));
  bindInput(container, '#prop-x', (v) => onChange('x', parseFloat(v) || 0, true, true));
  bindInput(container, '#prop-y', (v) => onChange('y', parseFloat(v) || 0, true, true));
  bindInput(container, '#prop-w', (v) => onChange('width', parseFloat(v) || 40, true, true));
  bindInput(container, '#prop-h', (v) => onChange('height', parseFloat(v) || 40, true, true));

  bindTypeSpecific(container, el, onChange);

  container.querySelector('#btn-delete').onclick = () => {
    store.deleteElement(el.id);
  };
}

function renderTypeSpecific(el) {
  switch (el.type) {
    case ELEMENT_TYPES.USER_TASK:
      const ffCount = (el.formFields || []).length;
      return `
      <div class="panel-section">
        <div class="section-title">👤 用户任务配置</div>
        <div class="prop-row">
          <label>处理人 (Assignee)</label>
          <input type="text" id="prop-assignee" value="${escape(el.assignee || '')}" placeholder="如：张三 或 \${approver}"/>
        </div>
        <div class="prop-row">
          <label>截止日期</label>
          <input type="text" id="prop-due" value="${escape(el.dueDate || '')}" placeholder="如：\${dueDate}"/>
        </div>
        <div class="prop-row">
          <label>表单字段</label>
          <div id="form-fields-list">${renderFormFields(el.formFields || [])}</div>
          <button class="btn btn-default btn-sm" id="btn-add-field" style="margin-top:8px;">+ 添加字段</button>
        </div>
      </div>`;

    case ELEMENT_TYPES.SERVICE_TASK:
      return `
      <div class="panel-section">
        <div class="section-title">⚙ 服务任务配置</div>
        <div class="prop-row">
          <label>服务表达式</label>
          <input type="text" id="prop-service" value="${escape(el.serviceExpression || '')}" placeholder="如：notifyCustomer()"/>
          <div class="prop-hint">调用后端服务或函数名</div>
        </div>
      </div>`;

    case ELEMENT_TYPES.SCRIPT_TASK:
      return `
      <div class="panel-section">
        <div class="section-title">📝 脚本任务配置</div>
        <div class="prop-row">
          <label>脚本格式</label>
          <input type="text" id="prop-scriptformat" value="${escape(el.scriptFormat || 'javascript')}"/>
        </div>
        <div class="prop-row">
          <label>脚本内容</label>
          <textarea id="prop-script" rows="6" placeholder="JavaScript 代码">${escape(el.script || '')}</textarea>
        </div>
      </div>`;

    case ELEMENT_TYPES.EXCLUSIVE_GATEWAY:
    case ELEMENT_TYPES.PARALLEL_GATEWAY:
      return `
      <div class="panel-section">
        <div class="section-title">◆ 网关配置</div>
        <div class="prop-hint">
          ${el.type === ELEMENT_TYPES.EXCLUSIVE_GATEWAY
            ? '排他网关：根据出边条件表达式决定走哪条分支，需要设置各分支条件表达式'
            : '并行网关：所有分支同时执行，汇聚时等待所有分支到达'}
        </div>
      </div>`;

    case ELEMENT_TYPES.SUB_PROCESS:
      return `
      <div class="panel-section">
        <div class="section-title">□ 子流程</div>
        <div class="prop-hint">子流程可内嵌一组子节点（当前版本以边框示意）</div>
      </div>`;

    default:
      return '';
  }
}

function renderFormFields(fields) {
  if (fields.length === 0) {
    return `<div class="empty-hint">暂无表单字段</div>`;
  }
  return fields.map((f, idx) => `
    <div class="form-field-item" data-idx="${idx}">
      <div class="ff-row">
        <input class="ff-input" data-field="id" value="${escape(f.id || '')}" placeholder="字段ID"/>
        <input class="ff-input" data-field="label" value="${escape(f.label || '')}" placeholder="标签"/>
      </div>
      <div class="ff-row">
        <select class="ff-input" data-field="type">
          <option value="string" ${f.type === 'string' ? 'selected' : ''}>字符串</option>
          <option value="long" ${f.type === 'long' ? 'selected' : ''}>整数</option>
          <option value="double" ${f.type === 'double' ? 'selected' : ''}>小数</option>
          <option value="boolean" ${f.type === 'boolean' ? 'selected' : ''}>布尔</option>
          <option value="date" ${f.type === 'date' ? 'selected' : ''}>日期</option>
        </select>
        <input class="ff-input" data-field="defaultValue" value="${escape(f.defaultValue || '')}" placeholder="默认值"/>
        <button class="ff-remove" data-remove="${idx}" title="删除">×</button>
      </div>
    </div>
  `).join('');
}

function bindTypeSpecific(container, el, onChange) {
  if (el.type === ELEMENT_TYPES.USER_TASK) {
    bindInput(container, '#prop-assignee', (v) => onChange('assignee', v));
    bindInput(container, '#prop-due', (v) => onChange('dueDate', v));
    const list = container.querySelector('#form-fields-list');
    if (list) {
      list.addEventListener('input', (e) => {
        const item = e.target.closest('.form-field-item');
        if (!item) return;
        const idx = parseInt(item.dataset.idx);
        const field = e.target.dataset.field;
        const fields = [...(el.formFields || [])];
        if (fields[idx]) {
          fields[idx][field] = e.target.value;
          onChange('formFields', fields, false, true);
        }
      });
      list.querySelectorAll('[data-remove]').forEach(btn => {
        btn.onclick = () => {
          const idx = parseInt(btn.dataset.remove);
          const fields = [...(el.formFields || [])];
          fields.splice(idx, 1);
          onChange('formFields', fields, false, true);
        };
      });
    }
    const addBtn = container.querySelector('#btn-add-field');
    if (addBtn) {
      addBtn.onclick = () => {
        const fields = [...(el.formFields || [])];
        fields.push({ id: `field_${fields.length + 1}`, label: `字段${fields.length + 1}`, type: 'string', defaultValue: '' });
        onChange('formFields', fields, false, true);
      };
    }
  }
  if (el.type === ELEMENT_TYPES.SERVICE_TASK) {
    bindInput(container, '#prop-service', (v) => onChange('serviceExpression', v));
  }
  if (el.type === ELEMENT_TYPES.SCRIPT_TASK) {
    bindInput(container, '#prop-scriptformat', (v) => onChange('scriptFormat', v));
    bindInput(container, '#prop-script', (v) => onChange('script', v));
  }
}

function bindInput(container, selector, handler) {
  const el = container.querySelector(selector);
  if (el) {
    el.addEventListener('input', (e) => handler(e.target.value));
    el.addEventListener('change', (e) => handler(e.target.value));
  }
}

function escape(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
