import { ELEMENT_TYPES, ELEMENT_CONFIG } from './model.js';

export function createSimulationState() {
  return {
    active: false,
    step: 0,
    tokens: [],
    completedElements: new Set(),
    completedConnections: new Set(),
    variables: {},
    log: [],
    waitingGateways: {},
    nextTokenId: 1
  };
}

export function initSimulation(store, variables = {}) {
  const { elements, connections } = store.process;
  const startEvents = elements.filter(e => e.type === ELEMENT_TYPES.START_EVENT);

  const state = createSimulationState();
  state.active = true;
  state.variables = { ...variables };

  for (const start of startEvents) {
    state.tokens.push(createToken(start.id));
    state.log.push({
      step: 0,
      type: 'start',
      elementId: start.id,
      message: `流程从「${start.name}」启动`
    });
  }

  return state;
}

function createToken(elementId, parentId = null) {
  const token = {
    id: `token_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    elementId,
    createdAt: Date.now(),
    parentId
  };
  return token;
}

export function stepSimulation(store, state) {
  if (!state.active) return state;

  const newState = {
    ...state,
    tokens: [...state.tokens],
    completedElements: new Set(state.completedElements),
    completedConnections: new Set(state.completedConnections),
    waitingGateways: { ...state.waitingGateways },
    log: [...state.log],
    step: state.step + 1
  };

  const nextTokens = [];

  for (const token of newState.tokens) {
    const element = store.getElement(token.elementId);
    if (!element) continue;

    const elementResult = processElement(store, element, token, newState);
    newState.log.push(...elementResult.logs);

    if (elementResult.complete) {
      newState.completedElements.add(element.id);

      if (element.type === ELEMENT_TYPES.END_EVENT) {
        continue;
      }

      const outgoing = store.getOutgoingConnections(element.id);

      if (element.type === ELEMENT_TYPES.EXCLUSIVE_GATEWAY) {
        const chosenConn = chooseExclusiveBranch(element, outgoing, newState.variables);
        if (chosenConn) {
          newState.completedConnections.add(chosenConn.id);
          nextTokens.push({
            ...token,
            elementId: chosenConn.targetId,
            parentId: token.id
          });
          newState.log.push({
            step: newState.step,
            type: 'flow',
            connectionId: chosenConn.id,
            message: `Token 通过分支：${chosenConn.name || chosenConn.conditionExpression || '默认'}`
          });
        }
      } else if (element.type === ELEMENT_TYPES.PARALLEL_GATEWAY) {
        for (const conn of outgoing) {
          newState.completedConnections.add(conn.id);
          nextTokens.push({
            ...createToken(conn.targetId, token.id),
            forkId: element.id
          });
        }
        newState.log.push({
          step: newState.step,
          type: 'fork',
          elementId: element.id,
          message: `并行网关「${element.name}」分叉为 ${outgoing.length} 条分支`
        });
      } else {
        for (const conn of outgoing) {
          newState.completedConnections.add(conn.id);
          nextTokens.push({
            ...token,
            elementId: conn.targetId
          });
        }
      }
    } else {
      nextTokens.push(token);
    }
  }

  const mergedTokens = mergeParallelGateways(store, nextTokens, newState);

  newState.tokens = mergedTokens;

  const endTokens = newState.tokens.filter(t => {
    const el = store.getElement(t.elementId);
    return el && el.type === ELEMENT_TYPES.END_EVENT;
  });

  for (const t of endTokens) {
    const el = store.getElement(t.elementId);
    newState.completedElements.add(t.elementId);
  }

  newState.tokens = newState.tokens.filter(t => {
    const el = store.getElement(t.elementId);
    return el && el.type !== ELEMENT_TYPES.END_EVENT;
  });

  if (newState.tokens.length === 0) {
    newState.active = false;
    newState.log.push({
      step: newState.step,
      type: 'end',
      message: '流程执行结束'
    });
  }

  return newState;
}

function processElement(store, element, token, state) {
  const logs = [];
  let complete = true;

  switch (element.type) {
    case ELEMENT_TYPES.START_EVENT:
      logs.push({
        step: state.step,
        type: 'enter',
        elementId: element.id,
        tokenId: token.id,
        message: `到达「${element.name}」`
      });
      break;

    case ELEMENT_TYPES.USER_TASK:
      logs.push({
        step: state.step,
        type: 'enter',
        elementId: element.id,
        tokenId: token.id,
        message: `执行用户任务「${element.name}」${element.assignee ? `（处理人：${element.assignee}）` : ''}`
      });
      break;

    case ELEMENT_TYPES.SERVICE_TASK:
      logs.push({
        step: state.step,
        type: 'enter',
        elementId: element.id,
        tokenId: token.id,
        message: `执行服务任务「${element.name}」${element.serviceExpression ? `（${element.serviceExpression}）` : ''}`
      });
      break;

    case ELEMENT_TYPES.SCRIPT_TASK:
      logs.push({
        step: state.step,
        type: 'enter',
        elementId: element.id,
        tokenId: token.id,
        message: `执行脚本任务「${element.name}」`
      });
      break;

    case ELEMENT_TYPES.EXCLUSIVE_GATEWAY:
      logs.push({
        step: state.step,
        type: 'enter',
        elementId: element.id,
        tokenId: token.id,
        message: `到达排他网关「${element.name}」，准备选择分支`
      });
      break;

    case ELEMENT_TYPES.PARALLEL_GATEWAY:
      const incoming = store.getIncomingConnections(element.id);
      if (incoming.length > 1) {
        if (!state.waitingGateways[element.id]) {
          state.waitingGateways[element.id] = new Set();
        }
        state.waitingGateways[element.id].add(token.id);

        const arrivedCount = state.waitingGateways[element.id].size;
        if (arrivedCount < incoming.length) {
          complete = false;
          logs.push({
            step: state.step,
            type: 'wait',
            elementId: element.id,
            tokenId: token.id,
            message: `并行网关「${element.name}」等待其他分支：${arrivedCount}/${incoming.length}`
          });
        } else {
          logs.push({
            step: state.step,
            type: 'join',
            elementId: element.id,
            message: `并行网关「${element.name}」所有分支到达：${incoming.length}/${incoming.length}`
          });
        }
      } else {
        logs.push({
          step: state.step,
          type: 'enter',
          elementId: element.id,
          tokenId: token.id,
          message: `到达并行网关「${element.name}」`
        });
      }
      break;

    case ELEMENT_TYPES.END_EVENT:
      logs.push({
        step: state.step,
        type: 'enter',
        elementId: element.id,
        tokenId: token.id,
        message: `到达结束事件「${element.name}」`
      });
      break;

    case ELEMENT_TYPES.SUB_PROCESS:
      logs.push({
        step: state.step,
        type: 'enter',
        elementId: element.id,
        tokenId: token.id,
        message: `进入子流程「${element.name}」`
      });
      break;
  }

  return { complete, logs };
}

function chooseExclusiveBranch(element, outgoing, variables) {
  const withCondition = outgoing.filter(c => c.conditionExpression && c.conditionExpression.trim());
  const withoutCondition = outgoing.filter(c => !c.conditionExpression || !c.conditionExpression.trim());

  for (const conn of withCondition) {
    if (evaluateCondition(conn.conditionExpression, variables)) {
      return conn;
    }
  }

  if (withoutCondition.length > 0) {
    return withoutCondition[0];
  }

  return outgoing[0] || null;
}

function evaluateCondition(expression, variables) {
  try {
    const keys = Object.keys(variables);
    const values = Object.values(variables);
    const expr = expression
      .replace(/\$\{([^}]+)\}/g, '$1')
      .replace(/#\{([^}]+)\}/g, '$1');
    const fn = new Function(...keys, `return ${expr};`);
    return !!fn(...values);
  } catch (e) {
    return false;
  }
}

function mergeParallelGateways(store, tokens, state) {
  const result = [];
  const grouped = new Map();

  for (const token of tokens) {
    const element = store.getElement(token.elementId);
    if (element && element.type === ELEMENT_TYPES.PARALLEL_GATEWAY && token.forkId) {
      if (!grouped.has(token.elementId)) {
        grouped.set(token.elementId, []);
      }
      grouped.get(token.elementId).push(token);
    } else {
      result.push(token);
    }
  }

  for (const [gwId, gwTokens] of grouped) {
    const incoming = store.getIncomingConnections(gwId);
    const waitingSet = state.waitingGateways[gwId] || new Set();
    const uniqueForks = new Set(gwTokens.map(t => t.forkId));

    if (waitingSet.size >= incoming.length || gwTokens.length >= incoming.length) {
      const merged = gwTokens[0];
      result.push({
        ...merged,
        forkId: null
      });
      delete state.waitingGateways[gwId];
    } else {
      result.push(...gwTokens);
    }
  }

  return result;
}

export function runFullSimulation(store, variables, maxSteps = 1000) {
  let state = initSimulation(store, variables);
  let steps = 0;
  while (state.active && steps < maxSteps) {
    state = stepSimulation(store, state);
    steps++;
  }
  return state;
}
