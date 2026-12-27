// Handcrafted & deterministic stage designer for ONDRA.
// Basin playable bounds: x in [-4.45, +4.45], z in [-7.85, +7.85]

export function buildStage(stageNumber) {
  const n = Math.max(1, Math.floor(stageNumber));

  if (n === 1) {
    // Bölüm 1: İlk Dalga — open sunlit pool teaching wave tap/hold & stream drawing
    return {
      stageNumber: 1,
      nameKey: 'stageName1',
      parMoves: 4,
      hintKey: 'hintStage1',
      sanctuary: { x: 0, z: -5.2, radius: 1.18, roamSpeed: 0 },
      pearls: [
        { x: -1.45, z: 4.15 },
        { x: 1.45, z: 4.15 }
      ],
      mines: [],
      islands: [],
      buoys: [],
      stars: [{ x: 0, z: -0.35 }]
    };
  }

  if (n === 2) {
    // Bölüm 2: Taş Ada — sculpted central circular travertine island
    return {
      stageNumber: 2,
      nameKey: 'stageName2',
      parMoves: 6,
      hintKey: 'hintStage2',
      sanctuary: { x: 0, z: -5.6, radius: 1.15, roamSpeed: 0 },
      pearls: [
        { x: -2.35, z: 4.75 },
        { x: 0, z: 5.55 },
        { x: 2.35, z: 4.75 }
      ],
      mines: [],
      islands: [
        { type: 'circle', x: 0, z: -0.3, r: 1.35 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: -4.25, z: 1.55, r: 1.02 },
        { type: 'circle', x: 4.25, z: 1.55, r: 1.02 }
      ],
      buoys: [],
      stars: [
        { x: -2.9, z: -0.3 },
        { x: 2.9, z: -0.3 }
      ]
    };
  }

  if (n === 3) {
    // Bölüm 3: Mercan Geçidi — clashable mine pair between twin reef pillars
    return {
      stageNumber: 3,
      nameKey: 'stageName3',
      parMoves: 5,
      hintKey: 'hintStage3',
      sanctuary: { x: 0, z: -5.5, radius: 1.15, roamSpeed: 0 },
      pearls: [
        { x: -1.55, z: 4.85 },
        { x: 1.55, z: 4.85 }
      ],
      mines: [
        { x: -0.82, z: -0.8, patrol: null },
        { x: 0.82, z: -0.8, patrol: null }
      ],
      islands: [
        { type: 'circle', x: -4.15, z: -0.8, r: 1.2 },
        { type: 'circle', x: 4.15, z: -0.8, r: 1.2 },
        { type: 'circle', x: -4.2, z: -7.6, r: 1.1 },
        { type: 'circle', x: 4.2, z: -7.6, r: 1.1 }
      ],
      buoys: [],
      stars: [{ x: 0, z: -2.9 }]
    };
  }

  if (n === 4) {
    // Bölüm 4: Kıvrımlı Kanal — S-curve travertine peninsulas + bouncy Lotus Buoys
    return {
      stageNumber: 4,
      nameKey: 'stageName4',
      parMoves: 7,
      hintKey: 'hintBuoy',
      sanctuary: { x: 0, z: -5.6, radius: 1.15, roamSpeed: 0 },
      pearls: [
        { x: -2.4, z: 5.25 },
        { x: 0.35, z: 5.55 },
        { x: 2.65, z: 4.95 }
      ],
      mines: [
        { x: 0.0, z: -0.45, patrol: { axis: 'x', amp: 1.1, speed: 0.7 } }
      ],
      islands: [
        { type: 'box', x: -2.45, z: 1.35, hx: 2.55, hz: 0.34, r: 0.32 },
        { type: 'box', x: 2.45, z: -2.15, hx: 2.55, hz: 0.34, r: 0.32 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.12 },
        { type: 'circle', x: 4.15, z: 7.55, r: 1.12 }
      ],
      buoys: [
        { x: 2.75, z: 1.35, r: 0.5 },
        { x: -2.75, z: -2.15, r: 0.5 }
      ],
      stars: [{ x: 1.9, z: -0.45 }]
    };
  }

  if (n === 5) {
    // Bölüm 5: İkiz Kapı — twin circular islands + center buoy + clashable mine pair
    return {
      stageNumber: 5,
      nameKey: 'stageName5',
      parMoves: 7,
      hintKey: 'hintStage3',
      sanctuary: { x: 0, z: -5.6, radius: 1.14, roamSpeed: 0 },
      pearls: [
        { x: -2.45, z: 5.15 },
        { x: 0, z: 5.65 },
        { x: 2.45, z: 5.15 }
      ],
      mines: [
        { x: -0.78, z: 1.65, patrol: null },
        { x: 0.78, z: 1.65, patrol: null }
      ],
      islands: [
        { type: 'circle', x: -2.0, z: -1.25, r: 1.05 },
        { type: 'circle', x: 2.0, z: -1.25, r: 1.05 },
        { type: 'circle', x: -4.25, z: 2.55, r: 1.02 },
        { type: 'circle', x: 4.25, z: 2.55, r: 1.02 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: -7.55, r: 1.15 }
      ],
      buoys: [
        { x: 0, z: -1.25, r: 0.52 }
      ],
      stars: [
        { x: -2.9, z: -3.5 },
        { x: 2.9, z: -3.5 }
      ]
    };
  }

  if (n === 6) {
    // Bölüm 6: Lotus Havuzu — buoy diamond, central marble block & gently roaming Sanctuary
    return {
      stageNumber: 6,
      nameKey: 'stageName6',
      parMoves: 9,
      hintKey: null,
      sanctuary: { x: 0, z: -5.5, radius: 1.14, roamSpeed: 0.55 },
      pearls: [
        { x: -2.6, z: 4.9 },
        { x: -0.85, z: 5.7 },
        { x: 0.85, z: 5.7 },
        { x: 2.6, z: 4.9 }
      ],
      mines: [
        { x: -2.35, z: -2.55, patrol: { axis: 'x', amp: 0.65, speed: 0.8 } },
        { x: 2.35, z: -2.55, patrol: { axis: 'x', amp: -0.65, speed: 0.8 } }
      ],
      islands: [
        { type: 'box', x: 0, z: 0.8, hx: 0.9, hz: 0.38, r: 0.28 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: -4.15, z: 7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: 7.55, r: 1.15 },
        { type: 'circle', x: -4.28, z: -0.65, r: 0.96 },
        { type: 'circle', x: 4.28, z: -0.65, r: 0.96 }
      ],
      buoys: [
        { x: -2.3, z: 0.8, r: 0.5 },
        { x: 2.3, z: 0.8, r: 0.5 },
        { x: 0, z: -2.15, r: 0.5 }
      ],
      stars: [
        { x: -2.9, z: 2.8 },
        { x: 2.9, z: 2.8 }
      ]
    };
  }

  // Bölüm 7+: Deterministic master templates cycling cleanly
  const tpl = (n - 7) % 5;
  const roam = n >= 8 ? 0.5 + Math.min(0.6, (n - 8) * 0.1) : 0;

  if (tpl === 0) {
    return {
      stageNumber: n,
      nameKey: 'stageNameMaster',
      parMoves: 9,
      hintKey: null,
      sanctuary: { x: 0, z: -5.6, radius: 1.12, roamSpeed: roam },
      pearls: [
        { x: -2.6, z: 5.0 },
        { x: 0, z: 5.7 },
        { x: 2.6, z: 5.0 }
      ],
      mines: [
        { x: -0.8, z: -1.1, patrol: null },
        { x: 0.8, z: -1.1, patrol: null },
        { x: 0, z: 2.2, patrol: { axis: 'x', amp: 1.8, speed: 0.85 } }
      ],
      islands: [
        { type: 'circle', x: -2.6, z: -0.4, r: 0.9 },
        { type: 'circle', x: 2.6, z: -0.4, r: 0.9 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: -4.15, z: 7.55, r: 1.12 },
        { type: 'circle', x: 4.15, z: 7.55, r: 1.12 }
      ],
      buoys: [
        { x: -1.7, z: -3.2, r: 0.48 },
        { x: 1.7, z: -3.2, r: 0.48 }
      ],
      stars: [
        { x: -2.9, z: 2.4 },
        { x: 2.9, z: 2.4 }
      ]
    };
  }

  if (tpl === 1) {
    return {
      stageNumber: n,
      nameKey: 'stageNameMaster',
      parMoves: 10,
      hintKey: null,
      sanctuary: { x: 0, z: -5.6, radius: 1.12, roamSpeed: roam },
      pearls: [
        { x: -2.8, z: 5.1 },
        { x: -0.95, z: 5.8 },
        { x: 0.95, z: 5.8 },
        { x: 2.8, z: 5.1 }
      ],
      mines: [
        { x: -1.8, z: -0.2, patrol: { axis: 'z', amp: 0.75, speed: 0.75 } },
        { x: 1.8, z: -0.2, patrol: { axis: 'z', amp: -0.75, speed: 0.75 } }
      ],
      islands: [
        { type: 'box', x: 0, z: -2.2, hx: 1.3, hz: 0.34, r: 0.3 },
        { type: 'circle', x: 0, z: 1.9, r: 0.95 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: -4.15, z: 7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: 7.55, r: 1.15 }
      ],
      buoys: [
        { x: -3.1, z: -2.2, r: 0.48 },
        { x: 3.1, z: -2.2, r: 0.48 }
      ],
      stars: [
        { x: 0, z: -0.2 },
        { x: 0, z: -3.8 }
      ]
    };
  }

  if (tpl === 2) {
    return {
      stageNumber: n,
      nameKey: 'stageNameMaster',
      parMoves: 10,
      hintKey: null,
      sanctuary: { x: 0, z: -5.5, radius: 1.12, roamSpeed: roam },
      pearls: [
        { x: -2.5, z: 5.2 },
        { x: 0, z: 5.7 },
        { x: 2.5, z: 5.2 }
      ],
      mines: [
        { x: -2.2, z: 1.5, patrol: null },
        { x: -0.75, z: 1.5, patrol: null },
        { x: 0.75, z: -1.8, patrol: null },
        { x: 2.2, z: -1.8, patrol: null }
      ],
      islands: [
        { type: 'box', x: 2.5, z: 1.5, hx: 2.5, hz: 0.32, r: 0.28 },
        { type: 'box', x: -2.5, z: -1.8, hx: 2.5, hz: 0.32, r: 0.28 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.12 },
        { type: 'circle', x: 4.15, z: 7.55, r: 1.12 }
      ],
      buoys: [
        { x: 0, z: -0.15, r: 0.52 }
      ],
      stars: [
        { x: -2.8, z: -0.15 },
        { x: 2.8, z: -0.15 }
      ]
    };
  }

  if (tpl === 3) {
    return {
      stageNumber: n,
      nameKey: 'stageNameMaster',
      parMoves: 10,
      hintKey: null,
      sanctuary: { x: 0, z: -5.6, radius: 1.12, roamSpeed: roam },
      pearls: [
        { x: -2.6, z: 5.0 },
        { x: -0.85, z: 5.6 },
        { x: 0.85, z: 5.6 },
        { x: 2.6, z: 5.0 }
      ],
      mines: [
        { x: -0.85, z: -0.5, patrol: null },
        { x: 0.85, z: -0.5, patrol: null },
        { x: 0, z: -3.2, patrol: { axis: 'x', amp: 2.0, speed: 0.85 } }
      ],
      islands: [
        { type: 'circle', x: -4.22, z: 0.8, r: 1.05 },
        { type: 'circle', x: 4.22, z: 0.8, r: 1.05 },
        { type: 'circle', x: 0, z: 2.3, r: 0.78 },
        { type: 'circle', x: -4.15, z: -7.55, r: 1.15 },
        { type: 'circle', x: 4.15, z: -7.55, r: 1.15 }
      ],
      buoys: [
        { x: -2.1, z: -1.9, r: 0.48 },
        { x: 2.1, z: -1.9, r: 0.48 }
      ],
      stars: [
        { x: -2.6, z: 3.1 },
        { x: 2.6, z: 3.1 }
      ]
    };
  }

  return {
    stageNumber: n,
    nameKey: 'stageNameMaster',
    parMoves: 11,
    hintKey: null,
    sanctuary: { x: 0, z: -5.6, radius: 1.12, roamSpeed: Math.max(0.55, roam) },
    pearls: [
      { x: -2.65, z: 5.0 },
      { x: -0.85, z: 5.75 },
      { x: 0.85, z: 5.75 },
      { x: 2.65, z: 5.0 }
    ],
    mines: [
      { x: -2.0, z: -2.4, patrol: { axis: 'x', amp: 0.9, speed: 0.78 } },
      { x: 2.0, z: -2.4, patrol: { axis: 'x', amp: -0.9, speed: 0.78 } },
      { x: 0, z: 0.9, patrol: { axis: 'x', amp: 1.6, speed: 0.9 } }
    ],
    islands: [
      { type: 'circle', x: -2.1, z: 0.9, r: 0.88 },
      { type: 'circle', x: 2.1, z: 0.9, r: 0.88 },
      { type: 'circle', x: -4.15, z: -7.55, r: 1.12 },
      { type: 'circle', x: 4.15, z: -7.55, r: 1.12 },
      { type: 'circle', x: -4.15, z: 7.55, r: 1.12 },
      { type: 'circle', x: 4.15, z: 7.55, r: 1.12 }
    ],
    buoys: [
      { x: 0, z: -1.35, r: 0.5 },
      { x: -2.9, z: -0.8, r: 0.46 },
      { x: 2.9, z: -0.8, r: 0.46 }
    ],
    stars: [
      { x: -2.8, z: 3.2 },
      { x: 2.8, z: 3.2 }
    ]
  };
}
