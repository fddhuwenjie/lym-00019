import { ELEMENT_TYPES, ELEMENT_CONFIG, ELEMENT_CATEGORIES } from '../core/model.js';

export function renderToolbar(container, onDragStart) {
  container.innerHTML = `
    <div class="toolbar-header">
      <h3>元素库</h3>
    </div>
    <div class="toolbar-content">
      <div class="toolbar-group">
        <div class="group-title">事件</div>
        ${renderItem(ELEMENT_TYPES.START_EVENT, onDragStart)}
        ${renderItem(ELEMENT_TYPES.END_EVENT, onDragStart)}
      </div>
      <div class="toolbar-group">
        <div class="group-title">任务</div>
        ${renderItem(ELEMENT_TYPES.USER_TASK, onDragStart)}
        ${renderItem(ELEMENT_TYPES.SERVICE_TASK, onDragStart)}
        ${renderItem(ELEMENT_TYPES.SCRIPT_TASK, onDragStart)}
      </div>
      <div class="toolbar-group">
        <div class="group-title">网关</div>
        ${renderItem(ELEMENT_TYPES.EXCLUSIVE_GATEWAY, onDragStart)}
        ${renderItem(ELEMENT_TYPES.PARALLEL_GATEWAY, onDragStart)}
      </div>
      <div class="toolbar-group">
        <div class="group-title">子流程</div>
        ${renderItem(ELEMENT_TYPES.SUB_PROCESS, onDragStart)}
      </div>
    </div>
    <div class="toolbar-hint">
      💡 拖拽元素到画布
    </div>
  `;
}

function renderItem(type, onDragStart) {
  const config = ELEMENT_CONFIG[type];
  const div = document.createElement('div');
  div.className = 'toolbar-item';
  div.draggable = true;
  div.dataset.type = type;
  div.innerHTML = `
    <div class="item-icon" style="color: ${config.color}">${config.icon}</div>
    <div class="item-label">${config.name}</div>
  `;
  div.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('bpmn-type', type);
    e.dataTransfer.effectAllowed = 'copy';
    if (onDragStart) onDragStart(type, e);
  });
  return div.outerHTML;
}
