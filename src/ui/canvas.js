import { ELEMENT_TYPES, ELEMENT_CONFIG, isPointInRect } from '../core/model.js';
import { computeWaypoints } from '../core/routing.js';

export class Canvas {
  constructor(container, store) {
    this.container = container;
    this.store = store;
    this.svg = null;
    this.defs = null;
    this.canvasGroup = null;
    this.elementsLayer = null;
    this.connectionsLayer = null;
    this.overlayLayer = null;
    this.gridLayer = null;

    this.isPanning = false;
    this.isDragging = false;
    this.isResizing = false;
    this.isConnecting = false;
    this.isLassoSelect = false;

    this.dragStartPos = null;
    this.dragElementStartPos = null;
    this.selectedDragElements = [];
    this.resizeHandle = null;
    this.resizeStartSize = null;

    this.connectionStart = null;
    this.tempLine = null;
    this.hoverElementId = null;

    this.lassoStart = null;
    this.lassoRect = null;

    this.init();
    this.bindEvents();
  }

  init() {
    this.container.innerHTML = `
      <div class="canvas-wrapper" id="canvasWrapper">
        <svg class="canvas-svg" id="canvasSvg" xmlns="http://www.w3.org/2000/svg">
          <defs id="canvasDefs"></defs>
          <rect id="svgBg" x="0" y="0" width="100%" height="100%" fill="transparent"/>
          <g id="rootGroup">
            <g id="gridLayer"></g>
            <g id="connectionsLayer"></g>
            <g id="elementsLayer"></g>
            <g id="overlayLayer"></g>
          </g>
        </svg>
        <div class="canvas-controls">
          <button class="ctrl-btn" id="zoomOut" title="缩小">-</button>
          <span class="ctrl-scale" id="zoomLevel">100%</span>
          <button class="ctrl-btn" id="zoomIn" title="放大">+</button>
          <button class="ctrl-btn" id="fitView" title="适合视图">⊡</button>
          <button class="ctrl-btn" id="resetView" title="重置视图">⟲</button>
        </div>
      </div>
    `;

    this.svg = this.container.querySelector('#canvasSvg');
    this.defs = this.container.querySelector('#canvasDefs');
    this.rootGroup = this.container.querySelector('#rootGroup');
    this.gridLayer = this.container.querySelector('#gridLayer');
    this.connectionsLayer = this.container.querySelector('#connectionsLayer');
    this.elementsLayer = this.container.querySelector('#elementsLayer');
    this.overlayLayer = this.container.querySelector('#overlayLayer');
    this.wrapper = this.container.querySelector('#canvasWrapper');

    this.setupMarkers();
    this.render();
  }

  setupMarkers() {
    this.defs.innerHTML = `
      <marker id="arrowEnd" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#444" />
      </marker>
      <marker id="arrowEndSelected" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#1890ff" />
      </marker>
      <marker id="arrowEndError" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#ff4d4f" />
      </marker>
      <marker id="arrowEndToken" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#52c41a" />
      </marker>
    `;
  }

  screenToCanvas(sx, sy) {
    const rect = this.svg.getBoundingClientRect();
    const v = this.store.viewport;
    return {
      x: (sx - rect.left - v.x) / v.scale,
      y: (sy - rect.top - v.y) / v.scale
    };
  }

  bindEvents() {
    this.wrapper.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });

    this.wrapper.addEventListener('drop', (e) => {
      e.preventDefault();
      const type = e.dataTransfer.getData('bpmn-type');
      if (type && ELEMENT_CONFIG[type]) {
        const pos = this.screenToCanvas(e.clientX, e.clientY);
        const config = ELEMENT_CONFIG[type];
        this.store.addElement(type, pos.x - config.width / 2, pos.y - config.height / 2);
      }
    });

    this.wrapper.addEventListener('mousedown', (e) => this.onMouseDown(e));
    window.addEventListener('mousemove', (e) => this.onMouseMove(e));
    window.addEventListener('mouseup', (e) => this.onMouseUp(e));

    this.wrapper.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      const pos = this.screenToCanvas(e.clientX, e.clientY);
      const v = this.store.viewport;
      const newScale = Math.max(0.2, Math.min(3, v.scale * delta));
      const ratio = newScale / v.scale;
      this.store.setViewport({
        scale: newScale,
        x: e.clientX - this.svg.getBoundingClientRect().left - pos.x * newScale,
        y: e.clientY - this.svg.getBoundingClientRect().top - pos.y * newScale
      });
    }, { passive: false });

    document.getElementById('zoomIn').onclick = () => {
      const rect = this.svg.getBoundingClientRect();
      const v = this.store.viewport;
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const pos = this.screenToCanvas(rect.left + cx, rect.top + cy);
      const newScale = Math.min(3, v.scale * 1.2);
      this.store.setViewport({
        scale: newScale,
        x: cx - pos.x * newScale,
        y: cy - pos.y * newScale
      });
    };
    document.getElementById('zoomOut').onclick = () => {
      const rect = this.svg.getBoundingClientRect();
      const v = this.store.viewport;
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const pos = this.screenToCanvas(rect.left + cx, rect.top + cy);
      const newScale = Math.max(0.2, v.scale / 1.2);
      this.store.setViewport({
        scale: newScale,
        x: cx - pos.x * newScale,
        y: cy - pos.y * newScale
      });
    };
    document.getElementById('fitView').onclick = () => this.fitView();
    document.getElementById('resetView').onclick = () => {
      this.store.setViewport({ scale: 1, x: 0, y: 0 });
    };

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if ((e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        if (this.store.selectedElementId) {
          this.store.deleteElement(this.store.selectedElementId);
        } else if (this.store.selectedConnectionId) {
          this.store.deleteConnection(this.store.selectedConnectionId);
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        e.preventDefault();
        this.store.selectedElementId = null;
        this.store.selectedConnectionId = null;
        this.store.notify();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.store.undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
        e.preventDefault();
        this.store.redo();
      }
    });
  }

  fitView() {
    const els = this.store.process.elements;
    if (els.length === 0) {
      this.store.setViewport({ scale: 1, x: 0, y: 0 });
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const e of els) {
      minX = Math.min(minX, e.x);
      minY = Math.min(minY, e.y);
      maxX = Math.max(maxX, e.x + e.width);
      maxY = Math.max(maxY, e.y + e.height);
    }
    const padding = 60;
    minX -= padding; minY -= padding; maxX += padding; maxY += padding;
    const rect = this.svg.getBoundingClientRect();
    const w = maxX - minX;
    const h = maxY - minY;
    const scale = Math.min(rect.width / w, rect.height / h, 1);
    this.store.setViewport({
      scale,
      x: rect.width / 2 - ((minX + maxX) / 2) * scale,
      y: rect.height / 2 - ((minY + maxY) / 2) * scale
    });
  }

  onMouseDown(e) {
    if (e.button !== 0) return;

    const pos = this.screenToCanvas(e.clientX, e.clientY);
    const target = e.target;

    const resizeHandle = target.closest?.('[data-resize-handle]');
    if (resizeHandle && this.store.selectedElementId) {
      this.isResizing = true;
      this.resizeHandle = resizeHandle.dataset.resizeHandle;
      this.dragStartPos = { ...pos };
      const el = this.store.getElement(this.store.selectedElementId);
      this.resizeStartSize = { x: el.x, y: el.y, width: el.width, height: el.height };
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    const connectHandle = target.closest?.('[data-connect-handle]');
    if (connectHandle) {
      const elementId = connectHandle.dataset.elementId;
      this.isConnecting = true;
      this.connectionStart = { elementId, x: pos.x, y: pos.y };
      const el = this.store.getElement(elementId);
      const anchors = getAnchorPoints(el);
      const nearest = findNearestAnchor(pos, anchors);
      this.connectionStart.anchor = nearest.point;
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    const elementNode = target.closest?.('[data-element-id]');
    if (elementNode) {
      const id = elementNode.dataset.elementId;
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        if (!this.selectedIds) this.selectedIds = new Set();
        if (this.selectedIds.has(id)) {
          this.selectedIds.delete(id);
        } else {
          this.selectedIds.add(id);
        }
      } else {
        this.store.selectElement(id);
      }
      this.isDragging = true;
      this.dragStartPos = { ...pos };
      this.selectedDragElements = [];
      for (const eid of (this.selectedIds || [id])) {
        const el = this.store.getElement(eid);
        if (el) {
          this.selectedDragElements.push({ id: eid, startX: el.x, startY: el.y });
        }
      }
      if (e.detail === 2) {
        const el = this.store.getElement(id);
        if (el) {
          const newName = prompt('修改元素名称：', el.name);
          if (newName !== null) {
            this.store.updateElement(id, { name: newName });
          }
        }
      }
      e.preventDefault();
      return;
    }

    const connNode = target.closest?.('[data-connection-id]');
    if (connNode) {
      const id = connNode.dataset.connectionId;
      this.store.selectConnection(id);
      if (e.detail === 2) {
        const conn = this.store.getSelectedConnection();
        if (conn) {
          const newName = prompt('修改连线名称：', conn.name);
          if (newName !== null) {
            this.store.updateConnection(id, { name: newName });
          }
        }
      }
      e.preventDefault();
      return;
    }

    if (e.target === this.svg || e.target.tagName === 'rect') {
      if (!e.shiftKey && !e.ctrlKey) {
        this.store.clearSelection();
        this.selectedIds = null;
      }
      if (e.shiftKey) {
        this.isLassoSelect = true;
        this.lassoStart = { ...pos, sx: e.clientX, sy: e.clientY };
        if (!this.lassoRect) {
          this.lassoRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          this.lassoRect.setAttribute('fill', 'rgba(24, 144, 255, 0.1)');
          this.lassoRect.setAttribute('stroke', '#1890ff');
          this.lassoRect.setAttribute('stroke-width', '1');
          this.lassoRect.setAttribute('stroke-dasharray', '4,4');
          this.overlayLayer.appendChild(this.lassoRect);
        }
      } else if (e.altKey || e.button === 1) {
        this.isPanning = true;
        this.dragStartPos = { x: e.clientX, y: e.clientY };
        this.wrapper.style.cursor = 'grabbing';
      } else {
        this.isPanning = true;
        this.dragStartPos = { x: e.clientX, y: e.clientY };
        this.wrapper.style.cursor = 'grabbing';
      }
    }
  }

  onMouseMove(e) {
    const pos = this.screenToCanvas(e.clientX, e.clientY);

    if (this.isConnecting) {
      const els = this.store.process.elements;
      this.hoverElementId = null;
      for (const el of els) {
        if (el.id === this.connectionStart.elementId) continue;
        if (isPointInRect(pos.x, pos.y, el)) {
          this.hoverElementId = el.id;
          break;
        }
      }

      if (!this.tempLine) {
        this.tempLine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        this.tempLine.setAttribute('stroke', '#1890ff');
        this.tempLine.setAttribute('stroke-width', '2');
        this.tempLine.setAttribute('stroke-dasharray', '6,4');
        this.tempLine.setAttribute('fill', 'none');
        this.tempLine.setAttribute('marker-end', 'url(#arrowEndSelected)');
        this.overlayLayer.appendChild(this.tempLine);
      }
      let endPoint = pos;
      if (this.hoverElementId) {
        const hoverEl = this.store.getElement(this.hoverElementId);
        const anchors = getAnchorPoints(hoverEl);
        const nearest = findNearestAnchor(pos, anchors);
        endPoint = nearest.point;
      }
      const waypoints = computeTempWaypoints(this.connectionStart.anchor, endPoint);
      this.tempLine.setAttribute('d', waypointsToPath(waypoints));
    }

    if (this.isDragging && this.dragStartPos) {
      const dx = pos.x - this.dragStartPos.x;
      const dy = pos.y - this.dragStartPos.y;
      this.store.saveHistory();
      for (const d of this.selectedDragElements) {
        const el = this.store.getElement(d.id);
        if (el) {
          el.x = Math.round((d.startX + dx) / 5) * 5;
          el.y = Math.round((d.startY + dy) / 5) * 5;
        }
      }
      this.recomputeAllWaypoints();
      this.store.notify();
    }

    if (this.isResizing && this.resizeStartSize) {
      const dx = pos.x - this.dragStartPos.x;
      const dy = pos.y - this.dragStartPos.y;
      const minW = 40, minH = 40;
      let { x, y, width, height } = this.resizeStartSize;
      const h = this.resizeHandle;
      if (h.includes('right')) width = Math.max(minW, width + dx);
      if (h.includes('left')) { const nw = Math.max(minW, width - dx); x += (width - nw); width = nw; }
      if (h.includes('bottom')) height = Math.max(minH, height + dy);
      if (h.includes('top')) { const nh = Math.max(minH, height - dy); y += (height - nh); height = nh; }
      this.store.saveHistory();
      this.store.updateElement(this.store.selectedElementId, { x, y, width, height });
    }

    if (this.isPanning && this.dragStartPos) {
      const v = this.store.viewport;
      this.store.setViewport({
        x: v.x + (e.clientX - this.dragStartPos.x),
        y: v.y + (e.clientY - this.dragStartPos.y)
      });
      this.dragStartPos = { x: e.clientX, y: e.clientY };
    }

    if (this.isLassoSelect && this.lassoStart) {
      const x = Math.min(this.lassoStart.x, pos.x);
      const y = Math.min(this.lassoStart.y, pos.y);
      const w = Math.abs(pos.x - this.lassoStart.x);
      const h = Math.abs(pos.y - this.lassoStart.y);
      this.lassoRect.setAttribute('x', x);
      this.lassoRect.setAttribute('y', y);
      this.lassoRect.setAttribute('width', w);
      this.lassoRect.setAttribute('height', h);
    }
  }

  onMouseUp(e) {
    const pos = this.screenToCanvas(e.clientX, e.clientY);

    if (this.isConnecting) {
      if (this.hoverElementId) {
        const sourceId = this.connectionStart.elementId;
        const targetId = this.hoverElementId;
        if (sourceId !== targetId) {
          const newConn = this.store.addConnection(sourceId, targetId);
          if (newConn) {
            this.recomputeWaypoint(newConn.id);
          }
        }
      }
      if (this.tempLine) {
        this.tempLine.remove();
        this.tempLine = null;
      }
      this.isConnecting = false;
      this.connectionStart = null;
      this.hoverElementId = null;
    }

    if (this.isDragging) {
      this.isDragging = false;
      this.dragStartPos = null;
      this.selectedDragElements = [];
    }

    if (this.isResizing) {
      this.isResizing = false;
      this.resizeHandle = null;
      this.resizeStartSize = null;
      this.recomputeAllWaypoints();
    }

    if (this.isPanning) {
      this.isPanning = false;
      this.wrapper.style.cursor = '';
    }

    if (this.isLassoSelect && this.lassoStart) {
      const x = Math.min(this.lassoStart.x, pos.x);
      const y = Math.min(this.lassoStart.y, pos.y);
      const w = Math.abs(pos.x - this.lassoStart.x);
      const h = Math.abs(pos.y - this.lassoStart.y);
      if (w > 5 && h > 5) {
        const rect = { x, y, width: w, height: h };
        this.selectedIds = new Set();
        for (const el of this.store.process.elements) {
          if (rectIntersect(rect, el)) {
            this.selectedIds.add(el.id);
          }
        }
        if (this.selectedIds.size > 0) {
          this.store.selectElement([...this.selectedIds][0]);
          this.store.notify();
        }
      }
      if (this.lassoRect) {
        this.lassoRect.remove();
        this.lassoRect = null;
      }
      this.isLassoSelect = false;
      this.lassoStart = null;
    }
  }

  recomputeWaypoint(connId) {
    const conn = this.store.process.connections.find(c => c.id === connId);
    if (!conn) return;
    const source = this.store.getElement(conn.sourceId);
    const target = this.store.getElement(conn.targetId);
    if (!source || !target) return;
    conn.waypoints = computeWaypoints(source, target,
      this.store.process.connections.filter(c => c.id !== connId),
      this.store.process.elements);
  }

  recomputeAllWaypoints() {
    for (const conn of this.store.process.connections) {
      const source = this.store.getElement(conn.sourceId);
      const target = this.store.getElement(conn.targetId);
      if (source && target) {
        conn.waypoints = computeWaypoints(source, target,
          this.store.process.connections.filter(c => c.id !== conn.id),
          this.store.process.elements);
      }
    }
  }

  render() {
    const v = this.store.viewport;

    this.rootGroup.setAttribute('transform', `translate(${v.x}, ${v.y}) scale(${v.scale})`);

    document.getElementById('zoomLevel').textContent = `${Math.round(v.scale * 100)}%`;

    this.renderGrid();
    this.renderConnections();
    this.renderElements();
    this.renderSimulationOverlay();
    this.renderErrorOverlay();
  }

  renderGrid() {
    const v = this.store.viewport;
    const spacing = 20;
    const scaledSpacing = spacing * v.scale;
    const width = this.svg.clientWidth || 1200;
    const height = this.svg.clientHeight || 800;
    const patternId = 'gridPattern';
    let pattern = this.defs.querySelector(`#${patternId}`);
    if (!pattern) {
      pattern = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
      pattern.setAttribute('id', patternId);
      pattern.setAttribute('patternUnits', 'userSpaceOnUse');
      this.defs.appendChild(pattern);
    }
    pattern.setAttribute('width', spacing);
    pattern.setAttribute('height', spacing);
    pattern.innerHTML = `
      <rect width="${spacing}" height="${spacing}" fill="transparent"/>
      <circle cx="${spacing/2}" cy="${spacing/2}" r="0.8" fill="#d9d9d9"/>
    `;
    let rect = this.gridLayer.querySelector('rect');
    if (!rect) {
      rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      this.gridLayer.appendChild(rect);
    }
    const ox = -v.x / v.scale - width / v.scale;
    const oy = -v.y / v.scale - height / v.scale;
    rect.setAttribute('x', ox);
    rect.setAttribute('y', oy);
    rect.setAttribute('width', width / v.scale * 3);
    rect.setAttribute('height', height / v.scale * 3);
    rect.setAttribute('fill', `url(#${patternId})`);
  }

  renderConnections() {
    const oldNodes = new Map();
    this.connectionsLayer.querySelectorAll('[data-connection-id]').forEach(n => {
      oldNodes.set(n.dataset.connectionId, n);
    });
    const seen = new Set();

    const simTokens = new Set();
    if (this.store.simulationState) {
      for (const t of this.store.simulationState.tokens) {
        simTokens.add(t.elementId);
      }
    }

    for (const conn of this.store.process.connections) {
      seen.add(conn.id);
      let node = oldNodes.get(conn.id);
      if (!node) {
        node = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        node.setAttribute('data-connection-id', conn.id);
        this.connectionsLayer.appendChild(node);
      }
      this.renderConnection(node, conn, simTokens);
    }

    oldNodes.forEach((n, id) => {
      if (!seen.has(id)) n.remove();
    });
  }

  renderConnection(node, conn, simTokens) {
    const source = this.store.getElement(conn.sourceId);
    const target = this.store.getElement(conn.targetId);
    if (!source || !target) return;

    if (!conn.waypoints || conn.waypoints.length === 0) {
      conn.waypoints = computeWaypoints(source, target,
        this.store.process.connections.filter(c => c.id !== conn.id),
        this.store.process.elements);
    }

    const isSelected = this.store.selectedConnectionId === conn.id;
    const hasError = this.hasConnectionError(conn.id);
    const isActive = simTokens.has(conn.sourceId);

    const strokeColor = hasError ? '#ff4d4f' : isSelected ? '#1890ff' : isActive ? '#52c41a' : '#444';
    const strokeWidth = isSelected ? 3 : 2;
    const markerEnd = hasError ? 'url(#arrowEndError)' : isSelected ? 'url(#arrowEndSelected)' : isActive ? 'url(#arrowEndToken)' : 'url(#arrowEnd)';

    const d = waypointsToPath(conn.waypoints);

    node.innerHTML = `
      <path d="${d}" stroke="transparent" stroke-width="14" fill="none" style="cursor: pointer"/>
      <path d="${d}" stroke="${strokeColor}" stroke-width="${strokeWidth}" fill="none" marker-end="${markerEnd}" style="pointer-events: none"/>
    `;

    if (conn.name || conn.conditionExpression) {
      const mid = midpoint(conn.waypoints);
      const label = conn.name || conn.conditionExpression;
      const labelBg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      labelBg.setAttribute('x', mid.x - (label.length * 7) / 2 - 6);
      labelBg.setAttribute('y', mid.y - 12);
      labelBg.setAttribute('width', label.length * 14 + 12);
      labelBg.setAttribute('height', 24);
      labelBg.setAttribute('rx', 4);
      labelBg.setAttribute('fill', isSelected ? '#e6f7ff' : '#fff');
      labelBg.setAttribute('stroke', strokeColor);
      labelBg.setAttribute('stroke-width', '1');
      labelBg.style.pointerEvents = 'none';
      node.appendChild(labelBg);

      const labelText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      labelText.setAttribute('x', mid.x);
      labelText.setAttribute('y', mid.y + 4);
      labelText.setAttribute('text-anchor', 'middle');
      labelText.setAttribute('font-size', '12');
      labelText.setAttribute('fill', strokeColor);
      labelText.style.pointerEvents = 'none';
      labelText.textContent = truncate(label, 24);
      node.appendChild(labelText);
    }
  }

  renderElements() {
    const oldNodes = new Map();
    this.elementsLayer.querySelectorAll('[data-element-id]').forEach(n => {
      oldNodes.set(n.dataset.elementId, n);
    });
    const seen = new Set();

    const sim = this.store.simulationState;
    const activeTokens = new Map();
    if (sim) {
      for (const t of sim.tokens) {
        const count = activeTokens.get(t.elementId) || 0;
        activeTokens.set(t.elementId, count + 1);
      }
    }

    for (const el of this.store.process.elements) {
      seen.add(el.id);
      let node = oldNodes.get(el.id);
      if (!node) {
        node = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        node.setAttribute('data-element-id', el.id);
        this.elementsLayer.appendChild(node);
      }
      const isSelected = this.store.selectedElementId === el.id ||
        (this.selectedIds && this.selectedIds.has(el.id));
      const hasError = this.hasElementError(el.id);
      const tokenCount = activeTokens.get(el.id) || 0;
      const isCompleted = sim && sim.completedElements.has(el.id);

      this.renderElement(node, el, { isSelected, hasError, tokenCount, isCompleted });
    }

    oldNodes.forEach((n, id) => {
      if (!seen.has(id)) n.remove();
    });
  }

  renderElement(node, el, state) {
    const { isSelected, hasError, tokenCount, isCompleted } = state;
    const config = ELEMENT_CONFIG[el.type] || {};
    const baseColor = config.color || '#1890ff';
    const strokeColor = hasError ? '#ff4d4f' : isSelected ? '#1890ff' : isCompleted ? '#52c41a' : '#555';
    const fillColor = isCompleted ? '#f6ffed' : '#fff';
    const strokeWidth = isSelected || hasError ? 3 : 1.5;

    node.setAttribute('transform', `translate(${el.x}, ${el.y})`);
    node.style.cursor = 'move';

    let shapeHtml = '';
    const w = el.width;
    const h = el.height;

    switch (el.type) {
      case ELEMENT_TYPES.START_EVENT:
        shapeHtml = `
          <circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/2 - strokeWidth}"
            fill="#f6ffed" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>
          <circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/4}" fill="${baseColor}" opacity="0.6"/>
        `;
        break;
      case ELEMENT_TYPES.END_EVENT:
        shapeHtml = `
          <circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/2 - strokeWidth}"
            fill="#fff2f0" stroke="${strokeColor}" stroke-width="${strokeWidth + 1}"/>
          <circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/2 - strokeWidth - 4}"
            fill="none" stroke="${baseColor}" stroke-width="${strokeWidth + 1}"/>
          <circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/5}" fill="${baseColor}" opacity="0.7"/>
        `;
        break;
      case ELEMENT_TYPES.USER_TASK:
      case ELEMENT_TYPES.SERVICE_TASK:
      case ELEMENT_TYPES.SCRIPT_TASK:
        shapeHtml = `
          <rect x="0" y="0" width="${w}" height="${h}" rx="10" ry="10"
            fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>
          <text x="12" y="16" font-size="18" opacity="0.8">${config.icon}</text>
        `;
        if (el.type === ELEMENT_TYPES.SERVICE_TASK) {
          shapeHtml += `
            <circle cx="${w - 16}" cy="${h - 16}" r="8" fill="${baseColor}" opacity="0.2" stroke="${baseColor}" stroke-width="1"/>
            <text x="${w - 16}" y="${h - 12}" font-size="9" text-anchor="middle" fill="${baseColor}">⚙</text>
          `;
        }
        if (el.type === ELEMENT_TYPES.SCRIPT_TASK) {
          shapeHtml += `
            <rect x="${w - 22}" y="${h - 22}" width="14" height="14" rx="2" fill="${baseColor}" opacity="0.2" stroke="${baseColor}" stroke-width="1"/>
          `;
        }
        break;
      case ELEMENT_TYPES.EXCLUSIVE_GATEWAY:
        shapeHtml = `
          <polygon points="${w/2},0 ${w},${h/2} ${w/2},${h} 0,${h/2}"
            fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>
          <text x="${w/2}" y="${h/2 + 5}" font-size="16" text-anchor="middle" fill="${baseColor}" font-weight="bold">×</text>
        `;
        break;
      case ELEMENT_TYPES.PARALLEL_GATEWAY:
        shapeHtml = `
          <polygon points="${w/2},0 ${w},${h/2} ${w/2},${h} 0,${h/2}"
            fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>
          <line x1="${w/2}" y1="10" x2="${w/2}" y2="${h-10}" stroke="${baseColor}" stroke-width="3"/>
          <line x1="10" y1="${h/2}" x2="${w-10}" y2="${h/2}" stroke="${baseColor}" stroke-width="3"/>
        `;
        break;
      case ELEMENT_TYPES.SUB_PROCESS:
        shapeHtml = `
          <rect x="0" y="0" width="${w}" height="${h}" rx="6" ry="6"
            fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}"
            stroke-dasharray="${isSelected ? '' : '4,4'}"/>
          <text x="10" y="18" font-size="11" fill="${baseColor}" font-weight="bold">${config.icon} 子流程</text>
          <path d="M 0 ${h-28} L 20 ${h-28} L 24 ${h-20} L 28 ${h-28} L ${w} ${h-28}"
            fill="none" stroke="${strokeColor}" stroke-width="${strokeWidth * 0.7}"/>
        `;
        break;
      default:
        shapeHtml = `
          <rect x="0" y="0" width="${w}" height="${h}" rx="4"
            fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>
        `;
    }

    node.innerHTML = shapeHtml;

    const needLabel = el.type !== ELEMENT_TYPES.START_EVENT && el.type !== ELEMENT_TYPES.END_EVENT;
    if (needLabel || el.name) {
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', w / 2);
      label.setAttribute('y', el.type === ELEMENT_TYPES.EXCLUSIVE_GATEWAY || el.type === ELEMENT_TYPES.PARALLEL_GATEWAY ? h + 16 : h / 2 + 8);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('font-size', '12');
      label.setAttribute('fill', '#222');
      label.setAttribute('font-weight', '500');
      label.style.pointerEvents = 'none';
      const lines = wrapText(el.name || config.name, Math.max(w / 8, 10));
      label.innerHTML = lines.map((l, i) => {
        const dy = (i - (lines.length - 1) / 2) * 14;
        return `<tspan x="${w/2}" dy="${i === 0 ? dy + (el.type === ELEMENT_TYPES.EXCLUSIVE_GATEWAY || el.type === ELEMENT_TYPES.PARALLEL_GATEWAY ? 0 : 0) : 14}">${l}</tspan>`;
      }).join('');
      node.appendChild(label);
    }

    if (isSelected) {
      const sel = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      sel.setAttribute('x', -4);
      sel.setAttribute('y', -4);
      sel.setAttribute('width', w + 8);
      sel.setAttribute('height', (el.type === ELEMENT_TYPES.EXCLUSIVE_GATEWAY || el.type === ELEMENT_TYPES.PARALLEL_GATEWAY) ? h + 28 : h + 8);
      sel.setAttribute('fill', 'none');
      sel.setAttribute('stroke', '#1890ff');
      sel.setAttribute('stroke-width', '1.5');
      sel.setAttribute('stroke-dasharray', '4,3');
      sel.setAttribute('rx', 4);
      sel.style.pointerEvents = 'none';
      node.appendChild(sel);

      const handles = [
        { pos: 'topLeft', hx: -6, hy: -6 },
        { pos: 'topRight', hx: w - 2, hy: -6 },
        { pos: 'bottomLeft', hx: -6, hy: h - 2 },
        { pos: 'bottomRight', hx: w - 2, hy: h - 2 }
      ];
      for (const hd of handles) {
        const hr = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        hr.setAttribute('data-resize-handle', hd.pos);
        hr.setAttribute('data-element-id', el.id);
        hr.setAttribute('x', hd.hx);
        hr.setAttribute('y', hd.hy);
        hr.setAttribute('width', 8);
        hr.setAttribute('height', 8);
        hr.setAttribute('fill', '#fff');
        hr.setAttribute('stroke', '#1890ff');
        hr.setAttribute('stroke-width', '1.5');
        hr.style.cursor = `${hd.pos}-resize`;
        node.appendChild(hr);
      }
    }

    const ch = [
      { dir: 'top', cx: w / 2, cy: 0 },
      { dir: 'bottom', cx: w / 2, cy: h },
      { dir: 'left', cx: 0, cy: h / 2 },
      { dir: 'right', cx: w, cy: h / 2 }
    ];
    for (const c of ch) {
      const cp = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      cp.setAttribute('data-connect-handle', c.dir);
      cp.setAttribute('data-element-id', el.id);
      cp.setAttribute('cx', c.cx);
      cp.setAttribute('cy', c.cy);
      cp.setAttribute('r', isSelected ? 6 : 0);
      cp.setAttribute('fill', '#1890ff');
      cp.setAttribute('stroke', '#fff');
      cp.setAttribute('stroke-width', '2');
      cp.style.cursor = 'crosshair';
      cp.style.opacity = isSelected ? '1' : '0';
      cp.style.transition = 'opacity 0.15s';
      node.appendChild(cp);
    }

    if (tokenCount > 0) {
      const tc = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const tcx = w + 8;
      const tcy = -4;
      const circ = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circ.setAttribute('cx', tcx);
      circ.setAttribute('cy', tcy);
      circ.setAttribute('r', 14);
      circ.setAttribute('fill', '#52c41a');
      circ.setAttribute('stroke', '#fff');
      circ.setAttribute('stroke-width', '2');
      tc.appendChild(circ);
      const tt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      tt.setAttribute('x', tcx);
      tt.setAttribute('y', tcy + 4);
      tt.setAttribute('text-anchor', 'middle');
      tt.setAttribute('font-size', '11');
      tt.setAttribute('fill', '#fff');
      tt.setAttribute('font-weight', 'bold');
      tt.textContent = tokenCount;
      tc.appendChild(tt);
      node.appendChild(tc);
    }

    if (hasError) {
      const ei = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      ei.setAttribute('transform', `translate(${w - 4}, ${-4})`);
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bg.setAttribute('r', 10);
      bg.setAttribute('fill', '#ff4d4f');
      bg.setAttribute('stroke', '#fff');
      bg.setAttribute('stroke-width', '1.5');
      ei.appendChild(bg);
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('y', 4);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('fill', '#fff');
      t.setAttribute('font-size', '12');
      t.setAttribute('font-weight', 'bold');
      t.textContent = '!';
      ei.appendChild(t);
      node.appendChild(ei);
    }
  }

  renderSimulationOverlay() {
    const old = this.overlayLayer.querySelector('[data-sim-overlay]');
    if (old) old.remove();
  }

  renderErrorOverlay() {
  }

  hasElementError(elementId) {
    return this.store.validationErrors.some(e => e.elementIds.includes(elementId));
  }

  hasConnectionError(connId) {
    return false;
  }
}

function waypointsToPath(waypoints) {
  if (!waypoints || waypoints.length < 2) return '';
  let d = `M ${waypoints[0].x} ${waypoints[0].y}`;
  for (let i = 1; i < waypoints.length; i++) {
    d += ` L ${waypoints[i].x} ${waypoints[i].y}`;
  }
  return d;
}

function midpoint(waypoints) {
  if (!waypoints || waypoints.length === 0) return { x: 0, y: 0 };
  let total = 0;
  const segs = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = Math.hypot(waypoints[i + 1].x - waypoints[i].x, waypoints[i + 1].y - waypoints[i].y);
    segs.push(d);
    total += d;
  }
  if (total === 0) return waypoints[0];
  let target = total / 2;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i]) {
      const t = segs[i] === 0 ? 0 : target / segs[i];
      return {
        x: waypoints[i].x + (waypoints[i + 1].x - waypoints[i].x) * t,
        y: waypoints[i].y + (waypoints[i + 1].y - waypoints[i].y) * t
      };
    }
    target -= segs[i];
  }
  return waypoints[waypoints.length - 1];
}

function wrapText(text, maxCharsPerLine) {
  if (!text) return [''];
  const result = [];
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += maxCharsPerLine) {
    result.push(chars.slice(i, i + maxCharsPerLine).join(''));
  }
  return result.slice(0, 3);
}

function truncate(s, n) {
  if (!s) return '';
  if (s.length <= n) return s;
  return s.slice(0, n - 1) + '…';
}

function getAnchorPoints(el) {
  const { x, y, width, height } = el;
  const cx = x + width / 2;
  const cy = y + height / 2;
  if (el.type === ELEMENT_TYPES.START_EVENT || el.type === ELEMENT_TYPES.END_EVENT) {
    const r = Math.min(width, height) / 2;
    return [
      { x: cx, y: y, dir: 'top' },
      { x: cx, y: y + height, dir: 'bottom' },
      { x: x, y: cy, dir: 'left' },
      { x: x + width, y: cy, dir: 'right' },
      { x: cx, y: cy - r, dir: 'top' },
      { x: cx, y: cy + r, dir: 'bottom' },
      { x: cx - r, y: cy, dir: 'left' },
      { x: cx + r, y: cy, dir: 'right' }
    ];
  }
  return [
    { x: cx, y: y, dir: 'top' },
    { x: cx, y: y + height, dir: 'bottom' },
    { x: x, y: cy, dir: 'left' },
    { x: x + width, y: cy, dir: 'right' }
  ];
}

function findNearestAnchor(pos, anchors) {
  let best = null;
  let bestD = Infinity;
  for (const a of anchors) {
    const d = Math.hypot(a.x - pos.x, a.y - pos.y);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return { point: best, distance: bestD };
}

function computeTempWaypoints(start, end) {
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  if (Math.abs(start.x - end.x) > Math.abs(start.y - end.y)) {
    return [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
  } else {
    return [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
  }
}

function rectIntersect(a, b) {
  return !(a.x > b.x + b.width || a.x + a.width < b.x ||
    a.y > b.y + b.height || a.y + a.height < b.y);
}
