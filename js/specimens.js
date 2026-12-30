// 真实应用场景样张：每张都是完整的版式设计，文字由当前字体真实渲染

export const SPECIMENS = [
  {
    id: 'signboard',
    title: '店铺招牌',
    text: 'EST. 2026 老街拾柒号 巷里小馆 一碗热汤，半盏旧时光 营业时间 10:00 — 22:00 巷',
    render: () => `
      <div class="sp-canvas sp-signboard">
        <div class="sp-sign-top"><span>EST. 2026</span><span>老街 拾柒号</span></div>
        <div class="sp-sign-main">巷里小馆</div>
        <div class="sp-sign-sub">一碗热汤，半盏旧时光</div>
        <div class="sp-sign-foot"><span>营业时间 10:00 — 22:00</span><span class="sp-seal">巷</span></div>
      </div>`,
  },
  {
    id: 'menu',
    title: '餐厅菜单',
    text: '今日食单 MENU 2026 清汤牛肉面 28 葱油拌面 18 糖醋小排 38 桂花酒酿 12 巷里小馆 手写每日一换',
    render: () => `
      <div class="sp-canvas sp-menu">
        <div class="sp-menu-head"><span>今日食单</span><span>MENU / 2026</span></div>
        <div class="sp-menu-list">
          <div><span>清汤牛肉面</span><i></i><span>¥ 28</span></div>
          <div><span>葱油拌面</span><i></i><span>¥ 18</span></div>
          <div><span>糖醋小排</span><i></i><span>¥ 38</span></div>
          <div><span>桂花酒酿</span><i></i><span>¥ 12</span></div>
        </div>
        <div class="sp-menu-foot">巷里小馆 · 手写每日一换</div>
      </div>`,
  },
  {
    id: 'book',
    title: '书籍封面',
    text: '字谈字畅 字里行间 标点停顿之间，纸面便有了呼吸。 字体与排版随笔 二〇二六',
    render: () => `
      <div class="sp-canvas sp-book">
        <div class="sp-book-mark">字 · 谈 · 字 · 畅</div>
        <div class="sp-book-title">字里行间</div>
        <div class="sp-book-quote">标点停顿之间，<br>纸面便有了呼吸。</div>
        <div class="sp-book-foot"><span>字体与排版随笔</span><span>二〇二六</span></div>
      </div>`,
  },
  {
    id: 'poster',
    title: '展览海报',
    text: 'NO.01 TYPE EXHIBITION 字之形 见字如面 字形与纸面的呼吸 2026.12.30 — 2027.01.18 城市美术馆 3F',
    render: () => `
      <div class="sp-canvas sp-poster">
        <div class="sp-poster-no">NO. 01 / TYPE EXHIBITION</div>
        <div class="sp-poster-title">字<br>之<br>形</div>
        <div class="sp-poster-side">见字如面<br>字形与纸面的呼吸</div>
        <div class="sp-poster-foot"><span>2026.12.30 — 2027.01.18</span><span>城市美术馆 3F</span></div>
      </div>`,
  },
  {
    id: 'letter',
    title: '信笺',
    text: '见字如晤： 近日天气转凉，望自加衣。 书页翻到第三页时，风正好停了。 字谈字畅 敬上',
    render: () => `
      <div class="sp-canvas sp-letter">
        <div class="sp-letter-top">见字如晤：</div>
        <div class="sp-letter-body">近日天气转凉，望自加衣。<br>书页翻到第三页时，风正好停了。</div>
        <div class="sp-letter-sign">字谈字畅 敬上</div>
      </div>`,
  },
  {
    id: 'wayfinding',
    title: '街角导视',
    text: '→ 出口 EXIT 01 ↑ 服务台 INFO 02 ↓ 地下通道 B1 03',
    render: () => `
      <div class="sp-canvas sp-way">
        <div class="sp-way-row"><span class="sp-way-arrow">→</span><span>出口 <small>EXIT</small></span><span class="sp-way-num">01</span></div>
        <div class="sp-way-row"><span class="sp-way-arrow">↑</span><span>服务台 <small>INFO</small></span><span class="sp-way-num">02</span></div>
        <div class="sp-way-row"><span class="sp-way-arrow">↓</span><span>地下通道 <small>B1</small></span><span class="sp-way-num">03</span></div>
      </div>`,
  },
  {
    id: 'tea',
    title: '节气包装',
    text: '春 明前谷雨 二十四节气 限定茶 净含量 50g 二〇二六',
    render: () => `
      <div class="sp-canvas sp-tea">
        <div class="sp-tea-stamp">春</div>
        <div class="sp-tea-title">明前<br>谷雨</div>
        <div class="sp-tea-sub">二十四节气 · 限定茶</div>
        <div class="sp-tea-foot">净含量 50g · 二〇二六</div>
      </div>`,
  },
  {
    id: 'couplet',
    title: '竖排书签',
    text: '春风又绿江南岸 明月何时照我还 字',
    render: () => `
      <div class="sp-canvas sp-couplet">
        <div class="sp-couplet-line">春风又绿江南岸</div>
        <div class="sp-couplet-line">明月何时照我还</div>
        <div class="sp-couplet-seal">字</div>
      </div>`,
  },
  {
    id: 'ledger',
    title: '数字与价目',
    text: '度量与数字 NUMERALS 0123456789 ¥ 28.50 2026 / 12 / 30 ①②③ 100% 本机解析',
    render: () => `
      <div class="sp-canvas sp-ledger">
        <div class="sp-ledger-head">度量与数字 <span>NUMERALS</span></div>
        <div class="sp-ledger-big">0123456789</div>
        <div class="sp-ledger-grid">
          <div><span>¥ 28.50</span><span>2026 / 12 / 30</span></div>
          <div><span>① ② ③</span><span>100% 本机解析</span></div>
        </div>
      </div>`,
  },
  {
    id: 'editorial',
    title: '杂志内页',
    text: 'ISSUE 12 TYPOGRAPHY The Shape of Chinese Type 字谈字畅，见字如面。 Multitype 在浏览器本机解析每个字形，让中文排版回到纸面应有的呼吸。 01 汉字与设计',
    render: () => `
      <div class="sp-canvas sp-editorial">
        <div class="sp-ed-kicker">ISSUE 12 · TYPOGRAPHY</div>
        <div class="sp-ed-title">The Shape of<br>Chinese Type</div>
        <div class="sp-ed-body">字谈字畅，见字如面。Multitype 在浏览器本机解析每个字形，让中文排版回到纸面应有的呼吸。</div>
        <div class="sp-ed-foot">01 — 汉字与设计</div>
      </div>`,
  },
  {
    id: 'calendar',
    title: '月历',
    text: '十二月 DECEMBER 2026 日 一 二 三 四 五 六 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 慢慢过，日子自有刻度',
    render: () => `
      <div class="sp-canvas sp-calendar">
        <div class="sp-cal-head"><span>十二月</span><span>DECEMBER 2026</span></div>
        <div class="sp-cal-week">${['日', '一', '二', '三', '四', '五', '六'].map((d) => `<span>${d}</span>`).join('')}</div>
        <div class="sp-cal-days">${Array.from({ length: 31 }, (_, i) => `<span class="${i + 1 === 30 ? 'is-mark' : ''}">${i + 1}</span>`).join('')}</div>
        <div class="sp-cal-foot">慢慢过，日子自有刻度</div>
      </div>`,
  },
  {
    id: 'postcard',
    title: '明信片',
    text: '寄自南方 POSTCARD 见字如面 风吹过檐角时，想起你 至 某某先生 收 城市邮局 2026.12.30',
    render: () => `
      <div class="sp-canvas sp-postcard">
        <div class="sp-pc-left">${['寄', '自', '南', '方'].map((c) => `<span>${c}</span>`).join('')}</div>
        <div class="sp-pc-right">
          <div class="sp-pc-stamp">POSTCARD<span>2026</span></div>
          <div class="sp-pc-mark">城市邮局<br>2026.12.30</div>
          <div class="sp-pc-lines"><i></i><i></i><i></i></div>
          <div class="sp-pc-to">至 某某先生 收</div>
        </div>
        <div class="sp-pc-note">风吹过檐角时，想起你 · 见字如面</div>
      </div>`,
  },
  {
    id: 'program',
    title: '演出节目单',
    text: 'PROGRAMME 今夜声场 冬季室内乐 01 序曲 · 风 02 慢板 · 灯 03 夜曲 · 归 19:30 城市音乐厅 小剧场',
    render: () => `
      <div class="sp-canvas sp-program">
        <div class="sp-pr-kicker">PROGRAMME / 冬季室内乐</div>
        <div class="sp-pr-title">今夜声场</div>
        <div class="sp-pr-list">
          <div><span>01</span><span>序曲 · 风</span></div>
          <div><span>02</span><span>慢板 · 灯</span></div>
          <div><span>03</span><span>夜曲 · 归</span></div>
        </div>
        <div class="sp-pr-foot"><span>19:30</span><span>城市音乐厅 · 小剧场</span></div>
      </div>`,
  },
  {
    id: 'paperbag',
    title: '手作纸袋',
    text: '山野手作 拾 纸袋里的四季 谢谢光临 THANK YOU 2026',
    render: () => `
      <div class="sp-canvas sp-paperbag">
        <div class="sp-pb-handle" aria-hidden="true"></div>
        <div class="sp-pb-body">
          <div class="sp-pb-seal">拾</div>
          <div class="sp-pb-title">山野手作</div>
          <div class="sp-pb-sub">纸袋里的四季</div>
          <div class="sp-pb-foot"><span>谢谢光临</span><span>THANK YOU · 2026</span></div>
        </div>
      </div>`,
  },
];

export function pickSpecimens(font, limit = 6) {
  const scored = SPECIMENS.map((sp, index) => {
    const cov = font.getCoverage(sp.text.replace(/[\s·→↑↓—¥,./]/g, ''));
    const ratio = cov.total ? cov.supported / cov.total : 1;
    return { ...sp, ratio, missing: cov.missing, index };
  });
  scored.sort((a, b) => (b.ratio - a.ratio) || (a.index - b.index));
  return scored.slice(0, limit);
}
