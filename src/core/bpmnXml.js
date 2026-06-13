import { ELEMENT_TYPES } from './model.js';

const TYPE_TO_BPMN = {
  [ELEMENT_TYPES.START_EVENT]: 'startEvent',
  [ELEMENT_TYPES.END_EVENT]: 'endEvent',
  [ELEMENT_TYPES.USER_TASK]: 'userTask',
  [ELEMENT_TYPES.SERVICE_TASK]: 'serviceTask',
  [ELEMENT_TYPES.SCRIPT_TASK]: 'scriptTask',
  [ELEMENT_TYPES.EXCLUSIVE_GATEWAY]: 'exclusiveGateway',
  [ELEMENT_TYPES.PARALLEL_GATEWAY]: 'parallelGateway',
  [ELEMENT_TYPES.SUB_PROCESS]: 'subProcess'
};

const BPMN_TO_TYPE = {
  startEvent: ELEMENT_TYPES.START_EVENT,
  endEvent: ELEMENT_TYPES.END_EVENT,
  userTask: ELEMENT_TYPES.USER_TASK,
  serviceTask: ELEMENT_TYPES.SERVICE_TASK,
  scriptTask: ELEMENT_TYPES.SCRIPT_TASK,
  exclusiveGateway: ELEMENT_TYPES.EXCLUSIVE_GATEWAY,
  parallelGateway: ELEMENT_TYPES.PARALLEL_GATEWAY,
  inclusiveGateway: ELEMENT_TYPES.EXCLUSIVE_GATEWAY,
  subProcess: ELEMENT_TYPES.SUB_PROCESS,
  task: ELEMENT_TYPES.USER_TASK
};

export function exportToBPMNXML(store) {
  const { process } = store;
  const now = new Date().toISOString();

  let definitionsXml = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  id="Definitions_${process.id}"
  targetNamespace="http://bpmn.io/schema/bpmn"
  exporter="BPMN Editor"
  exporterVersion="1.0.0">
  <bpmn:process id="${process.id}" name="${escapeXml(process.name)}" isExecutable="true">`;

  for (const el of process.elements) {
    const bpmnType = TYPE_TO_BPMN[el.type] || 'task';
    definitionsXml += `
    <bpmn:${bpmnType} id="${el.id}" name="${escapeXml(el.name)}">`;

    if (el.documentation) {
      definitionsXml += `
      <bpmn:documentation>${escapeXml(el.documentation)}</bpmn:documentation>`;
    }

    if (el.type === ELEMENT_TYPES.USER_TASK) {
      if (el.assignee) {
        definitionsXml += `
      <bpmn:extensionElements>
        <camunda:assignee xmlns:camunda="http://camunda.org/schema/1.0/bpmn">${escapeXml(el.assignee)}</camunda:assignee>
      </bpmn:extensionElements>`;
      }
      if (el.formFields && el.formFields.length > 0) {
        definitionsXml += `
      <bpmn:extensionElements>`;
        for (const field of el.formFields) {
          definitionsXml += `
        <camunda:formField xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="${escapeXml(field.id)}" label="${escapeXml(field.label)}" type="${escapeXml(field.type)}" defaultValue="${escapeXml(field.defaultValue || '')}"/>`;
        }
        definitionsXml += `
      </bpmn:extensionElements>`;
      }
    }

    if (el.type === ELEMENT_TYPES.SCRIPT_TASK && el.script) {
      definitionsXml += `
      <bpmn:script>${escapeXml(el.script)}</bpmn:script>`;
    }

    definitionsXml += `
    </bpmn:${bpmnType}>`;
  }

  for (const conn of process.connections) {
    definitionsXml += `
    <bpmn:sequenceFlow id="${conn.id}" name="${escapeXml(conn.name)}" sourceRef="${conn.sourceId}" targetRef="${conn.targetId}">`;
    if (conn.conditionExpression) {
      definitionsXml += `
      <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${escapeXml(conn.conditionExpression)}</bpmn:conditionExpression>`;
    }
    definitionsXml += `
    </bpmn:sequenceFlow>`;
  }

  definitionsXml += `
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="${process.id}">`;

  for (const el of process.elements) {
    const bpmnType = TYPE_TO_BPMN[el.type] || 'task';
    definitionsXml += `
      <bpmndi:BPMNShape id="${el.id}_di" bpmnElement="${el.id}">
        <dc:Bounds x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}"/>
      </bpmndi:BPMNShape>`;
  }

  for (const conn of process.connections) {
    definitionsXml += `
      <bpmndi:BPMNEdge id="${conn.id}_di" bpmnElement="${conn.id}">`;
    if (conn.waypoints && conn.waypoints.length > 0) {
      for (const wp of conn.waypoints) {
        definitionsXml += `
        <di:waypoint x="${wp.x}" y="${wp.y}"/>`;
      }
    }
    definitionsXml += `
      </bpmndi:BPMNEdge>`;
  }

  definitionsXml += `
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

  return definitionsXml;
}

export function importFromBPMNXML(xmlString) {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

  const parseError = xmlDoc.querySelector('parsererror');
  if (parseError) {
    throw new Error('XML 解析错误：' + parseError.textContent);
  }

  const ns = {
    bpmn: 'http://www.omg.org/spec/BPMN/20100524/MODEL',
   bpmndi: 'http://www.omg.org/spec/BPMN/20100524/DI',
    dc: 'http://www.omg.org/spec/DD/20100524/DC',
    di: 'http://www.omg.org/spec/DD/20100524/DI'
  };

  const processNodes = xmlDoc.getElementsByTagNameNS(ns.bpmn, 'process');
  if (processNodes.length === 0) {
    throw new Error('未找到 bpmn:process 元素');
  }

  const processNode = processNodes[0];
  const process = {
    id: processNode.getAttribute('id') || `imported_${Date.now()}`,
    name: processNode.getAttribute('name') || '导入的流程',
    elements: [],
    connections: []
  };

  const boundsMap = {};
  const planeNodes = xmlDoc.getElementsByTagNameNS(ns.bpmndi, 'BPMNPlane');
  if (planeNodes.length > 0) {
    const shapeNodes = planeNodes[0].getElementsByTagNameNS(ns.bpmndi, 'BPMNShape');
    for (const shape of shapeNodes) {
      const bpmnElement = shape.getAttribute('bpmnElement');
      const bounds = shape.getElementsByTagNameNS(ns.dc, 'Bounds');
      if (bounds.length > 0) {
        boundsMap[bpmnElement] = {
          x: parseFloat(bounds[0].getAttribute('x') || '100'),
          y: parseFloat(bounds[0].getAttribute('y') || '100'),
          width: parseFloat(bounds[0].getAttribute('width') || '100'),
          height: parseFloat(bounds[0].getAttribute('height') || '100')
        };
      }
    }
  }

  const waypointsMap = {};
  if (planeNodes.length > 0) {
    const edgeNodes = planeNodes[0].getElementsByTagNameNS(ns.bpmndi, 'BPMNEdge');
    for (const edge of edgeNodes) {
      const bpmnElement = edge.getAttribute('bpmnElement');
      const waypoints = [];
      const wpNodes = edge.getElementsByTagNameNS(ns.di, 'waypoint');
      for (const wp of wpNodes) {
        waypoints.push({
          x: parseFloat(wp.getAttribute('x') || '0'),
          y: parseFloat(wp.getAttribute('y') || '0')
        });
      }
      waypointsMap[bpmnElement] = waypoints;
    }
  }

  for (const [bpmnType, ourType] of Object.entries(BPMN_TO_TYPE)) {
    const nodes = processNode.getElementsByTagNameNS(ns.bpmn, bpmnType);
    for (const node of nodes) {
      const id = node.getAttribute('id');
      const bounds = boundsMap[id] || { x: 100, y: 100, width: 100, height: 100 };
      const docNode = node.getElementsByTagNameNS(ns.bpmn, 'documentation');
      const documentation = docNode.length > 0 ? docNode[0].textContent : '';

      const element = {
        id,
        type: ourType,
        name: node.getAttribute('name') || '',
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        documentation,
        formFields: [],
        conditionExpression: '',
        assignee: '',
        script: '',
        scriptFormat: '',
        serviceExpression: ''
      };

      const extNodes = node.getElementsByTagNameNS(ns.bpmn, 'extensionElements');
      if (extNodes.length > 0) {
        const ext = extNodes[0];
        const allChildren = ext.getElementsByTagName('*');
        for (const child of allChildren) {
          if (child.localName === 'assignee') {
            element.assignee = child.textContent;
          }
          if (child.localName === 'formField') {
            element.formFields.push({
              id: child.getAttribute('id') || '',
              label: child.getAttribute('label') || '',
              type: child.getAttribute('type') || 'string',
              defaultValue: child.getAttribute('defaultValue') || ''
            });
          }
        }
      }

      if (ourType === ELEMENT_TYPES.SCRIPT_TASK) {
        const scriptNodes = node.getElementsByTagNameNS(ns.bpmn, 'script');
        if (scriptNodes.length > 0) {
          element.script = scriptNodes[0].textContent;
        }
      }

      process.elements.push(element);
    }
  }

  const flowNodes = processNode.getElementsByTagNameNS(ns.bpmn, 'sequenceFlow');
  for (const flow of flowNodes) {
    const condNodes = flow.getElementsByTagNameNS(ns.bpmn, 'conditionExpression');
    const condExpr = condNodes.length > 0 ? condNodes[0].textContent : '';
    const conn = {
      id: flow.getAttribute('id'),
      name: flow.getAttribute('name') || '',
      sourceId: flow.getAttribute('sourceRef'),
      targetId: flow.getAttribute('targetRef'),
      conditionExpression: condExpr,
      waypoints: waypointsMap[flow.getAttribute('id')] || []
    };
    process.connections.push(conn);
  }

  const idSet = new Set();
  for (const el of process.elements) {
    if (idSet.has(el.id)) {
      el.id = `${el.type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }
    idSet.add(el.id);
  }

  return process;
}

function escapeXml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
