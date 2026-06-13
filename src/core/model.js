export const ELEMENT_TYPES = {
  START_EVENT: 'startEvent',
  END_EVENT: 'endEvent',
  USER_TASK: 'userTask',
  SERVICE_TASK: 'serviceTask',
  SCRIPT_TASK: 'scriptTask',
  EXCLUSIVE_GATEWAY: 'exclusiveGateway',
  PARALLEL_GATEWAY: 'parallelGateway',
  SUB_PROCESS: 'subProcess'
};

export const ELEMENT_CATEGORIES = {
  EVENT: 'event',
  TASK: 'task',
  GATEWAY: 'gateway',
  SUBPROCESS: 'subprocess'
};

export const ELEMENT_CONFIG = {
  [ELEMENT_TYPES.START_EVENT]: {
    name: '开始事件',
    category: ELEMENT_CATEGORIES.EVENT,
    width: 36,
    height: 36,
    icon: '●',
    color: '#52c41a',
    minIncoming: 0,
    maxIncoming: 0,
    minOutgoing: 1,
    maxOutgoing: 99
  },
  [ELEMENT_TYPES.END_EVENT]: {
    name: '结束事件',
    category: ELEMENT_CATEGORIES.EVENT,
    width: 36,
    height: 36,
    icon: '◉',
    color: '#ff4d4f',
    minIncoming: 1,
    maxIncoming: 99,
    minOutgoing: 0,
    maxOutgoing: 0
  },
  [ELEMENT_TYPES.USER_TASK]: {
    name: '用户任务',
    category: ELEMENT_CATEGORIES.TASK,
    width: 120,
    height: 80,
    icon: '👤',
    color: '#1890ff',
    minIncoming: 1,
    maxIncoming: 99,
    minOutgoing: 1,
    maxOutgoing: 99
  },
  [ELEMENT_TYPES.SERVICE_TASK]: {
    name: '服务任务',
    category: ELEMENT_CATEGORIES.TASK,
    width: 120,
    height: 80,
    icon: '⚙',
    color: '#722ed1',
    minIncoming: 1,
    maxIncoming: 99,
    minOutgoing: 1,
    maxOutgoing: 99
  },
  [ELEMENT_TYPES.SCRIPT_TASK]: {
    name: '脚本任务',
    category: ELEMENT_CATEGORIES.TASK,
    width: 120,
    height: 80,
    icon: '📝',
    color: '#13c2c2',
    minIncoming: 1,
    maxIncoming: 99,
    minOutgoing: 1,
    maxOutgoing: 99
  },
  [ELEMENT_TYPES.EXCLUSIVE_GATEWAY]: {
    name: '排他网关',
    category: ELEMENT_CATEGORIES.GATEWAY,
    width: 50,
    height: 50,
    icon: '◆',
    color: '#faad14',
    minIncoming: 1,
    maxIncoming: 99,
    minOutgoing: 2,
    maxOutgoing: 99
  },
  [ELEMENT_TYPES.PARALLEL_GATEWAY]: {
    name: '并行网关',
    category: ELEMENT_CATEGORIES.GATEWAY,
    width: 50,
    height: 50,
    icon: '◇',
    color: '#fa8c16',
    minIncoming: 1,
    maxIncoming: 99,
    minOutgoing: 2,
    maxOutgoing: 99
  },
  [ELEMENT_TYPES.SUB_PROCESS]: {
    name: '子流程',
    category: ELEMENT_CATEGORIES.SUBPROCESS,
    width: 300,
    height: 240,
    icon: '□',
    color: '#2f54eb',
    minIncoming: 1,
    maxIncoming: 99,
    minOutgoing: 1,
    maxOutgoing: 99
  }
};

export function createElement(type, x, y, overrides = {}) {
  const config = ELEMENT_CONFIG[type];
  const id = `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    type,
    name: config.name,
    x,
    y,
    width: config.width,
    height: config.height,
    documentation: '',
    formFields: [],
    conditionExpression: '',
    assignee: '',
    dueDate: '',
    scriptFormat: '',
    script: '',
    serviceExpression: '',
    ...overrides
  };
}

export function createConnection(sourceId, targetId, overrides = {}) {
  const id = `flow_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    name: '',
    sourceId,
    targetId,
    conditionExpression: '',
    waypoints: [],
    ...overrides
  };
}

export function createProcess(name = '新建流程') {
  return {
    id: `process_${Date.now()}`,
    name,
    elements: [],
    connections: []
  };
}

export function getElementCenter(element) {
  return {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2
  };
}

export function getElementAnchors(element) {
  const { x, y, width, height } = element;
  const cx = x + width / 2;
  const cy = y + height / 2;
  return {
    top: { x: cx, y: y, dir: 'top' },
    bottom: { x: cx, y: y + height, dir: 'bottom' },
    left: { x: x, y: cy, dir: 'left' },
    right: { x: x + width, y: cy, dir: 'right' },
    topLeft: { x: x, y: y, dir: 'topLeft' },
    topRight: { x: x + width, y: y, dir: 'topRight' },
    bottomLeft: { x: x, y: y + height, dir: 'bottomLeft' },
    bottomRight: { x: x + width, y: y + height, dir: 'bottomRight' }
  };
}

export function isPointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.width &&
         py >= rect.y && py <= rect.y + rect.height;
}
