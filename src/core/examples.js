import { createProcess, ELEMENT_TYPES } from './model.js';

export const EXAMPLE_PROCESSES = {
  leaveApproval: {
    key: 'leaveApproval',
    name: '请假审批流程',
    description: '员工发起请假 -> 直属领导审批 -> HR 备案 -> 结束',
    builder: () => buildLeaveApproval()
  },
  orderFulfillment: {
    key: 'orderFulfillment',
    name: '订单履约流程',
    description: '客户下单 -> 并行（发货 + 收款） -> 完成',
    builder: () => buildOrderFulfillment()
  },
  reimbursement: {
    key: 'reimbursement',
    name: '报销审批流程',
    description: '员工提交报销 -> 金额判断 -> 经理/财务审批 -> 打款',
    builder: () => buildReimbursement()
  },
  recruitment: {
    key: 'recruitment',
    name: '招聘流程',
    description: '简历筛选 -> 初试 -> 复试 -> Offer -> 入职',
    builder: () => buildRecruitment()
  }
};

function buildLeaveApproval() {
  const process = createProcess('请假审批流程');

  const start = createExampleElement(ELEMENT_TYPES.START_EVENT, '开始', 80, 180);
  const apply = createExampleElement(ELEMENT_TYPES.USER_TASK, '员工提交请假', 200, 158, {
    assignee: '${applicant}',
    formFields: [
      { id: 'leaveType', label: '请假类型', type: 'string', defaultValue: '年假' },
      { id: 'leaveDays', label: '请假天数', type: 'long', defaultValue: '1' },
      { id: 'reason', label: '请假原因', type: 'string', defaultValue: '' }
    ]
  });
  const leaderApprove = createExampleElement(ELEMENT_TYPES.USER_TASK, '直属领导审批', 380, 158, {
    assignee: '${leader}',
    formFields: [
      { id: 'approved', label: '是否批准', type: 'boolean', defaultValue: 'true' },
      { id: 'comment', label: '审批意见', type: 'string', defaultValue: '' }
    ]
  });
  const gateway = createExampleElement(ELEMENT_TYPES.EXCLUSIVE_GATEWAY, '审批结果', 580, 173);
  const hrRecord = createExampleElement(ELEMENT_TYPES.USER_TASK, 'HR 备案', 710, 80, {
    assignee: 'HR'
  });
  const notifyReject = createExampleElement(ELEMENT_TYPES.SERVICE_TASK, '发送驳回通知', 710, 240, {
    serviceExpression: 'notifyRejection()'
  });
  const end = createExampleElement(ELEMENT_TYPES.END_EVENT, '结束', 900, 180);

  process.elements = [start, apply, leaderApprove, gateway, hrRecord, notifyReject, end];

  process.connections = [
    { id: 'flow_1', name: '', sourceId: start.id, targetId: apply.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_2', name: '', sourceId: apply.id, targetId: leaderApprove.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_3', name: '', sourceId: leaderApprove.id, targetId: gateway.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_4', name: '批准', sourceId: gateway.id, targetId: hrRecord.id, conditionExpression: 'approved == true', waypoints: [] },
    { id: 'flow_5', name: '驳回', sourceId: gateway.id, targetId: notifyReject.id, conditionExpression: 'approved == false', waypoints: [] },
    { id: 'flow_6', name: '', sourceId: hrRecord.id, targetId: end.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_7', name: '', sourceId: notifyReject.id, targetId: end.id, conditionExpression: '', waypoints: [] }
  ];

  return process;
}

function buildOrderFulfillment() {
  const process = createProcess('订单履约流程');

  const start = createExampleElement(ELEMENT_TYPES.START_EVENT, '开始', 80, 220);
  const createOrder = createExampleElement(ELEMENT_TYPES.USER_TASK, '客户下单', 200, 198, {
    assignee: '客户',
    formFields: [
      { id: 'orderId', label: '订单号', type: 'string', defaultValue: '' },
      { id: 'amount', label: '订单金额', type: 'double', defaultValue: '0' },
      { id: 'product', label: '商品名称', type: 'string', defaultValue: '' }
    ]
  });
  const fork = createExampleElement(ELEMENT_TYPES.PARALLEL_GATEWAY, '并行分叉', 380, 213);
  const ship = createExampleElement(ELEMENT_TYPES.USER_TASK, '仓库发货', 560, 80, {
    assignee: '仓管员'
  });
  const receivePayment = createExampleElement(ELEMENT_TYPES.USER_TASK, '财务收款', 560, 320, {
    assignee: '财务'
  });
  const sendInvoice = createExampleElement(ELEMENT_TYPES.SERVICE_TASK, '开具发票', 560, 200, {
    serviceExpression: 'issueInvoice()'
  });
  const join = createExampleElement(ELEMENT_TYPES.PARALLEL_GATEWAY, '并行汇聚', 760, 213);
  const notifyCustomer = createExampleElement(ELEMENT_TYPES.SERVICE_TASK, '通知客户', 900, 198, {
    serviceExpression: 'notifyCustomer()'
  });
  const end = createExampleElement(ELEMENT_TYPES.END_EVENT, '结束', 1080, 220);

  process.elements = [start, createOrder, fork, ship, receivePayment, sendInvoice, join, notifyCustomer, end];

  process.connections = [
    { id: 'flow_1', name: '', sourceId: start.id, targetId: createOrder.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_2', name: '', sourceId: createOrder.id, targetId: fork.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_3', name: '发货分支', sourceId: fork.id, targetId: ship.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_4', name: '开票分支', sourceId: fork.id, targetId: sendInvoice.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_5', name: '收款分支', sourceId: fork.id, targetId: receivePayment.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_6', name: '', sourceId: ship.id, targetId: join.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_7', name: '', sourceId: sendInvoice.id, targetId: join.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_8', name: '', sourceId: receivePayment.id, targetId: join.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_9', name: '', sourceId: join.id, targetId: notifyCustomer.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_10', name: '', sourceId: notifyCustomer.id, targetId: end.id, conditionExpression: '', waypoints: [] }
  ];

  return process;
}

function buildReimbursement() {
  const process = createProcess('报销审批流程');

  const start = createExampleElement(ELEMENT_TYPES.START_EVENT, '开始', 80, 220);
  const submit = createExampleElement(ELEMENT_TYPES.USER_TASK, '提交报销单', 200, 198, {
    assignee: '员工',
    formFields: [
      { id: 'amount', label: '报销金额', type: 'double', defaultValue: '0' },
      { id: 'category', label: '报销类别', type: 'string', defaultValue: '差旅' },
      { id: 'description', label: '费用说明', type: 'string', defaultValue: '' }
    ]
  });
  const amountGateway = createExampleElement(ELEMENT_TYPES.EXCLUSIVE_GATEWAY, '金额判断', 380, 213);
  const managerApprove = createExampleElement(ELEMENT_TYPES.USER_TASK, '部门经理审批', 560, 80, {
    assignee: '部门经理',
    formFields: [
      { id: 'approved', label: '是否批准', type: 'boolean', defaultValue: 'true' }
    ]
  });
  const financeApprove = createExampleElement(ELEMENT_TYPES.USER_TASK, '财务总监审批', 560, 320, {
    assignee: '财务总监',
    formFields: [
      { id: 'approved', label: '是否批准', type: 'boolean', defaultValue: 'true' }
    ]
  });
  const resultGateway = createExampleElement(ELEMENT_TYPES.EXCLUSIVE_GATEWAY, '审批结果', 760, 213);
  const pay = createExampleElement(ELEMENT_TYPES.SERVICE_TASK, '执行打款', 920, 118, {
    serviceExpression: 'makePayment()'
  });
  const reject = createExampleElement(ELEMENT_TYPES.SERVICE_TASK, '发送驳回通知', 920, 298, {
    serviceExpression: 'notifyRejection()'
  });
  const end = createExampleElement(ELEMENT_TYPES.END_EVENT, '结束', 1120, 220);

  process.elements = [start, submit, amountGateway, managerApprove, financeApprove, resultGateway, pay, reject, end];

  process.connections = [
    { id: 'flow_1', name: '', sourceId: start.id, targetId: submit.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_2', name: '', sourceId: submit.id, targetId: amountGateway.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_3', name: '≤5000元', sourceId: amountGateway.id, targetId: managerApprove.id, conditionExpression: 'amount <= 5000', waypoints: [] },
    { id: 'flow_4', name: '>5000元', sourceId: amountGateway.id, targetId: financeApprove.id, conditionExpression: 'amount > 5000', waypoints: [] },
    { id: 'flow_5', name: '', sourceId: managerApprove.id, targetId: resultGateway.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_6', name: '', sourceId: financeApprove.id, targetId: resultGateway.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_7', name: '批准', sourceId: resultGateway.id, targetId: pay.id, conditionExpression: 'approved == true', waypoints: [] },
    { id: 'flow_8', name: '驳回', sourceId: resultGateway.id, targetId: reject.id, conditionExpression: 'approved == false', waypoints: [] },
    { id: 'flow_9', name: '', sourceId: pay.id, targetId: end.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_10', name: '', sourceId: reject.id, targetId: end.id, conditionExpression: '', waypoints: [] }
  ];

  return process;
}

function buildRecruitment() {
  const process = createProcess('招聘流程');

  const start = createExampleElement(ELEMENT_TYPES.START_EVENT, '开始', 80, 220);
  const screen = createExampleElement(ELEMENT_TYPES.USER_TASK, '简历筛选', 200, 198, {
    assignee: 'HR',
    formFields: [
      { id: 'candidateName', label: '候选人姓名', type: 'string', defaultValue: '' },
      { id: 'passScreen', label: '是否通过筛选', type: 'boolean', defaultValue: 'true' }
    ]
  });
  const screenGateway = createExampleElement(ELEMENT_TYPES.EXCLUSIVE_GATEWAY, '筛选结果', 380, 213);
  const reject = createExampleElement(ELEMENT_TYPES.SERVICE_TASK, '拒绝通知', 380, 80, {
    serviceExpression: 'sendRejectNotice()'
  });
  const firstInterview = createExampleElement(ELEMENT_TYPES.USER_TASK, '技术初试', 560, 198, {
    assignee: '技术面试官',
    formFields: [
      { id: 'passFirst', label: '初试是否通过', type: 'boolean', defaultValue: 'true' },
      { id: 'firstScore', label: '初试评分', type: 'long', defaultValue: '80' }
    ]
  });
  const firstGateway = createExampleElement(ELEMENT_TYPES.EXCLUSIVE_GATEWAY, '初试结果', 760, 213);
  const secondInterview = createExampleElement(ELEMENT_TYPES.USER_TASK, 'HR 复试', 940, 198, {
    assignee: 'HR总监',
    formFields: [
      { id: 'passSecond', label: '复试是否通过', type: 'boolean', defaultValue: 'true' }
    ]
  });
  const secondGateway = createExampleElement(ELEMENT_TYPES.EXCLUSIVE_GATEWAY, '复试结果', 1120, 213);
  const offer = createExampleElement(ELEMENT_TYPES.USER_TASK, '发放 Offer', 1300, 80, {
    assignee: 'HR'
  });
  const onboard = createExampleElement(ELEMENT_TYPES.SERVICE_TASK, '安排入职', 1300, 300, {
    serviceExpression: 'arrangeOnboarding()'
  });
  const end = createExampleElement(ELEMENT_TYPES.END_EVENT, '结束', 1500, 220);

  process.elements = [start, screen, screenGateway, reject, firstInterview, firstGateway,
    secondInterview, secondGateway, offer, onboard, end];

  process.connections = [
    { id: 'flow_1', name: '', sourceId: start.id, targetId: screen.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_2', name: '', sourceId: screen.id, targetId: screenGateway.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_3', name: '不通过', sourceId: screenGateway.id, targetId: reject.id, conditionExpression: 'passScreen == false', waypoints: [] },
    { id: 'flow_4', name: '通过', sourceId: screenGateway.id, targetId: firstInterview.id, conditionExpression: 'passScreen == true', waypoints: [] },
    { id: 'flow_5', name: '', sourceId: firstInterview.id, targetId: firstGateway.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_6', name: '不通过', sourceId: firstGateway.id, targetId: reject.id, conditionExpression: 'passFirst == false', waypoints: [] },
    { id: 'flow_7', name: '通过', sourceId: firstGateway.id, targetId: secondInterview.id, conditionExpression: 'passFirst == true', waypoints: [] },
    { id: 'flow_8', name: '', sourceId: secondInterview.id, targetId: secondGateway.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_9', name: '通过', sourceId: secondGateway.id, targetId: offer.id, conditionExpression: 'passSecond == true', waypoints: [] },
    { id: 'flow_10', name: '不通过', sourceId: secondGateway.id, targetId: reject.id, conditionExpression: 'passSecond == false', waypoints: [] },
    { id: 'flow_11', name: '', sourceId: offer.id, targetId: onboard.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_12', name: '', sourceId: reject.id, targetId: end.id, conditionExpression: '', waypoints: [] },
    { id: 'flow_13', name: '', sourceId: onboard.id, targetId: end.id, conditionExpression: '', waypoints: [] }
  ];

  return process;
}

function createExampleElement(type, name, x, y, overrides = {}) {
  const id = `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const sizes = {
    [ELEMENT_TYPES.START_EVENT]: [36, 36],
    [ELEMENT_TYPES.END_EVENT]: [36, 36],
    [ELEMENT_TYPES.EXCLUSIVE_GATEWAY]: [50, 50],
    [ELEMENT_TYPES.PARALLEL_GATEWAY]: [50, 50],
    [ELEMENT_TYPES.USER_TASK]: [140, 80],
    [ELEMENT_TYPES.SERVICE_TASK]: [140, 80],
    [ELEMENT_TYPES.SCRIPT_TASK]: [140, 80],
    [ELEMENT_TYPES.SUB_PROCESS]: [300, 240]
  };
  const [width, height] = sizes[type] || [100, 60];
  return {
    id,
    type,
    name,
    x,
    y,
    width,
    height,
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

export function loadExampleProcess(key) {
  const example = EXAMPLE_PROCESSES[key];
  if (!example) return null;
  return example.builder();
}
