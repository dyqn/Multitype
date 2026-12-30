// 16 套中文样张，按当前字体的缺字情况自动挑选

export const POSTERS = [
  { id: 'alley', kicker: '巷里小馆', text: '巷里小馆\n一碗热汤，半盏旧时光' },
  { id: 'reading', kicker: '字里行间', text: '字里行间，藏着说话人的语气。\n标点停顿之间，纸面便有了呼吸。' },
  { id: 'daily', kicker: '日常如诗', text: '清晨开窗，风把书页翻到第三页。' },
  { id: 'mountain', kicker: '山河入画', text: '山河入画' },
  { id: 'letter', kicker: '旧信一纸', text: '见字如晤：\n近日天气转凉，望自加衣。' },
  { id: 'signage', kicker: '街角导视', text: '出口 →  服务台  地下通道 B1' },
  { id: 'seasons', kicker: '节气备忘', text: '立春 · 雨水 · 惊蛰 · 春分\n清明 · 谷雨 · 立夏 · 小满' },
  { id: 'numbers', kicker: '数字与度量', text: '0123456789  ¥ 28.50  2026/12/30  ① ② ③' },
  { id: 'punct', kicker: '标点练习', text: '「她说：『慢一点，字是有重量的。』」' },
  { id: 'radicals', kicker: '偏旁部首', text: '氵扌亻木火土金水 日月山川 宀辶阝' },
  { id: 'traditional', kicker: '繁简对照', text: '漢語龍門車書東絲馬鳥風飛雲' },
  { id: 'kana', kicker: '假名与谚文', text: 'あいうえお  アイウエオ  한글가나다' },
  { id: 'mixed', kicker: '中西混排', text: 'Multitype 字体工作台 · 100% 本机解析' },
  { id: 'hierarchy', kicker: '大小标题', text: '见字如面\n一纸墨色，半日清闲。' },
  { id: 'couplet', kicker: '竖排一联', text: '春风又绿江南岸\n明月何时照我还' },
  { id: 'classics', kicker: '古籍一页', text: '學而時習之，不亦說乎？有朋自遠方來，不亦樂乎？' },
];

export function pickPosters(font, limit = 6) {
  const scored = POSTERS.map((poster) => {
    const cov = font.getCoverage(poster.text.replace(/[\s·→→]/g, ''));
    const ratio = cov.total ? cov.supported / cov.total : 1;
    return { ...poster, ratio, missing: cov.missing };
  });
  scored.sort((a, b) => b.ratio - a.ratio);
  return scored.slice(0, limit);
}
