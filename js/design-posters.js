// 设计海报：参考 Anyway.Fonts 的 4:5 海报思路，每张由 SVG 图形 + 当前字体真实渲染组成
// 所有尺寸使用 cqw 容器单位，在详情卡片与放大弹窗中自动等比缩放

const txt = (value, cls = '', tag = 'span') => `<${tag} class="dp-copy ${cls}">${String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]))}</${tag}>`;

const svgText = (value, cls = '', attrs = '') =>
  `<text class="dp-copy ${cls}" ${attrs}>${String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]))}</text>`;

export const DESIGN_POSTERS = [
  {
    id: 'orbit',
    title: '静静环行',
    text: '静静环行 每个字都有自己的轨道 04:32 ORBITAL TIME',
    render: () => `
      <div class="dp dp-orbit">
        <svg class="dp-svg" viewBox="0 0 400 500" aria-hidden="true">
          <g fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1.1">
            <ellipse cx="200" cy="250" rx="164" ry="82" transform="rotate(-34 200 250)"/>
            <ellipse cx="200" cy="250" rx="164" ry="82" transform="rotate(34 200 250)"/>
            <ellipse cx="200" cy="250" rx="68" ry="178" stroke-opacity=".3"/>
            <circle cx="78" cy="142" r="9" fill="currentColor" stroke="none"/>
            <circle cx="326" cy="352" r="4" fill="currentColor" stroke="none"/>
          </g>
        </svg>
        <div class="dp-orbit-clock">${txt('04:32', 'dp-mono')}${txt('ORBITAL TIME', 'dp-label')}</div>
        <div class="dp-orbit-title">${txt('静静', 'dp-xl')}${txt('环行', 'dp-xl')}</div>
        ${txt('每个字都有自己的轨道', 'dp-note', 'p')}
      </div>`,
  },
  {
    id: 'echo',
    title: '回声',
    text: 'ECHO STUDY 文字的余音 回声 三秒之后，声音归来',
    render: () => `
      <div class="dp dp-echo">
        <div class="dp-echo-head">${txt('ECHO STUDY', 'dp-label')}${txt('文字的余音', 'dp-label')}</div>
        <div class="dp-echo-scene" aria-hidden="true">
          ${Array.from({ length: 8 }, (_, i) => `<div class="dp-echo-layer" style="--d:${8 - i}">${txt('回声', 'dp-echo-word')}</div>`).join('')}
        </div>
        <div class="dp-echo-foot">${txt('回声', 'dp-echo-main')}${txt('三秒之后，声音归来', 'dp-note')}</div>
      </div>`,
  },
  {
    id: 'ripple',
    title: '初照',
    text: 'sunrise 初照 第一束光，落在水面上 05:48 FIRST LIGHT',
    render: () => {
      const id = 'dp-ripple-' + Math.random().toString(36).slice(2, 8);
      const word = svgText('初照', '', 'x="200" y="252" text-anchor="middle"');
      return `
        <div class="dp dp-ripple">
          <div class="dp-ripple-head">${txt('05:48', 'dp-mono')}${txt('sunrise', 'dp-label')}</div>
          <svg class="dp-svg" viewBox="0 0 400 500" aria-hidden="true">
            <defs>
              <clipPath id="${id}-sun"><path d="M-175 0A175 175 0 0 1 175 0Z" transform="translate(200 260)"/></clipPath>
              <filter id="${id}-wave" filterUnits="userSpaceOnUse" x="0" y="0" width="400" height="500">
                <feTurbulence type="fractalNoise" baseFrequency=".008 .045" numOctaves="1" seed="7" result="w"/>
                <feDisplacementMap in="SourceGraphic" in2="w" scale="14" xChannelSelector="R" yChannelSelector="G"/>
              </filter>
              <linearGradient id="${id}-fade" gradientUnits="userSpaceOnUse" x1="0" y1="260" x2="0" y2="380">
                <stop stop-color="white"/><stop offset="1" stop-color="black"/>
              </linearGradient>
              <mask id="${id}-mask"><rect x="0" y="260" width="400" height="130" fill="url(#${id}-fade)"/></mask>
            </defs>
            <g class="dp-ripple-main">${word}</g>
            <g class="dp-ripple-highlight" clip-path="url(#${id}-sun)">${word}</g>
            <g class="dp-ripple-lines" filter="url(#${id}-wave)">
              ${[272, 290, 312, 338, 368].map((y, i) => `<path d="M${36 + i * 7} ${y}H${364 - i * 7}" opacity="${0.55 - i * 0.09}"/>`).join('')}
            </g>
            <g class="dp-ripple-reflect" mask="url(#${id}-mask)">
              <g transform="translate(0 458) scale(1 -.72)">${word}</g>
            </g>
          </svg>
          <div class="dp-ripple-foot">${txt('第一束光，落在水面上', 'dp-note', 'p')}${txt('FIRST LIGHT', 'dp-label')}</div>
        </div>`;
    },
  },
  {
    id: 'contour',
    title: '山的等高线',
    text: '字形地貌 TOPOGRAPHY 山 No.014',
    render: () => `
      <div class="dp dp-contour">
        <div class="dp-contour-head">${txt('字形地貌', 'dp-label')}${txt('TOPOGRAPHY', 'dp-label')}</div>
        <svg class="dp-svg" viewBox="0 0 400 500" aria-hidden="true">
          <g transform="translate(200 315)" text-anchor="middle">
            ${Array.from({ length: 10 }, (_, i) => {
              const step = 10 - i;
              return svgText('山', 'dp-contour-ring', `stroke-width="${(1.8 * (step * 0.45 + 0.5)).toFixed(2)}" stroke-opacity="${(0.5 - i * 0.04).toFixed(2)}" transform="translate(0 ${(-step * 3.2).toFixed(1)}) scale(${(1 + step * 0.012).toFixed(3)})"`);
            }).join('')}
            ${svgText('山', 'dp-contour-core')}
          </g>
        </svg>
        <div class="dp-contour-foot">${txt('No.014', 'dp-mono')}</div>
      </div>`,
  },
  {
    id: 'extrude',
    title: '字面之外',
    text: 'TYPE IN SPACE 字面之外 另一个维度 ANOTHER DIMENSION 字',
    render: () => {
      const depth = 52;
      const layers = Array.from({ length: depth }, (_, i) => {
        const d = depth - i;
        return svgText('字', 'dp-extrude-layer',
          `transform="translate(${(d * 0.65).toFixed(1)} ${(-d * 0.35).toFixed(1)})"`);
      }).join('');
      return `
      <div class="dp dp-extrude">
        <div class="dp-extrude-head">${txt('TYPE IN SPACE', 'dp-label')}</div>
        <svg class="dp-svg" viewBox="0 0 400 500" aria-hidden="true">
          <path class="dp-extrude-plinth" d="M70 330 400 250V500H70Z"/>
          <g transform="translate(120 312)">
            ${layers}
            ${svgText('字', 'dp-extrude-face', 'x="0" y="0"')}
          </g>
        </svg>
        <div class="dp-extrude-foot">
          ${txt('字面之外', 'dp-xl')}
          <div class="dp-extrude-foot-r">${txt('另一个维度', 'dp-label')}${txt('ANOTHER DIMENSION', 'dp-label')}</div>
        </div>
      </div>`;
    },
  },
  {
    id: 'record',
    title: '午夜漫游',
    text: '午夜漫游 灯影向后，音乐向前 今晚不必准时抵达 林间 LIN JIAN SIDE A',
    render: () => {
      const rings = Array.from({ length: 56 }, (_, i) =>
        `<circle cx="228" cy="228" r="${(76 + i * 2.55).toFixed(1)}" stroke-opacity="${i % 6 === 0 ? 0.3 : 0.12}"/>`).join('');
      return `
        <div class="dp dp-record">
          <div class="dp-record-artist">${txt('林间', 'dp-label')}${txt('LIN JIAN', 'dp-label')}</div>
          <div class="dp-record-scene">
            <div class="dp-record-disc">
              <svg class="dp-svg" viewBox="0 0 456 456" aria-hidden="true">
                <g fill="none" stroke="currentColor" stroke-width=".8">${rings}</g>
                <circle cx="228" cy="228" r="70" class="dp-record-label"/>
                <circle cx="228" cy="228" r="5" class="dp-record-hole"/>
              </svg>
              <div class="dp-record-side">${txt('A', 'dp-mono')}</div>
            </div>
            <div class="dp-record-sleeve">
              ${txt('午夜漫游', 'dp-lg', 'h3')}
              ${txt('灯影向后，音乐向前\n今晚不必准时抵达', 'dp-note', 'p')}
            </div>
          </div>
        </div>`;
    },
  },
  {
    id: 'terminal',
    title: '下一站',
    text: 'T2 二号航站楼 Terminal 2 登机口 Gates 21–38 安检 Security 2F 到达 Arrivals 1F 出发层 Departures',
    render: () => `
      <div class="dp dp-terminal">
        <svg class="dp-svg" viewBox="0 0 400 500" aria-hidden="true">
          <rect class="dp-term-board" y="100" width="400" height="400"/>
          <g transform="translate(28 82)">${svgText('T2', 'dp-term-big')}</g>
          <g transform="translate(372 58)" text-anchor="end">${svgText('二号航站楼', 'dp-term-zh')}${svgText('Terminal 2', 'dp-term-en', 'y="24"')}</g>
          <g class="dp-term-lit">
            <g transform="translate(28 158)">${svgText('登机口', 'dp-term-zh')}${svgText('Gates', 'dp-term-en', 'x="0" y="23"')}</g>
            <g transform="translate(28 274)">${svgText('21–38', 'dp-term-num')}</g>
            <path class="dp-term-arrow" d="M306 194 363 137M310 137H363V190"/>
            <path class="dp-term-rule" d="M28 308H372M28 384H372M28 460H372"/>
            <path class="dp-term-arrow" d="M44 364V334M30 348 44 334 58 348"/>
            <g transform="translate(84 342)">${svgText('安检', 'dp-term-zh')}${svgText('Security', 'dp-term-en', 'x="0" y="23"')}</g>
            <g transform="translate(372 353)" text-anchor="end">${svgText('2F', 'dp-term-num-sm')}</g>
            <path class="dp-term-arrow" d="M60 424H30M44 410 30 424 44 438"/>
            <g transform="translate(84 418)">${svgText('到达', 'dp-term-zh')}${svgText('Arrivals', 'dp-term-en', 'x="0" y="23"')}</g>
            <g transform="translate(372 429)" text-anchor="end">${svgText('1F', 'dp-term-num-sm')}</g>
            <rect class="dp-term-mark" x="28" y="479" width="8" height="8"/>
            <g transform="translate(48 487)">${svgText('出发层', 'dp-term-en')}</g>
            <g transform="translate(372 487)" text-anchor="end">${svgText('Departures', 'dp-term-en')}</g>
          </g>
        </svg>
      </div>`,
  },
  {
    id: 'ticket',
    title: '单程票',
    text: '请保留这一刻 单程 / 旅人 ONE WAY 此刻 远方 2026 — 12 — 30 DEP. 08:30 靠窗 / 06 不必赶路，慢慢抵达 No. 000005',
    render: () => `
      <div class="dp dp-ticket">
        <div class="dp-ticket-strip">${txt('请保留这一刻', 'dp-label')}</div>
        <div class="dp-ticket-body">
          <div class="dp-ticket-head">${txt('单程 / 旅人', 'dp-label')}${txt('ONE WAY', 'dp-label')}</div>
          <div class="dp-ticket-route">${txt('此刻', 'dp-lg')}<span class="dp-ticket-arrow" aria-hidden="true">→</span>${txt('远方', 'dp-lg')}</div>
          <div class="dp-ticket-meta">${txt('2026 — 12 — 30', 'dp-mono')}${txt('DEP. 08:30', 'dp-mono')}${txt('靠窗 / 06', 'dp-label')}</div>
          ${txt('不必赶路，慢慢抵达', 'dp-note', 'p')}
          <div class="dp-ticket-code" aria-hidden="true"></div>
          <div class="dp-ticket-serial">${txt('No. 000005', 'dp-mono')}</div>
        </div>
      </div>`,
  },
  {
    id: 'catalog',
    title: '日常目录',
    text: '日常目录 01 清晨的光 02 一杯温水 03 楼下的树 04 路过的人 05 还没读完的书 06 夜里的风 NEXT PAGE 新的一页',
    render: () => `
      <div class="dp dp-catalog">
        ${txt('日常目录', 'dp-lg', 'h3')}
        <div class="dp-catalog-list">
          ${[['01', '清晨的光'], ['02', '一杯温水'], ['03', '楼下的树'], ['04', '路过的人'], ['05', '还没读完的书'], ['06', '夜里的风']]
            .map(([n, t]) => `<div class="dp-catalog-row">${txt(n, 'dp-mono')}${txt(t, 'dp-catalog-name')}</div>`).join('')}
        </div>
        <div class="dp-catalog-end">${txt('NEXT PAGE / 新的一页', 'dp-label')}</div>
      </div>`,
  },
  {
    id: 'newsprint',
    title: '字里行间',
    text: '字里行间 慢新闻 20 DEC. 2026 VOL. 08 今天，没有大新闻 面包店照常开门。有人把门口的花浇了一遍，水顺着台阶慢慢流下来。旧报纸被折成四方，放在柜台的一角。等太阳再高一点，我们就出门，去看一棵树的新叶。日子正在继续',
    render: () => `
      <div class="dp dp-news">
        ${txt('字里行间', 'dp-news-mast', 'h3')}
        <div class="dp-news-issue">${txt('20 DEC. 2026', 'dp-label')}${txt('慢新闻', 'dp-label')}${txt('VOL. 08', 'dp-label')}</div>
        ${txt('今天，没有大新闻', 'dp-news-title', 'h4')}
        <div class="dp-news-cols">
          ${txt('面包店照常开门。有人把门口的花浇了一遍，水顺着台阶慢慢流下来。街道还没有完全醒来。', 'dp-prose', 'p')}
          ${txt('旧报纸被折成四方，放在柜台的一角。等太阳再高一点，我们就出门，去看一棵树的新叶。', 'dp-prose', 'p')}
        </div>
        ${txt('日子正在继续', 'dp-news-quote')}
      </div>`,
  },
  {
    id: 'weave',
    title: '文字空隙',
    text: '字与字之间 文字的空隙',
    render: () => {
      const line = '字与字之间 '.repeat(5);
      return `
        <div class="dp dp-weave">
          <div class="dp-weave-field" aria-hidden="true">${Array.from({ length: 18 }, () => txt(line, 'dp-weave-line')).join('')}</div>
          <div class="dp-weave-cut" aria-hidden="true"></div>
          ${txt('文字的空隙', 'dp-weave-center')}
        </div>`;
    },
  },
  {
    id: 'frost',
    title: '雾里看花',
    text: '雾里看花 SOFT FOCUS 花 隔着一层光 看见另一种轮廓',
    render: () => `
      <div class="dp dp-frost">
        <div class="dp-frost-light" aria-hidden="true"></div>
        <div class="dp-frost-head">${txt('雾里看花', 'dp-lg', 'h3')}${txt('SOFT FOCUS', 'dp-label')}</div>
        ${txt('花', 'dp-frost-glyph', 'div')}
        <div class="dp-frost-glass" aria-hidden="true"></div>
        ${txt('隔着一层光\n看见另一种轮廓', 'dp-note', 'p')}
      </div>`,
  },
  {
    id: 'dusk',
    title: '离合',
    text: 'APART / A PART 字间关系 离合 分开，仍是一个整体',
    render: () => `
      <div class="dp dp-dusk">
        <div class="dp-dusk-head">${txt('APART / A PART', 'dp-label')}${txt('字间关系', 'dp-label')}</div>
        <div class="dp-dusk-stage">
          ${txt('离合', 'dp-dusk-word')}
          <div class="dp-dusk-slices" aria-hidden="true">${txt('离合', 'dp-dusk-word dp-dusk-top')}${txt('离合', 'dp-dusk-word dp-dusk-mid')}${txt('离合', 'dp-dusk-word dp-dusk-bot')}</div>
          <div class="dp-dusk-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        </div>
        ${txt('分开，仍是一个整体', 'dp-note', 'p')}
      </div>`,
  },
  {
    id: 'vertical',
    title: '日常如诗',
    text: '日常 如诗 慢一点，也很好 字',
    render: () => `
      <div class="dp dp-vertical">
        <div class="dp-vertical-title">${txt('日常', 'dp-vt')}${txt('如诗', 'dp-vt')}</div>
        ${txt('慢一点，也很好', 'dp-vt-note')}
        <span class="dp-vt-seal" aria-hidden="true">${txt('字', 'dp-vt-seal-text')}</span>
      </div>`,
  },
  {
    id: 'monolith',
    title: '一字',
    text: '字 MONOGRAPH 01 / 25 一笔一画，皆是山河',
    render: () => `
      <div class="dp dp-monolith">
        <div class="dp-monolith-head">${txt('MONOGRAPH', 'dp-label')}${txt('01 / 25', 'dp-mono')}</div>
        ${txt('字', 'dp-monolith-glyph', 'div')}
        <div class="dp-monolith-foot">${txt('一笔一画，皆是山河', 'dp-note')}</div>
      </div>`,
  },
  {
    id: 'grid',
    title: '方格之间',
    text: '方格之间 GRID STUDY 永 一字一格，笔画有归处 01 02 03 04',
    render: () => `
      <div class="dp dp-gridstudy">
        <div class="dp-gridstudy-head">${txt('方格之间', 'dp-label')}${txt('GRID STUDY', 'dp-label')}</div>
        <svg class="dp-svg" viewBox="0 0 400 500" aria-hidden="true">
          <rect class="dp-gs-box" x="70" y="112" width="260" height="260"/>
          <path class="dp-gs-guide" d="M70 242H330M200 112V372M70 112 330 372M330 112 70 372"/>
          <g transform="translate(200 286)">${svgText('永', 'dp-gs-glyph', 'text-anchor="middle"')}</g>
          <g class="dp-gs-num">${svgText('01', '', 'x="62" y="102" text-anchor="end"')}${svgText('02', '', 'x="338" y="102"')}${svgText('03', '', 'x="62" y="392" text-anchor="end"')}${svgText('04', '', 'x="338" y="392"')}</g>
        </svg>
        <div class="dp-gridstudy-foot">${txt('一字一格，笔画有归处', 'dp-note')}</div>
      </div>`,
  },
  {
    id: 'fold',
    title: '对折',
    text: '对折 FOLD 一半是字，一半是影 沿中线折起',
    render: () => `
      <div class="dp dp-fold">
        <div class="dp-fold-head">${txt('FOLD', 'dp-label')}${txt('沿中线折起', 'dp-label')}</div>
        <div class="dp-fold-stage" aria-hidden="true">
          ${txt('对折', 'dp-fold-word dp-fold-left')}
          ${txt('对折', 'dp-fold-word dp-fold-right')}
          <span class="dp-fold-crease"></span>
        </div>
        <div class="dp-fold-foot">${txt('对折', 'dp-lg')}${txt('一半是字，一半是影', 'dp-note')}</div>
      </div>`,
  },
  {
    id: 'slant',
    title: '斜切',
    text: '斜切 DIAGONAL CUT 一刀分开两种性格 字形切片',
    render: () => `
      <div class="dp dp-slant">
        <div class="dp-slant-dark" aria-hidden="true"></div>
        <div class="dp-slant-light" aria-hidden="true"></div>
        <div class="dp-slant-a">${txt('斜', 'dp-slant-glyph')}</div>
        <div class="dp-slant-b">${txt('切', 'dp-slant-glyph')}</div>
        <div class="dp-slant-head">${txt('DIAGONAL CUT', 'dp-label')}${txt('字形切片', 'dp-label')}</div>
        <div class="dp-slant-foot">${txt('一刀分开两种性格', 'dp-note')}</div>
      </div>`,
  },
  {
    id: 'negative',
    title: '负形',
    text: '负形 NEGATIVE SPACE 留白也是字的一部分',
    render: () => `
      <div class="dp dp-negative">
        <div class="dp-negative-head">${txt('NEGATIVE SPACE', 'dp-label')}${txt('正负形', 'dp-label')}</div>
        <div class="dp-negative-disc" aria-hidden="true"></div>
        ${txt('负形', 'dp-negative-word dp-negative-base', 'div')}
        ${txt('负形', 'dp-negative-word dp-negative-inner', 'div')}
        ${txt('留白也是字的一部分', 'dp-note', 'p')}
      </div>`,
  },
  {
    id: 'metrics',
    title: '度量字形',
    text: '度量字形 METRICS 度 字面 重心 中宫 UPM 1000 ASC 880 BASE 0 DESC -120',
    render: () => `
      <div class="dp dp-metrics">
        <div class="dp-metrics-head">${txt('度量字形', 'dp-label')}${txt('METRICS', 'dp-label')}</div>
        <svg class="dp-svg" viewBox="0 0 400 500" aria-hidden="true">
          <path class="dp-mt-rule" d="M34 108H366M34 384H366"/>
          <path class="dp-mt-tick" d="M34 100V116M60 104V112M86 104V112M112 104V112M138 104V112M164 104V112M190 104V112M216 104V112M242 104V112M268 104V112M294 104V112M320 104V112M346 104V112M366 100V116"/>
          <path class="dp-mt-guide" d="M34 246H366"/>
          <path class="dp-mt-accent" d="M34 326H366"/>
          <rect class="dp-mt-frame" x="112" y="132" width="176" height="176"/>
          <g transform="translate(200 270)">${svgText('度', 'dp-mt-glyph', 'text-anchor="middle"')}</g>
          <g class="dp-mt-annot">
            ${svgText('ASC 880', '', 'x="34" y="126"')}
            ${svgText('BASE 0', '', 'x="34" y="342"')}
            ${svgText('DESC -120', '', 'x="366" y="404" text-anchor="end"')}
            ${svgText('UPM 1000', '', 'x="366" y="126" text-anchor="end"')}
          </g>
        </svg>
        <div class="dp-metrics-foot">${txt('字面 / 重心 / 中宫', 'dp-label')}</div>
      </div>`,
  },
  {
    id: 'columns',
    title: '竖排诗行',
    text: '竖排诗行 山高月小 水落石出 一夜秋风 字里行间 字',
    render: () => `
      <div class="dp dp-columns">
        <div class="dp-columns-head">${txt('VERTICAL / 竖排诗行', 'dp-label')}${txt('NO. 04', 'dp-mono')}</div>
        <div class="dp-columns-body" aria-hidden="true">
          ${['山高月小', '水落石出', '一夜秋风', '字里行间'].map((line) => `<span class="dp-columns-line">${txt(line)}</span>`).join('')}
          <span class="dp-columns-rule"></span>
          <span class="dp-columns-seal">${txt('字', 'dp-label')}</span>
        </div>
        <div class="dp-columns-foot">${txt('自右向左，逐行向下', 'dp-note')}</div>
      </div>`,
  },
  {
    id: 'overprint',
    title: '透叠',
    text: '透叠 OVERPRINT 笔画相遇的地方 套印练习',
    render: () => `
      <div class="dp dp-overprint">
        <div class="dp-overprint-head">${txt('OVERPRINT', 'dp-label')}${txt('套印练习', 'dp-label')}</div>
        <div class="dp-overprint-stage" aria-hidden="true">
          ${txt('透', 'dp-op-word dp-op-a')}
          ${txt('叠', 'dp-op-word dp-op-b')}
        </div>
        <div class="dp-overprint-foot">${txt('透叠', 'dp-lg')}${txt('笔画相遇的地方', 'dp-note')}</div>
      </div>`,
  },
  {
    id: 'window',
    title: '窗',
    text: '窗 WINDOW 一扇窗，四种看法',
    render: () => `
      <div class="dp dp-window">
        <div class="dp-window-head">${txt('WINDOW', 'dp-label')}${txt('一扇窗，四种看法', 'dp-label')}</div>
        <div class="dp-window-frame" aria-hidden="true">
          <span class="dp-window-cell dp-wc-tl">${txt('窗', 'dp-window-word')}</span>
          <span class="dp-window-cell dp-wc-tr">${txt('窗', 'dp-window-word')}</span>
          <span class="dp-window-cell dp-wc-bl">${txt('窗', 'dp-window-word')}</span>
          <span class="dp-window-cell dp-wc-br">${txt('窗', 'dp-window-word')}</span>
        </div>
        <div class="dp-window-foot">${txt('窗', 'dp-lg')}${txt('FRAME / 04', 'dp-mono')}</div>
      </div>`,
  },
  {
    id: 'tone',
    title: '深浅之间',
    text: '深浅之间 TONE 一行一种呼吸 一笔的浓淡，也是字的表情',
    render: () => `
      <div class="dp dp-tone">
        <div class="dp-tone-head">${txt('深浅之间', 'dp-label')}${txt('TONE', 'dp-label')}</div>
        <div class="dp-tone-rows" aria-hidden="true">
          ${[1, .82, .64, .46, .28, .14].map((o) => `<div class="dp-tone-row" style="opacity:${o}">${txt('深浅之间')}</div>`).join('')}
        </div>
        <div class="dp-tone-foot">${txt('一行一种呼吸', 'dp-note')}${txt('一笔的浓淡，也是字的表情', 'dp-label')}</div>
      </div>`,
  },
  {
    id: 'decompose',
    title: '拆字',
    text: '拆字 DECOMPOSE 日 月 明 SUN MOON 合起来，又是一个字',
    render: () => `
      <div class="dp dp-decompose">
        <div class="dp-decompose-head">${txt('DECOMPOSE', 'dp-label')}${txt('拆字', 'dp-label')}</div>
        <div class="dp-decompose-stage" aria-hidden="true">
          <div class="dp-dc-part">${txt('日', 'dp-dc-glyph')}${txt('日 SUN', 'dp-label')}</div>
          <span class="dp-dc-axis"></span>
          <div class="dp-dc-part">${txt('月', 'dp-dc-glyph')}${txt('月 MOON', 'dp-label')}</div>
        </div>
        <div class="dp-decompose-foot">${txt('明', 'dp-dc-whole')}${txt('合起来，又是一个字', 'dp-note')}</div>
      </div>`,
  },
];

export function pickDesignPosters(font, limit = 99, seed = 0) {
  const scored = DESIGN_POSTERS.map((p, index) => {
    const cov = font.getCoverage(p.text.replace(/[\s·→—–/]/g, ''));
    const ratio = cov.total ? cov.supported / cov.total : 1;
    return { ...p, ratio, missing: cov.missing, index, order: (index * 13 + seed * 17) % 29 };
  });
  scored.sort((a, b) => (b.ratio - a.ratio) || (a.order - b.order) || (a.index - b.index));
  return scored.slice(0, limit);
}
