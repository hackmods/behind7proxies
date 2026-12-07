/* The big board: a dot-matrix world map with the trace route drawn over it.
   Coordinates are plain degrees. x = longitude + 180, y = 85 - latitude. */
(() => {
  'use strict';

  // Land, as [west, east] longitude spans for each 5-degree band from 85N down to 85S.
  const LAND = [
    [[-90, -25]],
    [[-120, -75], [-72, -20], [12, 28], [95, 110]],
    [[-125, -75], [-55, -22], [20, 30], [52, 58], [70, 150]],
    [[-165, -85], [-80, -62], [-53, -30], [14, 180], [-180, -170]],
    [[-165, -93], [-78, -65], [-50, -42], [-24, -14], [5, 170]],
    [[-160, -152], [-135, -93], [-78, -60], [-7, -2], [8, 140], [156, 163]],
    [[-128, -56], [-10, 1], [5, 140], [156, 160]],
    [[-124, -65], [-59, -53], [-2, 135], [140, 145]],
    [[-124, -70], [-9, 3], [9, 16], [19, 28], [41, 48], [52, 133], [140, 145]],
    [[-122, -76], [-9, 0], [13, 17], [21, 24], [27, 50], [54, 120], [126, 129], [137, 141]],
    [[-117, -81], [-9, 11], [12, 22], [35, 121], [130, 132]],
    [[-114, -112], [-110, -98], [-82, -80], [-13, 34], [35, 50], [51, 120]],
    [[-106, -98], [-90, -87], [-84, -76], [-17, 37], [39, 59], [69, 90], [92, 116], [120, 122]],
    [[-103, -88], [-74, -69], [-16, 39], [42, 55], [73, 84], [94, 108], [120, 122]],
    [[-90, -83], [-72, -62], [-16, 50], [75, 80], [99, 109], [121, 125]],
    [[-84, -52], [-13, 48], [80, 82], [100, 103], [115, 118], [122, 126]],
    [[-78, -50], [9, 46], [97, 104], [109, 118], [128, 130]],
    [[-80, -45], [9, 41], [101, 105], [110, 117], [119, 123], [131, 141]],
    [[-79, -35], [13, 39], [106, 114], [138, 147]],
    [[-77, -38], [13, 40], [48, 50], [131, 136], [142, 144]],
    [[-73, -39], [12, 38], [44, 50], [123, 146]],
    [[-70, -41], [14, 35], [43, 48], [114, 150]],
    [[-71, -48], [15, 33], [114, 153]],
    [[-72, -52], [17, 30], [115, 152]],
    [[-73, -57], [140, 150], [175, 178]],
    [[-74, -63], [145, 148], [170, 174]],
    [[-75, -66], [167, 169]],
    [[-74, -68]],
    [],
    [[-62, -57]],
    [[-68, -62], [45, 145]],
    [[-75, -60], [-10, 170]],
    [[-150, -60], [-20, 165]],
    [[-180, 180]]
  ];

  const CELL = 2.5;      // degrees per dot
  const DOT = 1.5;       // dot size, in degrees
  const NS = 'http://www.w3.org/2000/svg';

  const el = (name, attrs = {}) => {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const point = ({ lat, lon }) => [lon + 180, 85 - lat];

  function landPath() {
    const pad = (CELL - DOT) / 2;
    let d = '';
    LAND.forEach((spans, band) => {
      for (let half = 0; half < 2; half++) {
        const y = band * 5 + half * CELL + pad;
        for (let lon = -180; lon < 180; lon += CELL) {
          const mid = lon + CELL / 2;
          if (spans.some(([west, east]) => mid >= west && mid <= east)) {
            d += `M${(lon + 180 + pad).toFixed(2)} ${y.toFixed(2)}h${DOT}v${DOT}h-${DOT}z`;
          }
        }
      }
    });
    return d;
  }

  /* Builds the board inside `svg` and returns the controls the game drives it with. */
  function create(svg, stops) {
    svg.setAttribute('viewBox', '0 0 360 170');
    svg.innerHTML = '';
    svg.appendChild(el('path', { class: 'map__land', d: landPath() }));
    const legs = svg.appendChild(el('g', { class: 'map__legs' }));
    const nodes = svg.appendChild(el('g', { class: 'map__nodes' }));

    const legEls = [];
    for (let i = 1; i < stops.length; i++) {
      const [x1, y1] = point(stops[i - 1]);
      const [x2, y2] = point(stops[i]);
      // A gentle arc reads as a bounce; a straight line reads as a ruler.
      const lift = Math.min(26, Math.hypot(x2 - x1, y2 - y1) * 0.22);
      const d = `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - lift} ${x2} ${y2}`;
      legEls.push(legs.appendChild(el('path', { class: 'map__leg', d })));
    }

    const nodeEls = stops.map(stop => {
      const [x, y] = point(stop);
      const g = nodes.appendChild(el('g', { class: 'map__node', transform: `translate(${x} ${y})` }));
      g.appendChild(el('circle', { class: 'map__ping', r: 4.6 }));
      g.appendChild(el('circle', { class: 'map__dot', r: 4.6 }));
      const label = g.appendChild(el('text', { class: 'map__num', y: 2 }));
      label.textContent = stop.mark;
      return g;
    });

    // state: for each stop, 'hidden' | 'target' | 'done'
    function paint(states) {
      nodeEls.forEach((node, i) => { node.dataset.state = states[i] || 'hidden'; });
      legEls.forEach((leg, i) => {
        const from = states[i] || 'hidden';
        const to = states[i + 1] || 'hidden';
        // A leg only shows once the stop it leaves from is on the board.
        leg.dataset.state = from === 'hidden' ? 'hidden' : to === 'done' ? 'done' : to === 'target' ? 'live' : 'hidden';
      });
    }

    return { paint };
  }

  window.B7P_MAP = { create };
})();
