const assets = '/immersive/flow/';
const icon = (name, className = '') => `<img class="${className}" src="${assets}${name}.svg" alt="" draggable="false">`;
const photo = (name, className = '') => `<img class="${className}" src="${assets}${name}.png" alt="" draggable="false">`;

const tabLoadingGraphic = `<img class="demo-loading-tab-webp" src="${assets}loading-tab.webp" alt="" draggable="false">`;
const centerLoadingGraphic = `<img class="demo-center-loading-img" src="${assets}loading-center.webp" alt="" draggable="false">`;

const tabs = [
  ['photo', '实拍图', 'tab-photo'],
  ['xray', 'X-ray', 'tab-xray'],
  ['model', '3D外观', 'tab-model'],
];

export const demoScreens = `
  <section class="demo-detail" aria-label="商品详情">
    ${photo('screen-detail', 'demo-screenshot')}
    <div class="demo-hero-3d" aria-hidden="true">
      ${photo('hero-3d', 'demo-hero-img')}
    </div>
    <div class="demo-hero-photo">
      ${photo('hero-photo', 'demo-hero-img')}
      <button type="button" class="demo-hero-photo-hit" aria-label="放大查看实拍图"></button>
    </div>
    <button type="button" class="demo-hit demo-detail-back" aria-label="返回工作台"></button>
    <div class="demo-detail-actions" role="group" aria-label="查看商品外观">
      <span class="demo-hero-pill" aria-hidden="true"></span>
      <button type="button" class="demo-action-btn" data-hero-action="photo" aria-pressed="true">实拍1/10</button>
      <span class="demo-action-sep sep-1" aria-hidden="true">${icon('hero-sep')}</span>
      <button type="button" class="demo-action-btn" data-hero-action="detail-photo">细节</button>
      <span class="demo-action-sep sep-2" aria-hidden="true">${icon('hero-sep')}</span>
      <button type="button" class="demo-action-btn" data-hero-action="xray">X-Ray透视</button>
      <span class="demo-action-sep sep-3" aria-hidden="true">${icon('hero-sep')}</span>
      <button type="button" class="demo-action-btn demo-action-model" data-hero-action="model" aria-pressed="false">
        <span class="demo-action-3d-icon" aria-hidden="true">
          ${icon('hero-3d-inactive', 'hero-3d-icon-inactive')}
          ${icon('hero-3d-active', 'hero-3d-icon-active')}
        </span>
        <span class="demo-action-model-label">3D外观</span>
      </button>
    </div>
    <div class="demo-guide" role="dialog" aria-label="3D外观新手引导">
      <span class="demo-guide-arrow" aria-hidden="true">${icon('guide-arrow')}</span>
      <div class="demo-guide-card">
        <span class="demo-guide-highlight" aria-hidden="true">${icon('guide-highlight')}</span>
        <button type="button" class="demo-guide-trigger">在 3D 外观转动手机，从不同角度细看机身</button>
        <button type="button" class="demo-guide-close" aria-label="关闭引导">
          ${icon('guide-close-bg', 'guide-close-bg')}
          ${icon('guide-close-x1', 'guide-close-x1')}
          ${icon('guide-close-x2', 'guide-close-x2')}
        </button>
      </div>
    </div>
  </section>
  <div class="demo-status" aria-hidden="true"><span>9:41</span>${icon('status')}</div>
  <div class="demo-veil" aria-hidden="true"></div>
  <div class="demo-renderer"></div>
  <div class="demo-bottom-scrim" aria-hidden="true"></div>
  <div class="demo-black" aria-hidden="true"></div>
  <div class="demo-model" role="button" tabindex="0" aria-label="旋转手机，点击或双指放大进入全屏" aria-expanded="false"></div>
  <section class="demo-media demo-photos" aria-label="实拍与细节" inert>
    ${photo('screen-photo', 'demo-screenshot demo-photo-overview')}
    ${photo('screen-detail-photo', 'demo-screenshot demo-photo-detail')}
    <button type="button" class="demo-hit demo-subtab-overview" data-photo-subtab="overview" aria-label="查看概括实拍图"></button>
    <button type="button" class="demo-hit demo-subtab-detail" data-photo-subtab="detail" aria-label="查看细节瑕疵图"></button>
  </section>
  <section class="demo-media demo-xray" aria-label="X-Ray透视" inert>
    ${photo('screen-xray', 'demo-screenshot')}
    <button type="button" class="demo-hit demo-xray-link" aria-label="查看外观实拍图"></button>
  </section>
  <div class="demo-center-loading" role="status" aria-live="polite" aria-label="加载 3D 外观中" hidden>
    ${centerLoadingGraphic}
  </div>
  <div class="demo-controls" inert>
    <div class="demo-tabs" role="group" aria-label="沉浸页切换">
      <span class="demo-tabs-pill" aria-hidden="true"></span>
      ${tabs.map(([key, label, image]) => `<button type="button" data-tab="${key}" aria-pressed="${key === 'model'}">
        <span class="demo-tab-icon">
          ${icon(image, 'demo-tab-static-icon')}
          ${key === 'model' ? tabLoadingGraphic : ''}
        </span>
        <span class="demo-tab-label">${label}</span>
      </button>`).join('')}
    </div>
    <button type="button" class="demo-collapse" aria-label="退出沉浸页，返回商品详情">
      <span class="demo-tab-icon">${icon('exit', 'demo-exit-icon')}</span>
      <span class="demo-tab-label">退出</span>
    </button>
  </div>
  <div class="demo-info-scrim" aria-hidden="true"></div>
  <div class="demo-info">
    <button type="button" class="demo-disclaimer" aria-expanded="false" aria-controls="demo-about">
      <span>3D效果仅供参考，实际瑕疵以实拍图为准</span><span class="demo-info-icon" aria-hidden="true">${icon('info-ring')}${icon('info-mark')}</span>
    </button>
    <div class="demo-about-clip">
      <section id="demo-about" class="demo-about" role="dialog" aria-modal="true" aria-labelledby="demo-about-title" inert>
        <h2 id="demo-about-title">关于 3D 看外观</h2>
        <button type="button" class="demo-about-close" aria-label="关闭说明">${icon('close')}</button>
        <p>由本台实拍照片结合机型模型生成，支持旋转、放大查看外观。</p>
        <ul>
          <li>${icon('bullet')}颜色、光泽及局部明暗可能与实拍有差异。</li>
          <li>${icon('bullet')}划痕、磕碰可能不明显，<br>凹陷的深浅与形状无法准确还原。</li>
          <li>${icon('bullet')}镜头、边框可能出现接缝或重影，<br>不一定是实物瑕疵。</li>
        </ul>
        <p>实际瑕疵请以实拍图和细节图为准</p>
        <button type="button" class="demo-about-photo">查看实拍与细节${icon('arrow')}</button>
      </section>
    </div>
  </div>`;
