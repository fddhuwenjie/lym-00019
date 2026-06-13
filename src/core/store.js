import { createProcess, createElement, createConnection } from './model.js';

class Store {
  constructor() {
    this.process = createProcess('新建流程');
    this.selectedElementId = null;
    this.selectedConnectionId = null;
    this.viewport = { x: 0, y: 0, scale: 1 };
    this.validationErrors = [];
    this.simulationState = null;
    this.histories = [];
    this.futures = [];
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.listeners.forEach(fn => fn(this));
  }

  saveHistory() {
    const snapshot = JSON.parse(JSON.stringify({
      process: this.process,
      selectedElementId: this.selectedElementId,
      selectedConnectionId: this.selectedConnectionId
    }));
    this.histories.push(snapshot);
    if (this.histories.length > 50) this.histories.shift();
    this.futures = [];
  }

  undo() {
    if (this.histories.length === 0) return;
    const snapshot = this.histories.pop();
    this.futures.push(JSON.parse(JSON.stringify({
      process: this.process,
      selectedElementId: this.selectedElementId,
      selectedConnectionId: this.selectedConnectionId
    })));
    this.process = snapshot.process;
    this.selectedElementId = snapshot.selectedElementId;
    this.selectedConnectionId = snapshot.selectedConnectionId;
    this.notify();
  }

  redo() {
    if (this.futures.length === 0) return;
    const snapshot = this.futures.pop();
    this.histories.push(JSON.parse(JSON.stringify({
      process: this.process,
      selectedElementId: this.selectedElementId,
      selectedConnectionId: this.selectedConnectionId
    })));
    this.process = snapshot.process;
    this.selectedElementId = snapshot.selectedElementId;
    this.selectedConnectionId = snapshot.selectedConnectionId;
    this.notify();
  }

  setProcess(process) {
    this.saveHistory();
    this.process = JSON.parse(JSON.stringify(process));
    this.selectedElementId = null;
    this.selectedConnectionId = null;
    this.validationErrors = [];
    this.simulationState = null;
    this.notify();
  }

  addElement(type, x, y, overrides = {}) {
    this.saveHistory();
    const element = createElement(type, x, y, overrides);
    this.process.elements.push(element);
    this.selectedElementId = element.id;
    this.selectedConnectionId = null;
    this.notify();
    return element;
  }

  updateElement(id, updates) {
    this.saveHistory();
    const element = this.process.elements.find(e => e.id === id);
    if (element) {
      Object.assign(element, updates);
      this.notify();
    }
  }

  deleteElement(id) {
    this.saveHistory();
    this.process.elements = this.process.elements.filter(e => e.id !== id);
    this.process.connections = this.process.connections.filter(
      c => c.sourceId !== id && c.targetId !== id
    );
    if (this.selectedElementId === id) this.selectedElementId = null;
    this.notify();
  }

  addConnection(sourceId, targetId, overrides = {}) {
    this.saveHistory();
    const existing = this.process.connections.find(
      c => c.sourceId === sourceId && c.targetId === targetId
    );
    if (existing) return existing;
    const connection = createConnection(sourceId, targetId, overrides);
    this.process.connections.push(connection);
    this.selectedConnectionId = connection.id;
    this.selectedElementId = null;
    this.notify();
    return connection;
  }

  updateConnection(id, updates) {
    this.saveHistory();
    const connection = this.process.connections.find(c => c.id === id);
    if (connection) {
      Object.assign(connection, updates);
      this.notify();
    }
  }

  deleteConnection(id) {
    this.saveHistory();
    this.process.connections = this.process.connections.filter(c => c.id !== id);
    if (this.selectedConnectionId === id) this.selectedConnectionId = null;
    this.notify();
  }

  selectElement(id) {
    this.selectedElementId = id;
    this.selectedConnectionId = null;
    this.notify();
  }

  selectConnection(id) {
    this.selectedConnectionId = id;
    this.selectedElementId = null;
    this.notify();
  }

  clearSelection() {
    this.selectedElementId = null;
    this.selectedConnectionId = null;
    this.notify();
  }

  getSelectedElement() {
    return this.process.elements.find(e => e.id === this.selectedElementId);
  }

  getSelectedConnection() {
    return this.process.connections.find(c => c.id === this.selectedConnectionId);
  }

  getElement(id) {
    return this.process.elements.find(e => e.id === id);
  }

  getOutgoingConnections(elementId) {
    return this.process.connections.filter(c => c.sourceId === elementId);
  }

  getIncomingConnections(elementId) {
    return this.process.connections.filter(c => c.targetId === elementId);
  }

  setViewport(viewport) {
    this.viewport = { ...this.viewport, ...viewport };
    this.notify();
  }

  setValidationErrors(errors) {
    this.validationErrors = errors;
    this.notify();
  }

  setSimulationState(state) {
    this.simulationState = state;
    this.notify();
  }
}

export const store = new Store();
