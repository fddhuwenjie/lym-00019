import { ELEMENT_TYPES, ELEMENT_CONFIG } from './model.js';

export const ERROR_TYPES = {
  NO_START_EVENT: 'NO_START_EVENT',
  MULTIPLE_START_EVENTS: 'MULTIPLE_START_EVENTS',
  NO_END_EVENT: 'NO_END_EVENT',
  UNCONNECTED_ELEMENT: 'UNCONNECTED_ELEMENT',
  INVALID_INCOMING: 'INVALID_INCOMING',
  INVALID_OUTGOING: 'INVALID_OUTGOING',
  EXCLUSIVE_NO_DEFAULT: 'EXCLUSIVE_NO_DEFAULT',
  EXCLUSIVE_DUPLICATE_CONDITION: 'EXCLUSIVE_DUPLICATE_CONDITION',
  PARALLEL_UNMATCHED: 'PARALLEL_UNMATCHED',
  DEADLOCK_LOOP: 'DEADLOCK_LOOP',
  UNREACHABLE_ELEMENT: 'UNREACHABLE_ELEMENT',
  INCOMPLETE_SUBPROCESS: 'INCOMPLETE_SUBPROCESS'
};

export function validateProcess(store) {
  const errors = [];
  const { elements, connections } = store.process;

  const startEvents = elements.filter(e => e.type === ELEMENT_TYPES.START_EVENT);
  const endEvents = elements.filter(e => e.type === ELEMENT_TYPES.END_EVENT);

  if (startEvents.length === 0) {
    errors.push({
      type: ERROR_TYPES.NO_START_EVENT,
      message: '流程缺少开始事件',
      elementIds: []
    });
  }
  if (startEvents.length > 1) {
    errors.push({
      type: ERROR_TYPES.MULTIPLE_START_EVENTS,
      message: `流程存在 ${startEvents.length} 个开始事件，只允许 1 个`,
      elementIds: startEvents.map(e => e.id)
    });
  }
  if (endEvents.length === 0) {
    errors.push({
      type: ERROR_TYPES.NO_END_EVENT,
      message: '流程缺少结束事件',
      elementIds: []
    });
  }

  for (const element of elements) {
    const config = ELEMENT_CONFIG[element.type];
    const incoming = connections.filter(c => c.targetId === element.id);
    const outgoing = connections.filter(c => c.sourceId === element.id);
    const connected = incoming.length + outgoing.length;

    if (connected === 0 && element.type !== ELEMENT_TYPES.SUB_PROCESS) {
      errors.push({
        type: ERROR_TYPES.UNCONNECTED_ELEMENT,
        message: `「${element.name}」未连接任何顺序流`,
        elementIds: [element.id]
      });
      continue;
    }

    if (config) {
      if (incoming.length < config.minIncoming) {
        errors.push({
          type: ERROR_TYPES.INVALID_INCOMING,
          message: `「${element.name}」缺少输入顺序流（至少 ${config.minIncoming} 条）`,
          elementIds: [element.id]
        });
      }
      if (config.maxIncoming > 0 && incoming.length > config.maxIncoming) {
        errors.push({
          type: ERROR_TYPES.INVALID_INCOMING,
          message: `「${element.name}」输入顺序流过多（最多 ${config.maxIncoming} 条）`,
          elementIds: [element.id]
        });
      }
      if (outgoing.length < config.minOutgoing) {
        errors.push({
          type: ERROR_TYPES.INVALID_OUTGOING,
          message: `「${element.name}」缺少输出顺序流（至少 ${config.minOutgoing} 条）`,
          elementIds: [element.id]
        });
      }
      if (config.maxOutgoing > 0 && outgoing.length > config.maxOutgoing) {
        errors.push({
          type: ERROR_TYPES.INVALID_OUTGOING,
          message: `「${element.name}」输出顺序流过多（最多 ${config.maxOutgoing} 条）`,
          elementIds: [element.id]
        });
      }
    }

    if (element.type === ELEMENT_TYPES.EXCLUSIVE_GATEWAY && outgoing.length >= 2) {
      const withCondition = outgoing.filter(c => c.conditionExpression && c.conditionExpression.trim());
      const noConditionCount = outgoing.length - withCondition.length;
      if (noConditionCount === 0) {
        errors.push({
          type: ERROR_TYPES.EXCLUSIVE_NO_DEFAULT,
          message: `排他网关「${element.name}」缺少默认分支（至少一条无分支条件）`,
          elementIds: [element.id]
        });
      }
      const conditions = withCondition.map(c => c.conditionExpression.trim());
      const uniqueConditions = new Set(conditions);
      if (uniqueConditions.size !== conditions.length) {
        errors.push({
          type: ERROR_TYPES.EXCLUSIVE_DUPLICATE_CONDITION,
          message: `排他网关「${element.name}」存在重复的分支条件`,
          elementIds: [element.id]
        });
      }
    }

    if (element.type === ELEMENT_TYPES.PARALLEL_GATEWAY) {
      if (outgoing.length >= 2) {
        const forkId = element.id;
        const joinId = findMatchingJoin(store, forkId, outgoing.length);
        if (!joinId) {
          errors.push({
            type: ERROR_TYPES.PARALLEL_UNMATCHED,
            message: `并行网关「${element.name}」的分支没有对应的汇聚网关`,
            elementIds: [element.id]
          });
        }
      }
    }
  }

  const reachableIds = findReachableElements(store);
  for (const element of elements) {
    if (!reachableIds.has(element.id)) {
      errors.push({
        type: ERROR_TYPES.UNREACHABLE_ELEMENT,
        message: `「${element.name}」从开始事件不可达`,
        elementIds: [element.id]
      });
    }
  }

  const deadlocked = detectDeadlockLoops(store);
  for (const loopIds of deadlocked) {
    const names = loopIds.map(id => {
      const e = elements.find(el => el.id === id);
      return e ? e.name : id;
    }).join('、');
    errors.push({
      type: ERROR_TYPES.DEADLOCK_LOOP,
      message: `检测到潜在死锁循环：${names}`,
      elementIds: loopIds
    });
  }

  return errors;
}

function findReachableElements(store) {
  const { elements, connections } = store.process;
  const startEvents = elements.filter(e => e.type === ELEMENT_TYPES.START_EVENT);
  const reachable = new Set();
  const queue = startEvents.map(e => e.id);

  while (queue.length > 0) {
    const current = queue.shift();
    if (reachable.has(current)) continue;
    reachable.add(current);
    const outgoing = connections.filter(c => c.sourceId === current);
    for (const c of outgoing) {
      if (!reachable.has(c.targetId)) {
        queue.push(c.targetId);
      }
    }
  }

  return reachable;
}

function detectDeadlockLoops(store) {
  const { elements, connections } = store.process;
  const deadlockedLoops = [];

  const indexMap = new Map();
  const lowlinkMap = new Map();
  const onStack = new Set();
  const stack = [];
  let index = 0;

  function strongConnect(v) {
    indexMap.set(v, index);
    lowlinkMap.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    const outgoing = connections.filter(c => c.sourceId === v);
    for (const c of outgoing) {
      const w = c.targetId;
      if (!indexMap.has(w)) {
        strongConnect(w);
        lowlinkMap.set(v, Math.min(lowlinkMap.get(v), lowlinkMap.get(w)));
      } else if (onStack.has(w)) {
        lowlinkMap.set(v, Math.min(lowlinkMap.get(v), indexMap.get(w)));
      }
    }

    if (lowlinkMap.get(v) === indexMap.get(v)) {
      const scc = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);

      if (scc.length > 1) {
        const hasExit = scc.some(nodeId => {
          const outConns = connections.filter(c => c.sourceId === nodeId);
          return outConns.some(c => !scc.includes(c.targetId));
        });
        if (!hasExit) {
          deadlockedLoops.push(scc);
        }
      }
    }
  }

  for (const element of elements) {
    if (!indexMap.has(element.id)) {
      strongConnect(element.id);
    }
  }

  return deadlockedLoops;
}

function findMatchingJoin(store, forkId, branchCount) {
  const { elements, connections } = store.process;
  const visited = new Set();
  const queue = [forkId];
  visited.add(forkId);

  const parallelGatewaysAfterFork = new Set();

  while (queue.length > 0) {
    const current = queue.shift();
    const outgoing = connections.filter(c => c.sourceId === current);
    for (const conn of outgoing) {
      if (!visited.has(conn.targetId)) {
        visited.add(conn.targetId);
        const targetEl = elements.find(e => e.id === conn.targetId);
        if (targetEl && targetEl.type === ELEMENT_TYPES.PARALLEL_GATEWAY && conn.targetId !== forkId) {
          parallelGatewaysAfterFork.add(conn.targetId);
        }
        queue.push(conn.targetId);
      }
    }
  }

  for (const pgId of parallelGatewaysAfterFork) {
    const incoming = connections.filter(c => c.targetId === pgId);
    if (incoming.length >= branchCount) {
      return pgId;
    }
  }

  return null;
}
