const CONFIG = {
  titilerUrl: "http://localhost:8000",
  cogUrl: "file:///data/BTLXLA_cog.tif",
  variCogUrl: "file:///analysis/BTLXLA_VARI_cog.tif",
  detectionGeoJSON: "http://localhost:5500/data/yolo/predictions/yolo_obb.geojson",
  defaultCenter: [21.0, 105.8],
  defaultZoom: 16
};

const CLASS_STYLES = {
  vehicle: { color: "#ffb020", fillColor: "#ffb020", label: "Phương tiện" },
  building: { color: "#e34b59", fillColor: "#e34b59", label: "Công trình" }
};

const map = L.map("map", {
  center: CONFIG.defaultCenter,
  zoom: CONFIG.defaultZoom,
  zoomControl: false
});
L.control.zoom({ position: "topleft" }).addTo(map);

const statusText = document.getElementById("connectionStatus");
const statusDot = document.querySelector(".live-dot");

function setStatus(message, state = "") {
  statusText.textContent = message;
  statusDot.className = "live-dot" + (state ? " " + state : "");
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function togglePanel(panel, button, forceOpen = null) {
  if (!panel) return;
  const isOpen = !panel.classList.contains("is-collapsed");
  const nextOpen = forceOpen !== null ? forceOpen : !isOpen;

  if (nextOpen) {
    panel.classList.remove("is-collapsed", "is-closing", "is-open");
    void panel.offsetWidth;
    panel.classList.add("is-open");
    button?.classList.add("active");
    button?.setAttribute("aria-expanded", "true");
    return;
  }

  panel.classList.remove("is-open", "is-closing");
  panel.classList.add("is-collapsed");
  button?.classList.remove("active");
  button?.setAttribute("aria-expanded", "false");
}

function closeAllDrawers(exceptPanelId = null) {
  const drawers = [
    { panelId: "layerDrawer", buttonId: "toggleLayerDrawer" },
    { panelId: "regionDrawer", buttonId: "toggleRegionDrawer" },
    { panelId: "yoloDrawer", buttonId: "toggleYoloDrawer" }
  ];
  drawers.forEach(({ panelId, buttonId }) => {
    if (panelId === exceptPanelId) return;
    const panel = document.getElementById(panelId);
    if (panel && !panel.classList.contains("is-collapsed")) {
      togglePanel(panel, document.getElementById(buttonId), false);
    }
  });
}

function setWidgetVisible(element, visible) {
  if (!element) return;
  element.classList.toggle("is-hidden-widget", !visible);
}

const drawnItems = new L.FeatureGroup().addTo(map);
let currentAreaTotal = 0;

map.pm.addControls({
  position: "topleft",
  drawMarker: false,
  drawCircle: false,
  drawCircleMarker: false,
  drawPolyline: false,
  drawRectangle: true,
  drawPolygon: true,
  editMode: true,
  dragMode: false,
  cutPolygon: false,
  removalMode: true,
  rotateMode: false
});

function calculatePolygonArea(latlngs) {
  const radius = 6378137;
  let area = 0;
  for (let i = 0; i < latlngs.length; i++) {
    const p1 = latlngs[i];
    const p2 = latlngs[(i + 1) % latlngs.length];
    const lat1 = p1.lat * Math.PI / 180;
    const lat2 = p2.lat * Math.PI / 180;
    const lon1 = p1.lng * Math.PI / 180;
    const lon2 = p2.lng * Math.PI / 180;
    area += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
  }
  return Math.abs(area * radius * radius / 2);
}

function renderAreaBody() {
  const body = document.getElementById("areaResultBody");
  if (!body) return;
  if (drawnItems.getLayers().length === 0 && currentAreaTotal === 0) {
    body.innerHTML = "<div>Vẽ một vùng trên bản đồ để bắt đầu</div>";
    return;
  }
  body.innerHTML = `
    <div>${currentAreaTotal.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} m²</div>
    <div>${(currentAreaTotal / 10000).toLocaleString("vi-VN", { maximumFractionDigits: 4 })} ha</div>
  `;
}

function updateAreaDisplay(showBox = true) {
  let totalArea = 0;
  drawnItems.eachLayer(layer => {
    if (layer instanceof L.Polygon) {
      const latlngs = layer.getLatLngs()[0];
      if (latlngs && latlngs.length >= 3) totalArea += calculatePolygonArea(latlngs);
    }
  });
  currentAreaTotal = totalArea;
  renderAreaBody();
  if (showBox) setWidgetVisible(document.getElementById("areaResult"), true);
}

const areaControl = L.control({ position: "bottomleft" });
areaControl.onAdd = () => {
  const div = L.DomUtil.create("div", "area-result-box is-hidden-widget");
  div.id = "areaResult";
  div.innerHTML = `
    <div class="area-box-header">
      <strong>Kết quả đo diện tích</strong>
      <button id="hideAreaResult" class="area-hide-btn" type="button" title="Ẩn ô đo diện tích" aria-label="Ẩn ô đo diện tích">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
    </div>
    <div id="areaResultBody"><div>Vẽ một vùng trên bản đồ để bắt đầu</div></div>
  `;
  L.DomEvent.disableClickPropagation(div);
  L.DomEvent.disableScrollPropagation(div);
  return div;
};
areaControl.addTo(map);

map.on("pm:drawstart", () => updateAreaDisplay(true));
map.on("pm:create", event => {
  drawnItems.addLayer(event.layer);
  event.layer.on("pm:edit", () => updateAreaDisplay(true));
  updateAreaDisplay(true);
});
map.on("pm:edit", () => updateAreaDisplay(true));
map.on("pm:remove", () => updateAreaDisplay(drawnItems.getLayers().length > 0));

function makeCogTileUrl(cogUrl, extra = "") {
  return `${CONFIG.titilerUrl}/cog/tiles/WebMercatorQuad/{z}/{x}/{y}?url=${encodeURIComponent(cogUrl)}${extra}`;
}

const osmLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: "&copy; OpenStreetMap contributors",
  maxZoom: 19
}).addTo(map);

const orthophotoLayer = L.tileLayer(makeCogTileUrl(CONFIG.cogUrl), {
  attribution: "Drone Orthophoto - WebODM",
  opacity: 0.85,
  maxZoom: 23,
  tileSize: 256
}).addTo(map);

const variLayer = L.tileLayer(
  makeCogTileUrl(CONFIG.variCogUrl, "&rescale=-0.040179,0.411765&colormap_name=rdylgn"),
  { attribution: "VARI - Drone Analysis", opacity: 0.7, maxZoom: 23, tileSize: 256 }
);

let detectionLayer = null;
let detectionCounts = { vehicle: 0, building: 0 };
let detectionTotal = 0;
let yoloDisplayMode = "hover";
const yoloLabelLayer = L.layerGroup();

const layerDockControl = L.control({ position: "bottomleft" });
layerDockControl.onAdd = () => {
  const dock = L.DomUtil.create("div", "layer-switcher-dock");
  dock.id = "layerSwitcherDock";
  dock.innerHTML = `
    <button id="toggleLayerDrawer" class="icon-trigger layer-main-trigger" type="button" title="Bật/tắt lớp bản đồ" aria-expanded="false">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
        <polyline points="2 17 12 22 22 17"></polyline>
        <polyline points="2 12 12 17 22 12"></polyline>
      </svg>
    </button>
    <div id="layerDrawer" class="layer-drawer-horizontal is-collapsed">
      <button class="layer-tile active" type="button" data-layer-key="osm" title="OpenStreetMap">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
          <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon>
          <line x1="8" y1="2" x2="8" y2="18"></line>
          <line x1="16" y1="6" x2="16" y2="22"></line>
        </svg>
        <span>OSM</span>
      </button>
      <button class="layer-tile active" type="button" data-layer-key="ortho" title="Ảnh Drone Orthophoto">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2"></rect>
          <circle cx="8.5" cy="9.5" r="1.5"></circle>
          <polyline points="21 15 16 10 5 21"></polyline>
        </svg>
        <span>Orthophoto</span>
      </button>
      <button class="layer-tile" type="button" data-layer-key="vari" title="Chỉ số VARI">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
          <path d="M12 8v8"></path>
          <path d="M9 11l3-3 3 3"></path>
        </svg>
        <span>VARI</span>
      </button>
      <button id="layerTileYolo" class="layer-tile is-hidden-widget" type="button" data-layer-key="yolo" title="Nhận diện YOLO">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3"></rect>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        <span>YOLO</span>
      </button>
    </div>
  `;
  L.DomEvent.disableClickPropagation(dock);
  L.DomEvent.disableScrollPropagation(dock);
  return dock;
};
layerDockControl.addTo(map);

function getLayerByKey(key) {
  if (key === "osm") return osmLayer;
  if (key === "ortho") return orthophotoLayer;
  if (key === "vari") return variLayer;
  if (key === "yolo") return detectionLayer;
  return null;
}

function syncLayerButtonsState() {
  document.querySelectorAll(".layer-tile").forEach(btn => {
    const layer = getLayerByKey(btn.dataset.layerKey);
    btn.classList.toggle("active", Boolean(layer && map.hasLayer(layer)));
  });
}

const topRightDockControl = L.control({ position: "topright" });
topRightDockControl.onAdd = () => {
  const dock = L.DomUtil.create("div", "top-right-dock");
  dock.id = "topRightDock";
  dock.innerHTML = `
    <div class="top-right-buttons">
      <div id="yoloControlAnchor" class="is-hidden-widget">
        <button id="toggleYoloDrawer" class="icon-trigger yolo-trigger" type="button" title="Thông tin nhận diện YOLO" aria-expanded="false">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="3"></rect>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
          <span>YOLO</span>
        </button>
      </div>
      <button id="toggleRegionDrawer" class="icon-trigger" type="button" title="Quản lý vùng" aria-expanded="false">
        <span class="hamburger-lines" aria-hidden="true"><span></span><span></span><span></span></span>
      </button>
    </div>

    <div id="yoloDrawer" class="collapsible-panel is-collapsed">
      <div class="panel-heading">
        <div>
          <strong>Thông tin nhận diện YOLO</strong>
          <small>Chế độ hiển thị nhãn đối tượng</small>
        </div>
        <button id="closeYoloDrawer" class="icon-button" type="button" aria-label="Đóng">×</button>
      </div>
      <div class="yolo-mode-grid" role="group" aria-label="Chế độ thông tin YOLO">
        <button class="yolo-mode-btn active" type="button" data-yolo-mode="hover" title="Hiện khi rê chuột" aria-label="Hiện khi rê chuột">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"></path>
            <path d="M13 13l6 6"></path>
          </svg>
        </button>
        <button class="yolo-mode-btn" type="button" data-yolo-mode="all" title="Hiện tất cả nhãn" aria-label="Hiện tất cả nhãn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
        </button>
        <button class="yolo-mode-btn" type="button" data-yolo-mode="off" title="Ẩn thông tin" aria-label="Ẩn thông tin">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
            <line x1="1" y1="1" x2="23" y2="23"></line>
          </svg>
        </button>
      </div>
    </div>

    <div id="regionDrawer" class="collapsible-panel is-collapsed">
      <div class="panel-heading">
        <div>
          <strong>Quản lý vùng</strong>
          <small>Nhập, xuất và xóa vùng phân tích</small>
        </div>
        <button id="closeRegionDrawer" class="icon-button" type="button" aria-label="Đóng">×</button>
      </div>
      <button id="exportGeoJSON" class="panel-action" type="button">Xuất GeoJSON</button>
      <label for="importGeoJSON" class="panel-action secondary">Nhập GeoJSON</label>
      <input type="file" id="importGeoJSON" accept=".geojson,.json" hidden>
      <button id="clearDrawings" class="panel-action danger" type="button">Xóa tất cả vùng</button>
    </div>
  `;
  L.DomEvent.disableClickPropagation(dock);
  L.DomEvent.disableScrollPropagation(dock);
  return dock;
};
topRightDockControl.addTo(map);

const variLegend = L.control({ position: "bottomright" });
variLegend.onAdd = () => {
  const div = L.DomUtil.create("div", "vari-legend is-hidden-widget");
  div.id = "variLegendBox";
  div.innerHTML = `
    <strong>Chỉ số VARI</strong>
    <div class="legend-gradient"></div>
    <div class="legend-scale"><span>-0.0402</span><span>0.4118</span></div>
    <div style="font-size:10px;color:#68798a;margin-top:6px">Đỏ: thấp · Xanh: cao</div>
  `;
  L.DomEvent.disableClickPropagation(div);
  return div;
};
variLegend.addTo(map);

const bottomRightDockControl = L.control({ position: "bottomright" });
bottomRightDockControl.onAdd = () => {
  const dock = L.DomUtil.create("div", "bottom-right-dock");
  dock.innerHTML = `
    <div id="variOpacityBox" class="map-tools is-hidden-widget">
      <div class="vari-slider-header">
        <label for="variOpacitySlider">Độ trong suốt VARI</label>
        <span class="opacity-value" id="variOpacityValue">70%</span>
      </div>
      <input type="range" id="variOpacitySlider" min="0" max="1" step="0.05" value="0.7">
    </div>
    <div id="aiLegendContent" class="ai-legend is-hidden-widget">
      <strong>Thống kê nhận diện YOLO</strong>
      <div>Đang tải dữ liệu...</div>
    </div>
  `;
  L.DomEvent.disableClickPropagation(dock);
  L.DomEvent.disableScrollPropagation(dock);
  return dock;
};
bottomRightDockControl.addTo(map);

function syncLayerWidgets() {
  const variActive = map.hasLayer(variLayer);
  setWidgetVisible(document.getElementById("variOpacityBox"), variActive);
  setWidgetVisible(document.getElementById("variLegendBox"), variActive);

  const yoloActive = Boolean(detectionLayer && map.hasLayer(detectionLayer));
  setWidgetVisible(document.getElementById("yoloControlAnchor"), yoloActive);
  setWidgetVisible(document.getElementById("aiLegendContent"), yoloActive);

  if (!yoloActive) {
    togglePanel(document.getElementById("yoloDrawer"), document.getElementById("toggleYoloDrawer"), false);
  }

  syncLayerButtonsState();
  updateYoloLabels();
}

const yoloHoverTooltip = L.tooltip({
  sticky: true,
  direction: "top",
  offset: [0, -10],
  opacity: 0.98,
  className: "yolo-hover-tooltip"
});

function getFeatureClass(feature) {
  const props = feature?.properties || {};
  return props.class_name || props.name || "unknown";
}

function getYoloInfo(feature) {
  const props = feature.properties || {};
  const cls = getFeatureClass(feature);
  const style = CLASS_STYLES[cls] || {};
  const confidence = Number(props.confidence);
  const area = Number(props.area_m2);

  return {
    props,
    label: style.label || cls,
    color: style.color || "#7b61a8",
    confidenceText: Number.isFinite(confidence) ? `${(confidence * 100).toFixed(1)}%` : "Không có dữ liệu",
    areaText: Number.isFinite(area) && area >= 0
      ? `${area.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} m²`
      : "Không có dữ liệu"
  };
}

function createYoloInfoHTML(feature) {
  const info = getYoloInfo(feature);
  const { props } = info;
  return `
    <div class="yolo-info-card">
      <strong style="color:${info.color}">${escapeHTML(info.label)}</strong>
      <div><span>Độ tin cậy:</span> <b>${info.confidenceText}</b></div>
      <div><span>Mã đối tượng:</span> ${escapeHTML(props.id || "—")}</div>
      <div><span>Diện tích:</span> ${info.areaText}</div>
      <div><span>Tile:</span> ${escapeHTML(props.tile_name || "—")}</div>
    </div>
  `;
}

function updateYoloLabels() {
  yoloLabelLayer.clearLayers();
  if (yoloDisplayMode !== "all" || !detectionLayer || !map.hasLayer(detectionLayer)) {
    if (map.hasLayer(yoloLabelLayer)) map.removeLayer(yoloLabelLayer);
    return;
  }

  detectionLayer.eachLayer(layer => {
    const info = getYoloInfo(layer.feature);
    const lon = Number(info.props.center_lon);
    const lat = Number(info.props.center_lat);
    const center = Number.isFinite(lon) && Number.isFinite(lat)
      ? L.latLng(lat, lon)
      : layer.getBounds().getCenter();

    const icon = L.divIcon({
      className: "yolo-label-icon",
      iconSize: null,
      iconAnchor: [0, 0],
      html: `
        <div class="yolo-map-label" style="--yolo-color:${info.color}">
          <strong>${escapeHTML(info.label)}</strong>
          <span>${info.confidenceText}</span>
          <small>${escapeHTML(info.props.id || "")}</small>
          <small>${info.areaText}</small>
        </div>
      `
    });

    yoloLabelLayer.addLayer(L.marker(center, { icon, interactive: false, keyboard: false, zIndexOffset: 1000 }));
  });

  if (!map.hasLayer(yoloLabelLayer)) yoloLabelLayer.addTo(map);
}

function setYoloDisplayMode(mode) {
  yoloDisplayMode = mode;
  map.closeTooltip(yoloHoverTooltip);
  updateYoloLabels();
  document.querySelectorAll(".yolo-mode-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.yoloMode === mode);
  });
}

function updateDetectionLegend() {
  const content = document.getElementById("aiLegendContent");
  if (!content) return;

  const rows = Object.entries(CLASS_STYLES).map(([key, style]) => `
    <div class="ai-legend-row">
      <span class="ai-swatch" style="background:${style.color}"></span>
      <span>${escapeHTML(style.label)}</span>
      <span class="ai-count">${(detectionCounts[key] || 0).toLocaleString("vi-VN")}</span>
    </div>
  `).join("");

  content.innerHTML = `
    <strong>Thống kê nhận diện YOLO</strong>
    ${rows}
    <div class="ai-legend-row yolo-total-row">
      <b>Tổng đối tượng</b>
      <b class="ai-count">${detectionTotal.toLocaleString("vi-VN")}</b>
    </div>
  `;
}

async function loadDetectionGeoJSON() {
  try {
    const response = await fetch(CONFIG.detectionGeoJSON);
    if (!response.ok) throw new Error(`HTTP ${response.status} - ${response.url}`);
    const geojson = await response.json();

    detectionCounts = { vehicle: 0, building: 0 };
    detectionTotal = 0;

    detectionLayer = L.geoJSON(geojson, {
  pmIgnore: true,
  style: () => ({
    color: "#000000",
    weight: 12,
    opacity: 0,
    fillColor: "#000000",
    fillOpacity: 0,
    interactive: true
  }),
  onEachFeature: (feature, layer) => {
    layer.options.pmIgnore = true;
    const infoHTML = createYoloInfoHTML(feature);
    layer.on("mouseover", event => {
      if (yoloDisplayMode !== "hover") return;
      yoloHoverTooltip.setContent(infoHTML).setLatLng(event.latlng).addTo(map);
    });
    layer.on("mousemove", event => {
      if (yoloDisplayMode === "hover" && map.hasLayer(yoloHoverTooltip)) {
        yoloHoverTooltip.setLatLng(event.latlng);
      }
    });
    layer.on("mouseout", () => {
      if (yoloDisplayMode === "hover") map.closeTooltip(yoloHoverTooltip);
    });
  }
});

    detectionLayer.eachLayer(layer => {
      detectionTotal++;
      const cls = getFeatureClass(layer.feature);
      if (Object.prototype.hasOwnProperty.call(detectionCounts, cls)) detectionCounts[cls]++;
    });

    setWidgetVisible(document.getElementById("layerTileYolo"), true);
    detectionLayer.addTo(map);
    updateDetectionLegend();
    setYoloDisplayMode("hover");
    syncLayerWidgets();
  } catch (error) {
    console.error(error);
    setStatus("Không tải được dữ liệu nhận diện YOLO", "error");
    const legend = document.getElementById("aiLegendContent");
    if (legend) legend.innerHTML = "<strong>Thống kê nhận diện YOLO</strong><div>Chưa tải được dữ liệu nhận diện</div>";
  }
}

async function fitMapToOrthophoto() {
  const tileJsonUrl = `${CONFIG.titilerUrl}/cog/WebMercatorQuad/tilejson.json?url=${encodeURIComponent(CONFIG.cogUrl)}`;
  try {
    const response = await fetch(tileJsonUrl);
    if (!response.ok) throw new Error(`TileJSON HTTP ${response.status}`);
    const data = await response.json();
    if (data.bounds && data.bounds.length === 4) {
      map.fitBounds([[data.bounds[1], data.bounds[0]], [data.bounds[3], data.bounds[2]]]);
      setStatus("Bản đồ đã sẵn sàng", "ok");
    } else {
      setStatus("Bản đồ đã khởi tạo", "ok");
    }
  } catch (error) {
    console.error(error);
    setStatus("Chưa kết nối được TiTiler", "error");
  }
}

const resetControl = L.control({ position: "topleft" });
resetControl.onAdd = () => {
  const button = L.DomUtil.create("button", "reset-map-button");
  button.type = "button";
  button.title = "Về ảnh Drone";
  button.setAttribute("aria-label", "Về ảnh Drone");
  button.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <circle cx="12" cy="12" r="7"></circle>
      <circle cx="12" cy="12" r="2"></circle>
      <line x1="12" y1="2" x2="12" y2="5"></line>
      <line x1="12" y1="19" x2="12" y2="22"></line>
      <line x1="2" y1="12" x2="5" y2="12"></line>
      <line x1="19" y1="12" x2="22" y2="12"></line>
    </svg>
  `;
  L.DomEvent.disableClickPropagation(button);
  L.DomEvent.on(button, "click", fitMapToOrthophoto);
  return button;
};
resetControl.addTo(map);

map.on("overlayadd", event => {
  if (event.layer === detectionLayer) map.closeTooltip(yoloHoverTooltip);
  syncLayerWidgets();
});

map.on("overlayremove", event => {
  if (event.layer === detectionLayer) map.closeTooltip(yoloHoverTooltip);
  syncLayerWidgets();
});

map.on("mousedown", () => closeAllDrawers());

document.addEventListener("pointerdown", event => {
  const target = event.target;
  if (
    !target.closest("#layerSwitcherDock") &&
    !target.closest("#topRightDock")
  ) {
    closeAllDrawers();
  }
});

document.addEventListener("input", event => {
  if (event.target.id === "variOpacitySlider") {
    const value = Number(event.target.value);
    variLayer.setOpacity(value);
    const output = document.getElementById("variOpacityValue");
    if (output) output.textContent = `${Math.round(value * 100)}%`;
  }
});

document.addEventListener("change", event => {
  if (event.target.id === "importGeoJSON") {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const imported = L.geoJSON(JSON.parse(e.target.result), {
          style: { color: "#f08a24", weight: 2, fillOpacity: 0.2 }
        });
        imported.eachLayer(layer => {
          drawnItems.addLayer(layer);
          if (layer instanceof L.Polygon) layer.on("pm:edit", () => updateAreaDisplay(true));
        });
        updateAreaDisplay(true);
        alert("Đã nhập GeoJSON thành công!");
      } catch (err) {
        console.error(err);
        alert("File GeoJSON không hợp lệ hoặc không đọc được!");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }
});

document.addEventListener("click", event => {
  const target = event.target;

  if (target.closest("#hideAreaResult")) {
    setWidgetVisible(document.getElementById("areaResult"), false);
    return;
  }

  if (target.closest("#toggleLayerDrawer")) {
    const btn = document.getElementById("toggleLayerDrawer");
    const panel = document.getElementById("layerDrawer");
    const next = panel?.classList.contains("is-collapsed");
    closeAllDrawers("layerDrawer");
    togglePanel(panel, btn, next);
    return;
  }

  const layerTile = target.closest(".layer-tile");
  if (layerTile) {
    const layer = getLayerByKey(layerTile.dataset.layerKey);
    if (!layer) return;
    if (map.hasLayer(layer)) {
      map.removeLayer(layer);
    } else {
      layer.addTo(map);
    }
    syncLayerWidgets();
    return;
  }

  const yoloModeBtn = target.closest(".yolo-mode-btn");
  if (yoloModeBtn) {
    setYoloDisplayMode(yoloModeBtn.dataset.yoloMode);
    return;
  }

  if (target.closest("#toggleRegionDrawer")) {
    const btn = document.getElementById("toggleRegionDrawer");
    const panel = document.getElementById("regionDrawer");
    const next = panel?.classList.contains("is-collapsed");
    closeAllDrawers("regionDrawer");
    togglePanel(panel, btn, next);
    return;
  }

  if (target.closest("#closeRegionDrawer")) {
    togglePanel(document.getElementById("regionDrawer"), document.getElementById("toggleRegionDrawer"), false);
    return;
  }

  if (target.closest("#toggleYoloDrawer")) {
    const btn = document.getElementById("toggleYoloDrawer");
    const panel = document.getElementById("yoloDrawer");
    const next = panel?.classList.contains("is-collapsed");
    closeAllDrawers("yoloDrawer");
    togglePanel(panel, btn, next);
    return;
  }

  if (target.closest("#closeYoloDrawer")) {
    togglePanel(document.getElementById("yoloDrawer"), document.getElementById("toggleYoloDrawer"), false);
    return;
  }

  if (target.closest("#exportGeoJSON")) {
    if (drawnItems.getLayers().length === 0) {
      alert("Chưa có vùng nào được vẽ!");
      return;
    }
    const blob = new Blob([JSON.stringify(drawnItems.toGeoJSON(), null, 2)], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "vung_phan_tich.geojson";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  if (target.closest("#clearDrawings")) {
    if (drawnItems.getLayers().length === 0) {
      alert("Không có vùng nào để xóa!");
      return;
    }
    if (confirm("Bạn có chắc muốn xóa toàn bộ vùng đã vẽ?")) {
      drawnItems.clearLayers();
      updateAreaDisplay(false);
      setWidgetVisible(document.getElementById("areaResult"), false);
    }
  }
});

orthophotoLayer.on("tileerror", error => console.error(error));
variLayer.on("tileerror", error => console.error(error));

syncLayerWidgets();
loadDetectionGeoJSON();
fitMapToOrthophoto();