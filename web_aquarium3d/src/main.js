import './style.css';
import { AquariumScene } from './aquarium/AquariumScene.js';
import { BACKGROUND_PRESETS } from './aquarium/Backgrounds.js';
import { BETTA_PALETTES, FISH_SPECIES } from './aquarium/FishFactory.js';

const root = document.getElementById('aquarium-root');
const aquarium = new AquariumScene(root);

// 默认状态：赛博极黑 + 仅勾选半月斗鱼，待斗鱼加载完成后隐藏首屏 Loading
const state = {
  background: 'darkVoid',
  species: ['betta'],
  bettaPalette: 'royalBlue',
  density: 'medium',
};

const loaderEl = document.getElementById('aquarium-loader');
const loadingSpecies = new Set();
let initialReady = false;

aquarium.setLoadingListener(({ speciesId, status }) => {
  if (status === 'start') {
    loadingSpecies.add(speciesId);
  } else {
    loadingSpecies.delete(speciesId);
    if (!initialReady && speciesId === 'betta') {
      initialReady = true;
      loaderEl?.classList.add('fade-out');
    }
  }
  renderControls();
});

function applyState() {
  aquarium.setConfig(state);
  renderControls();
}

// 暴露标准桥接 API，方便后续直接打包进 Android WebView 由 Flutter 驱动
window.StillTimeAquarium = {
  setConfig(cfg) {
    if (cfg.background && BACKGROUND_PRESETS[cfg.background]) {
      state.background = cfg.background;
    }
    if (Array.isArray(cfg.species) && cfg.species.length > 0) {
      state.species = cfg.species;
    }
    if (cfg.bettaPalette && BETTA_PALETTES[cfg.bettaPalette]) {
      state.bettaPalette = cfg.bettaPalette;
    }
    if (cfg.density) {
      state.density = cfg.density;
    }
    applyState();
  },
  setTilt(x, y = 0) {
    aquarium.setTilt(x, y);
  },
  setPaused(paused) {
    aquarium.setPaused(Boolean(paused));
  },
};

// 面板显示/隐藏逻辑（嵌入 App 模式 ?embed=1 时隐藏前端调试面板）
const params = new URLSearchParams(window.location.search);
const isEmbed = params.get('embed') === '1';
const panel = document.getElementById('control-panel');
const toggleBtn = document.getElementById('panel-toggle');
const closeBtn = document.getElementById('panel-close');

if (isEmbed) {
  panel.style.display = 'none';
  toggleBtn.style.display = 'none';
} else {
  toggleBtn.style.display = 'none';
  closeBtn.addEventListener('click', () => {
    panel.classList.add('hidden');
    toggleBtn.style.display = 'block';
  });
  toggleBtn.addEventListener('click', () => {
    panel.classList.remove('hidden');
    toggleBtn.style.display = 'none';
  });
}

const bgWrap = document.getElementById('bg-options');
const fishWrap = document.getElementById('fish-options');
const bettaPaletteSection = document.getElementById('betta-palette-section');
const bettaPaletteWrap = document.getElementById('betta-palette-options');
const densityWrap = document.getElementById('density-options');

function renderControls() {
  if (isEmbed) return;

  // 1. 背景造景卡片
  bgWrap.innerHTML = '';
  for (const preset of Object.values(BACKGROUND_PRESETS)) {
    const btn = document.createElement('button');
    btn.className = `bg-card ${state.background === preset.id ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="bg-card-name">${preset.name}</div>
      <div class="bg-card-desc">${preset.desc}</div>
    `;
    btn.addEventListener('click', () => {
      state.background = preset.id;
      applyState();
    });
    bgWrap.appendChild(btn);
  }

  // 2. 鱼种多选列表（至少保留 1 种；模型下载加载中在勾选框位置显示旋转 Loading）
  fishWrap.innerHTML = '';
  for (const spec of Object.values(FISH_SPECIES)) {
    const checked = state.species.includes(spec.id);
    const isLoading = loadingSpecies.has(spec.id);
    const item = document.createElement('div');
    item.className = `fish-item ${checked ? 'active' : ''}`;
    item.innerHTML = `
      <div class="fish-meta-name">${spec.name}</div>
      <div class="check-dot ${isLoading ? 'loading' : ''}">${isLoading ? '' : '✓'}</div>
    `;
    item.addEventListener('click', () => {
      if (checked) {
        if (state.species.length <= 1) return; // 至少保留 1 种鱼
        state.species = state.species.filter((id) => id !== spec.id);
      } else {
        state.species = [...state.species, spec.id];
      }
      applyState();
    });
    fishWrap.appendChild(item);
  }

  // 3. 半月斗鱼品种配色选择（当勾选半月斗鱼时展示）
  const hasBetta = state.species.includes('betta');
  bettaPaletteSection.style.display = hasBetta ? '' : 'none';
  bettaPaletteWrap.innerHTML = '';
  for (const pal of Object.values(BETTA_PALETTES)) {
    const active = state.bettaPalette === pal.id;
    const btn = document.createElement('button');
    btn.className = `bg-card palette-card ${active ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="palette-head">
        <span class="palette-swatch" style="background: ${pal.swatch}"></span>
        <span class="bg-card-name">${pal.name}</span>
      </div>
      <div class="bg-card-desc">${pal.desc}</div>
    `;
    btn.addEventListener('click', () => {
      state.bettaPalette = pal.id;
      applyState();
    });
    bettaPaletteWrap.appendChild(btn);
  }

  // 4. 密度档位
  densityWrap.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.density === state.density);
  });
}

densityWrap.querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.density = btn.dataset.density;
    applyState();
  });
});

// 初始化渲染
applyState();
