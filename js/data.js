/* Dữ liệu các chế độ chơi: danh sách phe + bảng "ai ăn được ai". */
(function () {
  'use strict';

  // Chế độ 1: Kéo – Búa – Bao (giống video gốc)
  const RPS = {
    id: 'rps',
    name: 'Kéo · Búa · Bao',
    badge: false, // vẽ emoji trần, giống video
    types: [
      { id: 'scissors', name: 'Kéo', emoji: '✂️', color: '#e5566b' },
      { id: 'rock', name: 'Búa', emoji: '🪨', color: '#6b7280' },
      { id: 'paper', name: 'Bao', emoji: '📄', color: '#d9a441' },
    ],
    // attacker -> danh sách phe nó ăn được
    beats: {
      scissors: ['paper'],
      paper: ['rock'],
      rock: ['scissors'],
    },
  };

  // Chế độ 2: 18 hệ Pokémon (bảng tương khắc Gen 6+)
  // Chỉ tính "siêu hiệu quả" (x2): hệ A siêu hiệu quả lên hệ B => A hấp thụ B.
  const POKE = {
    id: 'poke',
    name: '18 Hệ Pokémon',
    badge: true, // vẽ huy hiệu tròn màu hệ
    types: [
      { id: 'normal',   name: 'Thường',    emoji: '⭐', color: '#A8A77A' },
      { id: 'fire',     name: 'Lửa',       emoji: '🔥', color: '#EE8130' },
      { id: 'water',    name: 'Nước',      emoji: '💧', color: '#6390F0' },
      { id: 'electric', name: 'Điện',      emoji: '⚡', color: '#F7D02C' },
      { id: 'grass',    name: 'Cỏ',        emoji: '🌿', color: '#7AC74C' },
      { id: 'ice',      name: 'Băng',      emoji: '❄️', color: '#96D9D6' },
      { id: 'fighting', name: 'Giác đấu',  emoji: '👊', color: '#C22E28' },
      { id: 'poison',   name: 'Độc',       emoji: '☠️', color: '#A33EA1' },
      { id: 'ground',   name: 'Đất',       emoji: '⛰️', color: '#E2BF65' },
      { id: 'flying',   name: 'Bay',       emoji: '🕊️', color: '#A98FF3' },
      { id: 'psychic',  name: 'Siêu linh', emoji: '🔮', color: '#F95587' },
      { id: 'bug',      name: 'Bọ',        emoji: '🐛', color: '#A6B91A' },
      { id: 'rock',     name: 'Đá',        emoji: '🪨', color: '#B6A136' },
      { id: 'ghost',    name: 'Ma',        emoji: '👻', color: '#735797' },
      { id: 'dragon',   name: 'Rồng',      emoji: '🐉', color: '#6F35FC' },
      { id: 'dark',     name: 'Bóng tối',  emoji: '🌑', color: '#705746' },
      { id: 'steel',    name: 'Thép',      emoji: '⚙️', color: '#B7B7CE' },
      { id: 'fairy',    name: 'Tiên',      emoji: '🧚', color: '#D685AD' },
    ],
    beats: {
      normal:   [],
      fire:     ['grass', 'ice', 'bug', 'steel'],
      water:    ['fire', 'ground', 'rock'],
      electric: ['water', 'flying'],
      grass:    ['water', 'ground', 'rock'],
      ice:      ['grass', 'ground', 'flying', 'dragon'],
      fighting: ['normal', 'ice', 'rock', 'dark', 'steel'],
      poison:   ['grass', 'fairy'],
      ground:   ['fire', 'electric', 'poison', 'rock', 'steel'],
      flying:   ['grass', 'fighting', 'bug'],
      psychic:  ['fighting', 'poison'],
      bug:      ['grass', 'psychic', 'dark'],
      rock:     ['fire', 'ice', 'flying', 'bug'],
      ghost:    ['psychic', 'ghost'],
      dragon:   ['dragon'],
      dark:     ['psychic', 'ghost'],
      steel:    ['ice', 'rock', 'fairy'],
      fairy:    ['fighting', 'dragon', 'dark'],
    },
    // Dùng cho "hiệp phụ": kém hiệu quả (×0.5) và miễn nhiễm (×0)
    resist: {
      normal:   ['rock', 'steel'],
      fire:     ['fire', 'water', 'rock', 'dragon'],
      water:    ['water', 'grass', 'dragon'],
      electric: ['electric', 'grass', 'dragon'],
      grass:    ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'],
      ice:      ['fire', 'water', 'ice', 'steel'],
      fighting: ['poison', 'flying', 'psychic', 'bug', 'fairy'],
      poison:   ['poison', 'ground', 'rock', 'ghost'],
      ground:   ['grass', 'bug'],
      flying:   ['electric', 'rock', 'steel'],
      psychic:  ['psychic', 'steel'],
      bug:      ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'],
      rock:     ['fighting', 'ground', 'steel'],
      ghost:    ['dark'],
      dragon:   ['steel'],
      dark:     ['fighting', 'dark', 'fairy'],
      steel:    ['fire', 'water', 'electric', 'steel'],
      fairy:    ['fire', 'poison', 'steel'],
    },
    immune: {
      normal:   ['ghost'],
      electric: ['ground'],
      fighting: ['ghost'],
      poison:   ['steel'],
      ground:   ['flying'],
      psychic:  ['dark'],
      ghost:    ['normal'],
      dragon:   ['fairy'],
    },
  };

  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';

  // Tạo sprite (canvas) cho 1 phe — dùng chung cho màn chọn và trận đấu.
  function makeSprite(type, badge, size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    if (badge) {
      // vòng tròn màu hệ
      const grd = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
      grd.addColorStop(0, lighten(type.color, 0.35));
      grd.addColorStop(1, type.color);
      g.fillStyle = grd;
      g.beginPath();
      g.arc(r, r, r * 0.9, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = size * 0.06;
      g.strokeStyle = darken(type.color, 0.35);
      g.stroke();
      g.font = `${Math.round(size * 0.5)}px ${EMOJI_FONT}`;
    } else {
      // emoji trần + bóng nhẹ (giống video)
      g.shadowColor = 'rgba(0,0,0,0.28)';
      g.shadowBlur = size * 0.06;
      g.shadowOffsetY = size * 0.04;
      g.font = `${Math.round(size * 0.78)}px ${EMOJI_FONT}`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(type.emoji, r, r + size * 0.04);
    return c;
  }

  function hexToRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(h, t, k) {
    const [r, g, b] = hexToRgb(h);
    return `rgb(${Math.round(r + (t - r) * k)},${Math.round(g + (t - g) * k)},${Math.round(b + (t - b) * k)})`;
  }
  function lighten(h, k) { return mix(h, 255, k); }
  function darken(h, k) { return mix(h, 0, k); }

  window.GameData = { MODES: { rps: RPS, poke: POKE }, makeSprite, EMOJI_FONT };
})();
