(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const PACKS = [
    { id: 'lumina_chibi', group: 'anime2d', kind: 'illustrated', pixelated: false, fallbackSvg: 'cosmic_wisp' },
    { id: 'kitsune_miko', group: 'anime2d', kind: 'illustrated', pixelated: false, fallbackSvg: 'cyber_fox' },
    { id: 'astral_neko', group: 'anime2d', kind: 'illustrated', pixelated: false, fallbackSvg: 'astro_cat' },
    { id: 'pixel_neko', group: 'pixel32', kind: 'pixel', pixelated: true, fallbackSvg: 'astro_cat' },
    { id: 'pixel_bot', group: 'pixel32', kind: 'pixel', pixelated: true, fallbackSvg: 'astro_cat' },
    { id: 'pixel_spirit', group: 'pixel32', kind: 'pixel', pixelated: true, fallbackSvg: 'cosmic_wisp' },
    { id: 'astro_cat', group: 'svg', kind: 'svg', pixelated: false, fallbackSvg: 'astro_cat' },
    { id: 'cyber_fox', group: 'svg', kind: 'svg', pixelated: false, fallbackSvg: 'cyber_fox' },
    { id: 'cosmic_wisp', group: 'svg', kind: 'svg', pixelated: false, fallbackSvg: 'cosmic_wisp' },
    { id: 'builder', group: 'svg', kind: 'builder', pixelated: false, fallbackSvg: 'astro_cat' },
    { id: 'custom', group: 'svg', kind: 'custom', pixelated: false, fallbackSvg: 'astro_cat' }
  ];

  const hasOwn = (obj, k) => Boolean(obj && typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k));

  const PACK_BY_ID = Object.create(null);
  for (let i = 0; i < PACKS.length; i++) {
    PACK_BY_ID[PACKS[i].id] = PACKS[i];
  }

  AGY.COMPANION_PACKS = PACKS;

  const PALETTE = Object.assign(Object.create(null), {
    K: '#181825',
    W: '#fff8ef',
    C: '#e2e8f0',
    D: '#94a3b8',
    N: '#312e81',
    M: '#1e293b',
    L: '#f5f0ff',
    V: '#c4b5fd',
    P: 'var(--agy-pet-primary)',
    S: 'var(--agy-pet-secondary)',
    B: '#fb7185',
    G: '#fbbf24',
    H: '#ffffff',
    T: '#7dd3fc'
  });

  // Encode rows of 32-char palette tokens into horizontal run-length <rect> elements
  function rowsToRects(rows, yOffset) {
    const out = [];
    const baseY = yOffset || 0;
    for (let r = 0; r < rows.length; r++) {
      const line = rows[r];
      let x = 0;
      while (x < line.length) {
        const ch = line[x];
        if (ch === '.' || ch === ' ' || !hasOwn(PALETTE, ch)) {
          x++;
          continue;
        }
        let end = x + 1;
        while (end < line.length && line[end] === ch) end++;
        out.push(`<rect x="${x}" y="${baseY + r}" width="${end - x}" height="1" fill="${PALETTE[ch]}"/>`);
        x = end;
      }
    }
    return out.join('');
  }

  function buildPixelExpressions(opts) {
    const ink = opts.eyeInk || '#181825';
    const iris = opts.iris || 'var(--agy-pet-secondary)';
    const y = opts.eyeY || 13;
    const my = y + 4;
    const lx = opts.lx || 10;
    const rx = opts.rx || 19;

    const defExpr = `<g class="agy-expr-default"><g class="agy-pet-eyes">`
      + `<rect x="${lx}" y="${y}" width="3" height="3" fill="${ink}"/>`
      + `<rect x="${lx}" y="${y + 2}" width="3" height="1" fill="${iris}"/>`
      + `<rect x="${lx + 2}" y="${y}" width="1" height="1" fill="#ffffff"/>`
      + `<rect x="${rx}" y="${y}" width="3" height="3" fill="${ink}"/>`
      + `<rect x="${rx}" y="${y + 2}" width="3" height="1" fill="${iris}"/>`
      + `<rect x="${rx + 2}" y="${y}" width="1" height="1" fill="#ffffff"/>`
      + `</g>`
      + (opts.mouth === 'cat'
        ? `<rect x="15" y="${my - 1}" width="2" height="1" fill="#fb7185"/>`
          + `<rect x="13" y="${my}" width="2" height="1" fill="${ink}"/>`
          + `<rect x="15" y="${my - 1}" width="2" height="1" fill="#fb7185"/>`
          + `<rect x="17" y="${my}" width="2" height="1" fill="${ink}"/>`
        : `<rect x="14" y="${my}" width="4" height="1" fill="${ink}"/>`)
      + `</g>`;

    const workExpr = `<g class="agy-expr-working">`
      + `<rect x="${lx}" y="${y - 1}" width="3" height="1" fill="${ink}"/>`
      + `<rect x="${rx}" y="${y - 1}" width="3" height="1" fill="${ink}"/>`
      + `<rect x="${lx}" y="${y + 1}" width="3" height="2" fill="${iris}"/>`
      + `<rect x="${rx}" y="${y + 1}" width="3" height="2" fill="${iris}"/>`
      + `<rect x="14" y="${my}" width="4" height="1" fill="${ink}"/>`
      + `<rect x="25" y="${y - 3}" width="2" height="3" fill="#7dd3fc"/>`
      + `<rect x="25" y="${y - 2}" width="1" height="1" fill="#ffffff"/>`
      + `</g>`;

    const doneExpr = `<g class="agy-expr-done">`
      + `<rect x="${lx}" y="${y + 1}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${lx + 1}" y="${y}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${lx + 2}" y="${y + 1}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${rx}" y="${y + 1}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${rx + 1}" y="${y}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${rx + 2}" y="${y + 1}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="14" y="${my - 1}" width="4" height="2" fill="#fb7185"/>`
      + `</g>`;

    const sleepExpr = `<g class="agy-expr-sleeping">`
      + `<rect x="${lx}" y="${y + 1}" width="3" height="1" fill="${ink}"/>`
      + `<rect x="${rx}" y="${y + 1}" width="3" height="1" fill="${ink}"/>`
      + `<rect x="15" y="${my}" width="2" height="1" fill="#fb7185"/>`
      + `<g class="agy-pet-sleep-bubble">`
      + `<rect x="19" y="${my - 1}" width="3" height="3" fill="#7dd3fc"/>`
      + `<rect x="20" y="${my}" width="1" height="1" fill="#ffffff"/>`
      + `</g>`
      + `</g>`;

    const pokeExpr = `<g class="agy-expr-poke">`
      + `<rect x="${lx}" y="${y}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${lx + 1}" y="${y + 1}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${lx}" y="${y + 2}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${rx + 2}" y="${y}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${rx + 1}" y="${y + 1}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="${rx + 2}" y="${y + 2}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="14" y="${my}" width="1" height="1" fill="${ink}"/>`
      + `<rect x="15" y="${my - 1}" width="2" height="1" fill="${ink}"/>`
      + `<rect x="17" y="${my}" width="1" height="1" fill="${ink}"/>`
      + `</g>`;

    const sparkles = `<g class="agy-pet-sparkles">`
      + `<rect x="4" y="3" width="1" height="3" fill="#fbbf24"/>`
      + `<rect x="3" y="4" width="3" height="1" fill="#fbbf24"/>`
      + `<rect x="27" y="4" width="1" height="3" fill="var(--agy-pet-secondary)"/>`
      + `<rect x="26" y="5" width="3" height="1" fill="var(--agy-pet-secondary)"/>`
      + `</g>`;

    return defExpr + workExpr + doneExpr + sleepExpr + pokeExpr + sparkles;
  }

  // 32x32 Pixel-Art sprites (rows start at y=3)
  const SPRITES = Object.assign(Object.create(null), {
    pixel_neko: {
      yOffset: 4,
      rows: [
        '........KK............KK........',
        '.......KWWK..PPPPPP..KWWK.......',
        '.......KWBWKPPKKKKPPKWBWK.......',
        '.......KWWKKWWWWWWWWKKWWK.......',
        '......KKWWWWWWWWWWWWWWWWKK......',
        '.....PPKWWWWWWWWWWWWWWWWKPP.....',
        '.....PPKWWWWWWWWWWWWWWWWKPP.....',
        '.....PPKWWWWWWWWWWWWWWWWKPP.....',
        '.....PPKWWBBWWWWWWWWBBWWKPP.....',
        '......KKWWWWWWWWWWWWWWWWKK......',
        '.......KWWWWWWWWWWWWWWWWK.......',
        '........KKWWWWWWWWWWWWKK........',
        '.........KPPPPPPPPPPPPK...KK....',
        '........KKNNNNNGGNNNNNKK.KSSK...',
        '........KWWNNNNNNNNNNWWK.KWWK...',
        '........KWWNNNNCCNNNNWWKKWWK....',
        '........KKNNNNCCCCNNNNKKWWK.....',
        '.........KNNNNCCCCNNNNKKK.......',
        '.........KNNNNNNNNNNNNK.........',
        '..........KWWKK..KKWWK..........',
        '..........KKKK....KKKK..........'
      ],
      expr: { eyeY: 10, lx: 10, rx: 19, eyeInk: '#181825', iris: 'var(--agy-pet-secondary)', mouth: 'cat' }
    },
    pixel_bot: {
      yOffset: 3,
      rows: [
        '...............SS...............',
        '..............KSSK..............',
        '...............KK...............',
        '.........KKKKKKKKKKKKKK.........',
        '........KPPPPPPPPPPPPPPK........',
        '.......KPPKKKKKKKKKKKKPPK.......',
        '.......KPKMMMMMMMMMMMMKPK.......',
        '......KKPKMMMMMMMMMMMMKPKK......',
        '......KSPKMMMMMMMMMMMMKPSK......',
        '......KSPKMMMMMMMMMMMMKPSK......',
        '......KKPKMMMMMMMMMMMMKPKK......',
        '.......KPKMMMMMMMMMMMMKPK.......',
        '.......KPPKKKKKKKKKKKKPPK.......',
        '........KPPPPPPPPPPPPPPK........',
        '.........KKKKKCCCCKKKKK.........',
        '........KCCCCCPPPPCCCCCK........',
        '.......KCCKCCCPGGPCCCKCCK.......',
        '.......KPPKCCCPPPPCCCKPPK.......',
        '........KKKCCCCCCCCCCKKK........',
        '..........KCCKK..KKCCK..........',
        '..........KKKK....KKKK..........'
      ],
      expr: { eyeY: 10, lx: 10, rx: 19, eyeInk: '#38bdf8', iris: 'var(--agy-pet-secondary)', mouth: 'smile' }
    },
    pixel_spirit: {
      yOffset: 3,
      rows: [
        '...........KKKKKKKKKK...........',
        '..........KPPPPPPPPPPK..........',
        '...........KKKKKKKKKK...........',
        '................................',
        '..........KKKKKKKKKKKK..........',
        '........KKNNNNNNNNNNNNKK........',
        '.......KNNLLLLLLLLLLLLNNK.......',
        '......KNNLLLLLLLLLLLLLLNNK......',
        '......KNLLLLLLLLLLLLLLLLNK......',
        '......KNLLLLLLLLLLLLLLLLNK......',
        '......KNLLBBLLLLLLLLBBLLNK......',
        '......KNLLLLLLLLLLLLLLLLNK..SS..',
        '......KNNLLLLLLLLLLLLLLNNK.KSSK.',
        '.......KNNPPPPPPPPPPPPNNK...KK..',
        '.......KNNNNPPGGGGPPNNNNK.......',
        '.......KNNNNNNPPPPNNNNNNK.......',
        '.......KNNNNNNNNNNNNNNNNK.......',
        '.......KNNNKKNNNNNNKKNNNK.......',
        '.......KKK...KKNNKK...KKK.......',
        '...............KK...............'
      ],
      expr: { eyeY: 11, lx: 10, rx: 19, eyeInk: '#181825', iris: 'var(--agy-pet-primary)', mouth: 'smile' }
    }
  });

  function getPack(id) {
    return hasOwn(PACK_BY_ID, id) ? PACK_BY_ID[id] : null;
  }

  function isValidPreset(id) {
    return hasOwn(PACK_BY_ID, id);
  }

  function isPixelPreset(id) {
    return Boolean(hasOwn(PACK_BY_ID, id) && PACK_BY_ID[id].pixelated);
  }

  function renderPixelSvg(packId) {
    const spec = hasOwn(SPRITES, packId) ? SPRITES[packId] : SPRITES.pixel_neko;
    const bodyRects = rowsToRects(spec.rows, spec.yOffset);
    const exprs = buildPixelExpressions(spec.expr);
    return `<svg viewBox="0 0 32 32" width="100%" height="100%" shape-rendering="crispEdges" aria-hidden="true">`
      + `<rect class="agy-pet-shadow" x="9" y="28" width="14" height="2" fill="rgba(18,12,34,0.28)"/>`
      + `<g class="agy-pet-body">${bodyRects}${exprs}</g>`
      + `</svg>`;
  }

  AGY.mod.pixelCompanions = { PACKS, getPack, isValidPreset, isPixelPreset, renderPixelSvg };
})();
