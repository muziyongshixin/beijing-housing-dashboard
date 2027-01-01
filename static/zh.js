(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // static/macro/miniapp/trace.js
  var require_trace = __commonJS({
    "static/macro/miniapp/trace.js"(exports, module) {
      function edgeSlope(h0, h1, d0, d1) {
        let s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
        if (s * d0 <= 0) return 0;
        if (d0 * d1 < 0 && Math.abs(s) > 3 * Math.abs(d0)) return 3 * d0;
        return s;
      }
      function trace(ctx, points) {
        const n = points.length;
        if (!n) return;
        ctx.moveTo(points[0].x, points[0].y);
        if (n === 1) return;
        const h = [], d = [], m = new Array(n);
        for (let i = 0; i < n - 1; i++) {
          h[i] = points[i + 1].x - points[i].x;
          d[i] = (points[i + 1].y - points[i].y) / h[i];
        }
        if (n === 2) {
          m[0] = m[1] = d[0];
        } else {
          m[0] = edgeSlope(h[0], h[1], d[0], d[1]);
          m[n - 1] = edgeSlope(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
          for (let i = 1; i < n - 1; i++) {
            if (d[i - 1] * d[i] <= 0) {
              m[i] = 0;
            } else {
              const w1 = 2 * h[i] + h[i - 1];
              const w2 = h[i] + 2 * h[i - 1];
              m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
            }
          }
        }
        for (let i = 0; i < n - 1; i++) {
          const a = points[i], b = points[i + 1], t = h[i] / 3;
          ctx.bezierCurveTo(a.x + t, a.y + m[i] * t, b.x - t, b.y - m[i + 1] * t, b.x, b.y);
        }
      }
      module.exports = trace;
    }
  });

  // static/macro/miniapp/chart.js
  var require_chart = __commonJS({
    "static/macro/miniapp/chart.js"(exports, module) {
      var trace = require_trace();
      var left = 44;
      var right = 9;
      function indexAt2(x, width, n) {
        return Math.max(0, Math.min(n - 1, Math.floor((x - left) * n / (width - left - right))));
      }
      function paint2(canvas, width, height, dpr, graph, index2) {
        const scale = Math.min(dpr || 2, 3);
        const resize = canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale);
        const ctx = canvas.getContext("2d");
        if (resize || !ctx.setTransform) {
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          ctx.scale(scale, scale);
        } else {
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
          ctx.clearRect(0, 0, width, height);
        }
        ctx.globalAlpha = 1;
        const { labels: labels2, series, bar } = graph;
        const vals = [];
        series.forEach(
          (s) => s.data.forEach((v) => {
            if (v != null) vals.push(v);
          })
        );
        ctx.font = "11px sans-serif";
        ctx.fillStyle = "#b5cad2";
        if (!vals.length) {
          ctx.textAlign = "center";
          ctx.fillText("区间内暂无有效样本", width / 2, height / 2);
          return;
        }
        const top = 10, base = height - 24, w = width - left - right;
        const span = w / labels2.length;
        let hi = Math.max(...vals), lo = Math.min(...vals);
        const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.05 || 1;
        hi += pad;
        lo = bar ? 0 : lo - pad;
        if (bar && !graph.annual) {
          const step = Math.pow(10, Math.floor(Math.log10(Math.max(1, hi / 3))));
          hi = Math.max(3, Math.ceil(hi / 3 / step) * step * 3);
        }
        function y(v) {
          return base - (v - lo) / (hi - lo) * (base - top);
        }
        function x(i) {
          return left + (i + 0.5) * span;
        }
        const format = (v) => graph.national && Math.abs(v) >= 1e3 ? String(Math.round(v)) : graph.annual && Math.abs(v) < 1e4 ? String(+v.toFixed(2)) : bar && Math.abs(v) < 1e5 ? String(Math.round(v)) : Math.abs(v) >= 1e4 ? (v / 1e4).toFixed(2).replace(/\.?0+$/, "") + "万" : Math.abs(v) >= 100 || bar ? String(Math.round(v)) : String(+v.toFixed(2));
        ctx.strokeStyle = "#3b535f";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 0.7;
        ctx.setLineDash([2, 3]);
        for (let i = 0; i <= 3; i++) {
          const v = lo + (hi - lo) * i / 3;
          const at = y(v);
          ctx.fillText(format(v), left - 6, at);
          ctx.beginPath();
          ctx.moveTo(left, at);
          ctx.lineTo(width - right, at);
          ctx.stroke();
        }
        ctx.textBaseline = "alphabetic";
        const steps = Math.max(1, Math.min(labels2.length - 1, w < 175 ? 2 : 3));
        for (let j = 0; j <= steps; j++) {
          if (graph.isSparse && j !== 0 && j !== steps) continue;
          const i = Math.round((labels2.length - 1) * j / steps);
          ctx.textAlign = j === 0 ? "left" : j === steps ? "right" : "center";
          ctx.fillText(
            graph.tickLabels?.[i] || (graph.annual ? labels2[i] : labels2[i].slice(2).replace("-", ".")),
            j === 0 ? left : j === steps ? width - right : x(i),
            height - 3
          );
        }
        if (graph.isSparse) {
          ctx.textAlign = "center";
          ctx.fillText(labels2[4], x(4), height - 3);
        }
        const partial = (i) => graph.partial && i === labels2.length - 1 || graph.firstPartial && i === 0;
        labels2.forEach((_, i) => {
          if (!partial(i) && index2 !== i) return;
          ctx.fillStyle = index2 === i ? "rgba(226,255,252,.085)" : "rgba(255,215,143,.06)";
          ctx.fillRect(x(i) - span / 2, top - 3, span, base - top + 3);
        });
        ctx.beginPath();
        ctx.strokeStyle = "#9fb6be";
        ctx.moveTo(x(index2), top - 3);
        ctx.lineTo(x(index2), base);
        ctx.stroke();
        ctx.setLineDash([]);
        series.forEach((s, j) => {
          ctx.fillStyle = s.color;
          ctx.strokeStyle = s.color;
          const pts = [];
          s.data.forEach((v, i) => {
            if (v != null) pts.push({ x: x(i), y: y(v), i });
          });
          if (bar) {
            const bw = span * 0.8 / series.length;
            for (const p of pts) {
              ctx.globalAlpha = p.i === index2 ? 1 : partial(p.i) ? 0.42 : 0.76;
              ctx.fillRect(p.x - span * 0.4 + j * bw, p.y, Math.max(0.55, bw * 0.9), base - p.y);
            }
            ctx.globalAlpha = 1;
            return;
          }
          ctx.lineWidth = 2;
          ctx.lineJoin = "round";
          let run = [];
          function stroke() {
            if (run.length > 1) {
              ctx.beginPath();
              trace(ctx, run);
              ctx.stroke();
            }
            run = [];
          }
          for (const p of pts) {
            const prev = run[run.length - 1];
            if (prev && s.breakAt === labels2[p.i]) {
              stroke();
            } else if (prev && (p.i > prev.i + 1 || partial(p.i) || partial(prev.i))) {
              stroke();
              ctx.beginPath();
              ctx.setLineDash([4, 4]);
              const mid = (prev.x + p.x) / 2;
              ctx.moveTo(prev.x, prev.y);
              ctx.bezierCurveTo(mid, prev.y, mid, p.y, p.x, p.y);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            run.push(p);
          }
          stroke();
          for (const p of pts) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.i === index2 ? 3.8 : pts.length > 36 ? 1.2 : 2, 0, 2 * Math.PI);
            ctx.fill();
            if (partial(p.i)) {
              ctx.fillStyle = "#142b36";
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = s.color;
            }
          }
        });
      }
      module.exports = { paint: paint2, indexAt: indexAt2 };
    }
  });

  // static/macro/miniapp/national-housing.js
  var require_national_housing = __commonJS({
    "static/macro/miniapp/national-housing.js"(exports, module) {
      module.exports = [
        {
          month: 2,
          newArea: 9293,
          newYoY: -13.5,
          resArea: 7736,
          resYoY: -15.9,
          usedArea: null,
          usedYoY: null,
          source: "https://www.stats.gov.cn/sj/zxfbhjd/202603/t20260316_1962785.html"
        },
        {
          month: 3,
          newArea: 19525,
          newYoY: -10.4,
          resArea: 16008,
          resYoY: -13.1,
          usedArea: null,
          usedYoY: null,
          source: "https://www.stats.gov.cn/sj/zxfb/202604/t20260416_1963327.html"
        },
        {
          month: 4,
          newArea: 25258,
          newYoY: -10.2,
          resArea: 20863,
          resYoY: -12.2,
          usedArea: null,
          usedYoY: null,
          source: "https://www.stats.gov.cn/sj/zxfbhjd/202605/t20260518_1963729.html"
        },
        {
          month: 5,
          newArea: 31320,
          newYoY: -10.8,
          resArea: 26027,
          resYoY: -12.1,
          usedArea: null,
          usedYoY: null,
          source: "https://www.stats.gov.cn/sj/zxfbhjd/202606/t20260616_1963950.html"
        },
        {
          month: 6,
          newArea: 40140,
          newYoY: -11.6,
          resArea: 33318,
          resYoY: -12.4,
          usedArea: null,
          usedYoY: null,
          source: "https://www.stats.gov.cn/sj/zxfbhjd/202607/t20260715_1964126.html"
        },
        {
          month: 7,
          newArea: 45021,
          newYoY: -11.8,
          resArea: 37425,
          resYoY: -12.7,
          usedArea: null,
          usedYoY: null,
          source: "https://www.stats.gov.cn/sj/zxfb/202608/t20260817_1965053.html"
        },
        {
          month: 8,
          newArea: 49880,
          newYoY: -12.1,
          resArea: 41503,
          resYoY: -13,
          usedArea: 54923,
          usedYoY: 10.6,
          source: "https://www.stats.gov.cn/sj/zxfb/202609/t20260915_1965310.html"
        },
        {
          month: 9,
          newArea: 56483,
          newYoY: -13.2,
          resArea: 46996,
          resYoY: -13.8,
          usedArea: 61746,
          usedYoY: 10.7,
          source: "https://www.stats.gov.cn/sj/zxfbhjd/202610/t20261019_1965615.html"
        },
        {
          month: 10,
          newArea: 61358,
          newYoY: -13.7,
          resArea: 51206,
          resYoY: -14.2,
          usedArea: 67971,
          usedYoY: 11.4,
          source: "https://www.stats.gov.cn/sj/zxfb/202611/t20261116_1965840.html"
        },
        {
          month: 11,
          newArea: 66377,
          newYoY: -14.6,
          resArea: 55386,
          resYoY: -15,
          usedArea: 74689,
          usedYoY: 11.7,
          source: "https://www.stats.gov.cn/sj/zxfb/202612/t20261215_1966081.html"
        }
      ];
    }
  });

  // static/macro/miniapp/changes.js
  var require_changes = __commonJS({
    "static/macro/miniapp/changes.js"(exports, module) {
      var isPartial = (g, i) => g.partial && i === g.labels.length - 1 || g.firstPartial && i === 0;
      function signed(value2, suffix) {
        const n = Number(value2.toFixed(2));
        return (n > 0 ? "+" : "") + n + suffix;
      }
      function diff(now, then, unit) {
        if (!Number.isFinite(now) || !Number.isFinite(then)) return "—";
        if (unit === "%" || unit === "个百分点") return signed(now - then, " 个百分点");
        if (unit === "‰") return signed(now - then, "‰");
        if (then <= 0 || now < 0) return "—";
        return signed((now - then) * 100 / then, "%");
      }
      function changes(g, s, i) {
        const empty = { yoy: "—", mom: "—" };
        if (isPartial(g, i) || s.data[i] == null) return empty;
        const previous = (n) => {
          const k = i - n;
          if (k >= 0) return isPartial(g, k) ? null : s.data[k];
          if (!s.prior) return null;
          return s.prior[s.prior.length + k];
        };
        const v = s.data[i];
        const annualBase = s.yearBase ? s.yearBase[i] : previous(g.annual ? 1 : 12);
        if (g.annual && (s.name === "常住人口增量" || s.name === "迁移及统计调整残差")) {
          return { yoy: Number.isFinite(annualBase) ? signed(v - annualBase, " 万人") : "—", mom: "—" };
        }
        return {
          yoy: s.official && s.official[i] != null ? signed(s.official[i], "%") : diff(v, annualBase, g.unit),
          mom: g.annual || s.breakAt === g.labels[i] ? "—" : diff(v, previous(1), g.unit)
        };
      }
      module.exports = { changes, diff };
    }
  });

  // static/macro/miniapp/previous.js
  var require_previous = __commonJS({
    "static/macro/miniapp/previous.js"(exports, module) {
      module.exports = {
        area: [10746, 21869, 28262, 35315, 45851, 51560, 57304, 65835, 71982, 78702],
        growth: [-5.1, -3, -2.8, -2.9, -3.5, -4, -4.7, -5.5, -6.8, -7.8],
        links: [
          "https://www.stats.gov.cn/sj/zxfb/202503/t20250317_1959016.html",
          "https://www.stats.gov.cn/sj/zxfb/202504/t20250416_1959323.html",
          "https://www.stats.gov.cn/sj/zxfb/202505/t20250519_1959865.html",
          "https://www.stats.gov.cn/zwfwck/sjfb/202506/t20250616_1960170.html",
          "https://www.stats.gov.cn/zwfwck/sjfb/202507/t20250715_1960410.html",
          "https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202508/t20250815_1960787.html",
          "https://www.stats.gov.cn/xxgk/sjfb/zxfb2020/202509/t20250915_1961183.html",
          "https://www.stats.gov.cn/sj/zxfb/202510/t20251020_1961609.html",
          "https://www.stats.gov.cn/zwfwck/sjfb/202511/t20251114_1961853.html",
          "https://www.stats.gov.cn/sj/zxfbhjd/202512/t20251215_1962072.html"
        ]
      };
    }
  });

  // static/macro/miniapp/finance.js
  var require_finance = __commonJS({
    "static/macro/miniapp/finance.js"(exports, module) {
      module.exports = [
        ["2015-01", 153978.59, 124271022e-2, 348109.5, null, null],
        ["2015-02", 155843.61, 125738048e-2, 334439.22, null, null],
        ["2015-03", 157513.22, 127533278e-2, 337210.52, null, null],
        ["2015-04", 159081.11, 128077914e-2, 336388.24, null, null],
        ["2015-05", 161144.22, 130735763e-2, 343085.86, null, null],
        ["2015-06", 164051.75, 133337536e-2, 356082.86, null, null],
        ["2015-07", 166840.48, 135321092e-2, 353122.19, null, null],
        ["2015-08", 169695.39, 135690798e-2, 362793.73, null, null],
        ["2015-09", 172949.66, 135982406e-2, 364416.9, null, null],
        ["2015-10", 174947.37, 13610207e-1, 375806.45, null, null],
        ["2015-11", 178224.97, 137395601e-2, 387618.32, null, null],
        ["2015-12", 181207.77, 139227811e-2, 400953.44, null, null],
        ["2016-01", 186064.6, 141631955e-2, 412685.64, 13.97, 18.551],
        ["2016-02", 187884.67, 142461868e-2, 392504.7, 13.301, 17.362],
        ["2016-03", 192258.66, 144619803e-2, 411581.31, 13.398, 22.055],
        ["2016-04", 196538.98, 144520959e-2, 413504.84, 12.838, 22.925],
        ["2016-05", 201820.19, 146169511e-2, 424250.7, 11.805, 23.657],
        ["2016-06", 207480.48, 149049183e-2, 443643.7, 11.783, 24.59],
        ["2016-07", 212253.07, 149155872e-2, 442934.43, 10.224, 25.434],
        ["2016-08", 217539.49, 151098291e-2, 454543.6, 11.355, 25.29],
        ["2016-09", 223252.51, 15163605e-1, 454340.25, 11.512, 24.676],
        ["2016-10", 228143.56, 15194854e-1, 465446.65, 11.643, 23.853],
        ["2016-11", 233835.61, 153043206e-2, 475405.54, 11.389, 22.648],
        ["2016-12", 238094.29, 155006667e-2, 486557.24, 11.333, 21.35],
        ["2017-01", 244428.74, 158419456e-2, 472526.45, 11.853, 14.5],
        ["2017-02", 248232.35, 1589857, 476527.6, 11.599, 21.407],
        ["2017-03", 252736.57, 160793898e-2, 488770.09, 11.184, 18.754],
        ["2017-04", 257177.19, 160391884e-2, 490180.42, 10.982, 18.543],
        ["2017-05", 261503.19, 160974077e-2, 496389.78, 10.128, 17.004],
        ["2017-06", 266358.29, 163949705e-2, 510228.17, 9.997, 15.009],
        ["2017-07", 270902.57, 163634111e-2, 510484.58, 9.707, 15.251],
        ["2017-08", 275372.76, 16529473e-1, 518113.93, 9.395, 13.986],
        ["2017-09", 280137.9, 166366605e-2, 517863.04, 9.714, 13.981],
        ["2017-10", 283847.61, 166244996e-2, 525977.19, 9.409, 13.005],
        ["2017-11", 288025.4, 167915664e-2, 535565.05, 9.718, 12.654],
        ["2017-12", 291152.93, 169023531e-2, 543790.15, 9.043, 11.763],
        ["2018-01", 297221.92, 172081446e-2, 543247.13, 8.624, 14.967],
        ["2018-02", 300441.91, 172907012e-2, 517035.99, 8.756, 8.501],
        ["2018-03", 304174.4, 173985948e-2, 523540.07, 8.204, 7.114],
        ["2018-04", 307717.14, 173768373e-2, 525447.77, 8.34, 7.195],
        ["2018-05", 311640.24, 174306379e-2, 526276.72, 8.282, 6.021],
        ["2018-06", 316326.23, 177017837e-2, 543944.71, 7.971, 6.608],
        ["2018-07", 320901.87, 177619611e-2, 536624.29, 8.547, 5.121],
        ["2018-08", 325316.44, 178867043e-2, 538324.64, 8.211, 3.901],
        ["2018-09", 329658.59, 180166558e-2, 538574.08, 8.295, 3.999],
        ["2018-10", 333388.09, 17955616e-1, 540128.37, 8.007, 2.69],
        ["2018-11", 337778.73, 181317507e-2, 543498.66, 7.981, 1.481],
        ["2018-12", 340844.65, 182674422e-2, 551685.91, 8.076, 1.452],
        ["2019-01", 351172.01, 186593533e-2, 545638.46, 8.433, 0.44],
        ["2019-02", 353398.17, 186742745e-2, 527190.48, 8.002, 1.964],
        ["2019-03", 358007.72, 188941214e-2, 547575.54, 8.596, 4.591],
        ["2019-04", 362172.81, 188467033e-2, 540614.6, 8.459, 2.886],
        ["2019-05", 366850.08, 18911537e-1, 544355.64, 8.496, 3.435],
        ["2019-06", 371740.77, 192136019e-2, 567696.18, 8.54, 4.367],
        ["2019-07", 376157.79, 191941082e-2, 553043.11, 8.063, 3.06],
        ["2019-08", 380698.11, 193549243e-2, 556798.09, 8.208, 3.432],
        ["2019-09", 385607.02, 195225049e-2, 557137.95, 8.358, 3.447],
        ["2019-10", 389193.64, 194560055e-2, 558143.92, 8.356, 3.335],
        ["2019-11", 393882.84, 196142956e-2, 562486.52, 8.177, 3.494],
        ["2019-12", 398719.35, 198648882e-2, 576009.15, 8.745, 4.409],
        ["2020-01", 424839.29, 202306649e-2, 545531.79, 8.421, -0.02],
        ["2020-02", 425210.33, 203083042e-2, 552700.73, 8.75, 4.839],
        ["2020-03", 429932.15, 208092341e-2, 575050.29, 10.136, 5.018],
        ["2020-04", 434321.54, 209353383e-2, 570150.48, 11.082, 5.463],
        ["2020-05", 438983.16, 210018374e-2, 581111.06, 11.053, 6.752],
        ["2020-06", 445357.14, 213494866e-2, 604317.97, 11.117, 6.451],
        ["2020-07", 451424.43, 212545846e-2, 591192.64, 10.735, 6.898],
        ["2020-08", 456995.01, 213683691e-2, 601289.1, 10.403, 7.991],
        ["2020-09", 463312.33, 21640848e-1, 602312.12, 10.851, 8.108],
        ["2020-10", 467371.15, 214972042e-2, 609182.41, 10.491, 9.144],
        ["2020-11", 472419.72, 217200255e-2, 618632.17, 10.736, 9.982],
        ["2020-12", 476801.57, 218679589e-2, 625580.99, 10.083, 8.606],
        ["2021-01", 486536.32, 221304733e-2, 625563.81, 9.391, 14.67],
        ["2021-02", 490649.02, 223603026e-2, 593487.46, 10.104, 7.38],
        ["2021-03", 496879.18, 227648845e-2, 616113.17, 9.398, 7.141],
        ["2021-04", 501797.33, 226210712e-2, 605421.89, 8.052, 6.186],
        ["2021-05", 506223.59, 227553807e-2, 616828.32, 8.349, 6.146],
        ["2021-06", 511389.74, 231778836e-2, 637479.36, 8.564, 5.487],
        ["2021-07", 515364.04, 230215382e-2, 620367.05, 8.313, 4.935],
        ["2021-08", 519623.14, 231226768e-2, 626658.69, 8.21, 4.219],
        ["2021-09", 524283.79, 23428297e-1, 624645.68, 8.26, 3.708],
        ["2021-10", 528504.74, 233616048e-2, 626082.12, 8.673, 2.774],
        ["2021-11", 534325.56, 235601276e-2, 637482.04, 8.472, 3.047],
        ["2021-12", 537847.24, 238289956e-2, 647443.35, 8.968, 3.495],
        ["2022-01", 545238.38, 243102272e-2, 613859.35, 9.85, -1.871],
        ["2022-02", 544779.86, 24414889e-1, 621612.11, 9.189, 4.739],
        ["2022-03", 548470.78, 249768834e-2, 645063.8, 9.717, 4.699],
        ["2022-04", 548157.06, 24997109e-1, 636139.01, 10.504, 5.074],
        ["2022-05", 549204.54, 252702615e-2, 645107.52, 11.052, 4.585],
        ["2022-06", 553445.11, 25814512e-1, 674374.81, 11.376, 5.788],
        ["2022-07", 554930.72, 257807857e-2, 661832.33, 11.986, 6.684],
        ["2022-08", 557588.22, 259506827e-2, 664604.85, 12.23, 6.055],
        ["2022-09", 561059.41, 262660092e-2, 664535.17, 12.112, 6.386],
        ["2022-10", 561391.57, 261291457e-2, 662140.99, 11.847, 5.759],
        ["2022-11", 563494.14, 264700848e-2, 667042.61, 12.351, 4.637],
        ["2022-12", 565341.59, 266432084e-2, 671674.76, 11.81, 3.743],
        ["2023-01", 570611.7, 273807206e-2, 655214.16, 12.63, 6.737],
        ["2023-02", 571475.2, 275524923e-2, 657938.74, 12.851, 5.844],
        ["2023-03", 577823.02, 281456631e-2, 678059.63, 12.687, 5.115],
        ["2023-04", 576667.11, 280846934e-2, 669761.55, 12.352, 5.285],
        ["2023-05", 578350.68, 282050468e-2, 675252.98, 11.614, 4.673],
        ["2023-06", 583008.29, 287302383e-2, 695595.48, 11.295, 3.147],
        ["2023-07", 582336.5, 285403156e-2, 677218.92, 10.704, 2.325],
        ["2023-08", 583938.09, 286934325e-2, 679588.35, 10.569, 2.254],
        ["2023-09", 589372.86, 289665911e-2, 678443.65, 10.282, 2.093],
        ["2023-10", 590079.82, 288227607e-2, 674696.07, 10.309, 1.896],
        ["2023-11", 592410.81, 291201422e-2, 675903.41, 10.012, 1.328],
        ["2023-12", 593887.32, 292271333e-2, 680542.52, 9.698, 1.32],
        ["2024-01", 600230.43, 29762502e-1, 694197.88, 8.699, 5.95],
        ["2024-02", 599192.23, 299557297e-2, 665916.09, 8.722, 1.212],
        ["2024-03", 603708.3, 304795216e-2, 685808.9, 8.292, 1.143],
        ["2024-04", 602042.05, 301194198e-2, 660065.69, 7.245, -1.448],
        ["2024-05", 602555.94, 301850673e-2, 646842.47, 7.02, -4.207],
        ["2024-06", 605783.76, 305016154e-2, 660610.52, 6.166, -5.029],
        ["2024-07", 605820.16, 303306078e-2, 632296.54, 6.273, -6.633],
        ["2024-08", 607067.71, 305046127e-2, 630238.09, 6.312, -7.262],
        ["2024-09", 609308.96, 309479824e-2, 628236.54, 6.84, -7.4],
        ["2024-10", 610416.7, 309709201e-2, 633357.47, 7.453, -6.127],
        ["2024-11", 613481.98, 311958727e-2, 650904.16, 7.128, -3.699],
        ["2024-12", 616471.63, 31353223e-1, 670959.41, 7.274, -1.408],
        ["2025-01", 620918.39, 318524718e-2, 112445745e-2, 7.022, 0.387],
        ["2025-02", 619767.96, 320517324e-2, 109437001e-2, 6.997, 0.111],
        ["2025-03", 624815.02, 326055457e-2, 11348631e-1, 6.975, 1.56],
        ["2025-04", 623583.59, 325173932e-2, 109140733e-2, 7.962, 1.518],
        ["2025-05", 624330.43, 325783811e-2, 108914765e-2, 7.929, 2.326],
        ["2025-06", 627686.1, 330286817e-2, 113949408e-2, 8.285, 4.62],
        ["2025-07", 626620.33, 329942906e-2, 111058692e-2, 8.782, 5.589],
        ["2025-08", 626818.63, 331983144e-2, 11122557e-1, 8.83, 5.961],
        ["2025-09", 629317.25, 335377103e-2, 113145507e-2, 8.368, 7.205],
        ["2025-10", 628549.15, 335131231e-2, 111996273e-2, 8.208, 6.169],
        ["2025-11", 628644.18, 336989052e-2, 112886664e-2, 8.024, 4.876],
        ["2025-12", 628750.28, 340294806e-2, 11551465e-1, 8.536, 3.78],
        ["2026-01", 632218.42, 347186039e-2, 117968052e-2, 8.998, 4.911],
        ["2026-02", 630404.2, 349215991e-2, 115925882e-2, 8.954, 5.929],
        ["2026-03", 633357.25, 353863653e-2, 119320299e-2, 8.529, 5.141],
        ["2026-04", 629948.95, 353042521e-2, 114583373e-2, 8.57, 4.987],
        ["2026-05", 629377.74, 353668892e-2, 114889141e-2, 8.559, 5.485],
        ["2026-06", 630962.1, 356710843e-2, 118477553e-2, 8, 3.974],
        ["2026-07", 629759.95, 355507724e-2, 1154623, 7.748, 3.965],
        ["2026-08", 628937.71, 35680836e-1, 115774143e-2, 7.478, 4.09],
        ["2026-09", 629811.86, 35962897e-1, 116756384e-2, 7.231, 3.191],
        ["2026-10", 628249.13, 359055061e-2, 116895997e-2, 7.139, 4.375],
        ["2026-11", 627091.85, 361043985e-2, 117674212e-2, 7.138, 4.241]
      ];
    }
  });

  // static/macro/miniapp/market.js
  var require_market = __commonJS({
    "static/macro/miniapp/market.js"(exports, module) {
      var national = require_national_housing();
      var { changes } = require_changes();
      var previous = require_previous();
      var finance = require_finance();
      var palette = ["#69e6c4", "#ffc181", "#c5afff"];
      function fmt3(v, digits2 = 0) {
        if (v == null || !Number.isFinite(v)) return "—";
        const parts = Number(v.toFixed(digits2)).toString().split(".");
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        return parts.join(".");
      }
      function point(labels2, series, unit, bar, digits2, caption, notes, source) {
        return {
          labels: labels2,
          series: series.map((s, i) => Object.assign({ color: palette[i] }, s)),
          unit,
          bar,
          digits: digits2,
          caption,
          notes,
          source
        };
      }
      function country(metric2) {
        const cumulative = metric2 === 1, yoy = metric2 === 2;
        const source = national.map((r, i) => {
          const prev = national[i - 1];
          return Object.assign({}, r, {
            new: prev ? r.newArea - prev.newArea : null,
            used: prev && prev.usedArea != null && r.usedArea != null ? r.usedArea - prev.usedArea : null
          });
        }).slice(metric2 === 0 ? 1 : 0);
        const series = ["new", "used"].map((field, i) => ({
          name: i ? "二手房网签" : "新建商品房销售",
          official: cumulative ? source.map((r) => r[field + "YoY"]) : null,
          yearBase: i || cumulative ? null : yoy ? previous.growth : previous.area.slice(1).map((v, k) => v - previous.area[k]),
          data: source.map((r) => r[field + (cumulative ? "Area" : yoy ? "YoY" : "")])
        }));
        const g = point(
          source.map((r) => "2026-" + String(r.month).padStart(2, "0")),
          series,
          yoy ? "%" : "万㎡",
          !yoy,
          yoy ? 1 : 0,
          metric2 === 0 ? "相邻累计差 · 二手房从 9 月起" : "二手房从 1–8 月累计值起",
          "国家统计局 · 新建商品房含非住宅，二手房按网签面积统计。单月为相邻累计值之差，可能包含修订。单月同比按两年发布面积复算，累计同比取官方可比口径。累计环比比较相邻两次累计值。缺少相邻期时保留空白。",
          source.map((r) => r.source)
        );
        g.table = source.map((r) => [
          ["新建商品房", fmt3(r.newArea), fmt3(r.newYoY, 1) + "%"],
          ["其中住宅", fmt3(r.resArea), fmt3(r.resYoY, 1) + "%"],
          ["二手房网签", fmt3(r.usedArea), r.usedYoY == null ? "—" : fmt3(r.usedYoY, 1) + "%"]
        ]);
        return g;
      }
      function loans(metric2, months = 12) {
        const current = finance.slice(-months);
        const field = (r, i) => i === 6 ? +(r[4] - r[5]).toFixed(3) : i >= 4 ? r[i] : r[i] / 1e4;
        const prev = finance.slice(-months - 12, -months);
        const row = (r) => r[0].replace("-", ".");
        const fields2 = [
          [[1, "住户中长期贷款"]],
          [
            [2, "M2"],
            [3, "M1"]
          ],
          [
            [4, "M2 同比"],
            [5, "M1 同比"]
          ],
          [[6, "M2 同比 − M1 同比"]]
        ][metric2];
        return point(
          current.map((r) => r[0]),
          fields2.map(([i, name]) => ({
            name,
            official: i === 2 || i === 3 ? current.map((r) => r[i + 2]) : null,
            breakAt: i === 3 ? "2025-01" : "",
            data: current.map((r) => field(r, i)),
            prior: prev.map((r) => field(r, i))
          })),
          ["万亿元", "万亿元", "%", "个百分点"][metric2],
          false,
          metric2 < 2 ? 2 : 3,
          row(current[0]) + "–" + row(current[current.length - 1]),
          "按人民银行月末余额复算增速，可能与官方可比同比不同。2025 年起 M1 扩大口径，修订当月不算余额环比，2025 年同比使用回溯基数。剪刀差为 M2 同比减 M1 同比。"
        );
      }
      var changeCache = /* @__PURE__ */ new WeakMap();
      function cachedChanges(g, s, index2) {
        let perChart = changeCache.get(g);
        if (!perChart) {
          perChart = /* @__PURE__ */ new WeakMap();
          changeCache.set(g, perChart);
        }
        let values = perChart.get(s);
        if (!values) {
          values = [];
          perChart.set(s, values);
        }
        if (!values[index2]) values[index2] = changes(g, s, index2);
        return values[index2];
      }
      function focus2(g, i) {
        const index2 = Math.max(0, Math.min(g.labels.length - 1, i));
        return {
          index: index2,
          refId: g.refIds?.[index2] || "",
          sourceYear: g.labels[index2].slice(0, 4),
          stamp: g.stamps?.[index2] || g.labels[index2].replace("-", ".") + (g.annual ? " 年" : ""),
          incomplete: !!(g.partial && index2 === g.labels.length - 1 || g.firstPartial && index2 === 0),
          legend: g.series.map((s) => ({
            name: s.name,
            color: s.color,
            value: g.missingVolume && s.data[index2] == null ? "无样本" : fmt3(s.data[index2], g.digits),
            change: cachedChanges(g, s, index2),
            n: !g.bar && s.counts ? s.counts[index2] : null
          })),
          table: g.table ? g.table[index2] : []
        };
      }
      function spark(data, breakIndex = -1) {
        const valid = data.filter((x) => x != null);
        const min = Math.min(...valid), range = Math.max(...valid) - min || 1;
        const dx = 126 / (data.length - 1), lines = [];
        for (let i = 1; i < data.length; i++) {
          if (i === breakIndex || data[i] == null || data[i - 1] == null) continue;
          const dy = (data[i - 1] - data[i]) * 46 / range;
          lines.push(
            "left:" + (i - 1) * dx + "rpx;top:" + (49 - (data[i - 1] - min) * 46 / range) + "rpx;width:" + (Math.sqrt(dx * dx + dy * dy) + 1) + "rpx;transform:rotate(" + Math.atan2(dy, dx) + "rad)"
          );
        }
        return lines;
      }
      module.exports = { country, loans, focus: focus2, fmt: fmt3, spark };
    }
  });

  // static/explorer/mortgage.js
  var require_mortgage = __commonJS({
    "static/explorer/mortgage.js"(exports, module) {
      "use strict";
      function isNumber(value2) {
        return typeof value2 === "number" && isFinite(value2);
      }
      function monthlyPayment(loan, monthlyRate, months, mode) {
        if (mode === "principal") {
          return loan / months + loan * monthlyRate;
        }
        if (monthlyRate === 0) {
          return loan / months;
        }
        return loan * monthlyRate / -Math.expm1(-months * Math.log1p(monthlyRate));
      }
      function mortgage(options) {
        if (!options || typeof options !== "object") {
          throw new RangeError("Invalid options");
        }
        var price2 = options.price;
        var down = options.down;
        var rate = options.rate;
        var years = options.years;
        var income = options.income;
        var mode = options.mode;
        if (!isNumber(price2) || price2 <= 0 || !isNumber(down) || down < 0 || down > 100 || !isNumber(rate) || rate < 0 || !isNumber(years) || years <= 0 || Math.floor(years) !== years || !isNumber(income) || income <= 0 || mode !== "equal" && mode !== "principal") {
          throw new RangeError("Invalid input");
        }
        var total = price2 * 1e4;
        var months = years * 12;
        if (!isFinite(total) || !isFinite(months)) {
          throw new RangeError("Input out of range");
        }
        var cash = total * down / 100;
        var loan = total - cash;
        var monthlyRate = rate / 1200;
        var first = loan === 0 ? 0 : monthlyPayment(loan, monthlyRate, months, mode);
        var last = first;
        var interest = 0;
        if (mode === "principal") {
          last = loan === 0 ? 0 : loan / months * (1 + monthlyRate);
          interest = loan * monthlyRate * (months + 1) / 2;
        } else if (monthlyRate !== 0) {
          interest = first * months - loan;
        }
        var stress = loan === 0 ? 0 : monthlyPayment(loan, (rate + 1) / 1200, months, mode);
        return {
          cash,
          loan,
          first,
          last,
          interest,
          ratio: first / income * 100,
          stress
        };
      }
      module.exports = mortgage;
    }
  });

  // static/explorer/plan.js
  var require_plan = __commonJS({
    "static/explorer/plan.js"(exports, module) {
      var mortgage = require_mortgage();
      var fields2 = [
        ["price", "房屋总价", "万元", 400, 0.01, 1e6],
        ["down", "首付比例", "%", 30, 0, 100],
        ["years", "贷款期限", "年", 30, 1, 40],
        ["rate", "贷款年利率", "%", 3, 0, 30],
        ["income", "家庭月收入", "元", 3e4, 1, 1e8],
        ["cash", "现有资金", "万元", 150, 0, 1e7],
        ["fees", "购入费用", "万元", 5, 0, 1e6],
        ["debt", "其他月供", "元", 0, 0, 1e8],
        ["spend", "每月生活支出", "元", 8e3, 0, 1e8],
        ["maintenance", "每月持有费用", "元", 400, 0, 1e7],
        ["rent", "可比月租", "元", 6500, 0, 1e7],
        ["period", "比较年限", "年", 5, 1, 40],
        ["interest", "现金年收益", "%", 2, 0, 30],
        ["appreciate", "房价年变化", "%", 0, -50, 50],
        ["raise", "租金年变化", "%", 0, -50, 50],
        ["saleFee", "卖出费用率", "%", 2, 0, 100]
      ].map(([key, label, unit, value2, min, max]) => ({ key, label, unit, value: value2, min, max }));
      function calc2(form) {
        const x = { mode: form.mode };
        for (const f of fields2) {
          const raw = String(form[f.key]);
          const v = Number(raw);
          if (!/^-?\d+(\.\d{0,4})?$/.test(raw) || v < f.min || v > f.max || f.unit === "年" && !Number.isInteger(v))
            throw new Error(
              f.label + "需在 " + f.min + " 至 " + f.max + " 之间" + (f.unit === "年" ? "，按整年填写" : "")
            );
          x[f.key] = v;
        }
        const m = mortgage(x);
        let owner = x.cash * 1e4 - m.cash - x.fees * 1e4, tenant = x.cash * 1e4;
        const buffer = owner;
        let balance = m.loan;
        let shortage = owner < 0 ? "购入时资金不足" : "";
        const flow = x.income - x.spend - x.debt;
        for (let t = 0; t < x.period * 12; t++) {
          const charge = balance * x.rate / 1200;
          const pay = t >= x.years * 12 ? 0 : x.mode === "equal" ? m.first : m.loan / (x.years * 12) + charge;
          balance = t + 1 >= x.years * 12 ? 0 : Math.max(0, balance + charge - pay);
          owner += Math.max(0, owner) * x.interest / 1200 + flow - pay - x.maintenance;
          tenant += Math.max(0, tenant) * x.interest / 1200 + flow - x.rent * Math.pow(1 + x.raise / 100, Math.floor(t / 12));
          if (!shortage && (owner < 0 || tenant < 0))
            shortage = "第 " + (t + 1) + " 个月" + (owner < 0 ? "买房" : "租房") + "现金不足";
        }
        const equity = x.price * 1e4 * Math.pow(1 + x.appreciate / 100, x.period) * (1 - x.saleFee / 100) - balance;
        return Object.assign({}, m, {
          buffer,
          remaining: flow - m.first - x.maintenance,
          shortage,
          owner: owner + equity,
          tenant,
          difference: owner + equity - tenant
        });
      }
      module.exports = { fields: fields2, calc: calc2 };
    }
  });

  // static/public-download.js
  globalThis.readPublicSnapshot = async function(path, sha, primary) {
    const local = new AbortController();
    const run = () => primary(local.signal);
    if (!["liyongzhi.xyz", "muziyongshixin.github.io"].includes(globalThis.location?.hostname) || !/^data\/(transactions\.sqlite3|(?:bj|sh)-explorer\.json)\.gz$/.test(path) || !/^[a-f0-9]{64}$/.test(sha) || !globalThis.crypto?.subtle || !Promise.any) return run();
    const other = new AbortController();
    let delay, deadline, start2;
    const ready = new Promise((resolve) => {
      start2 = resolve;
      delay = setTimeout(resolve, 1250);
    });
    const mirror = async () => {
      await ready;
      if (other.signal.aborted) throw Error("cancelled");
      deadline = setTimeout(() => other.abort(), 6e4);
      const response = await fetch(
        "https://raw.githubusercontent.com/muziyongshixin/beijing-housing-dashboard/main/docs/" + path,
        { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal: other.signal }
      );
      if (response.status !== 200) throw Error("snapshot_unavailable");
      const bytes = new Uint8Array(await response.arrayBuffer());
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      if (Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("") !== sha)
        throw Error("snapshot_mismatch");
      return bytes;
    };
    try {
      return await Promise.any([run().catch((error) => {
        start2();
        throw error;
      }), mirror()]);
    } catch (error) {
      throw error.errors?.[0] || error;
    } finally {
      clearTimeout(delay);
      clearTimeout(deadline);
      local.abort();
      other.abort();
      start2();
    }
  };

  // static/explorer/member.js
  var unmetered = (user) => user.is_admin === true || user.tier === "paid" && user.unlimited_views === true && Date.parse(user.expires_at) > Date.now();
  var metered = (user) => user.tier === "paid" && user.unlimited_views === false && Date.parse(user.expires_at) > Date.now() && Number(user.remaining_views) > 0;
  function memberIndexes(rpc) {
    let generation = 0;
    const active2 = /* @__PURE__ */ new Map(), ready = /* @__PURE__ */ new Map();
    function reset() {
      ++generation;
      ready.clear();
      active2.clear();
    }
    async function load(summary, automatic) {
      const type = summary ? "city" : "homes";
      if (ready.has("homes")) return ready.get("homes");
      if (ready.has(type)) return ready.get(type);
      if (!active2.has(type)) {
        const ticket = generation;
        const task = (async () => {
          const response = await rpc(automatic ? "housing_bj_latest" : "housing_bj_summary", { p_section: type });
          if (ticket !== generation) throw Error("session_changed");
          if (response?.error || !response?.snapshot) throw Error(response?.error || "snapshot_unavailable");
          const binary = atob(response.snapshot);
          const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
          const body = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")));
          const obj = await body.json();
          if (ticket !== generation) throw Error("session_changed");
          if (obj.city !== "bj" || obj.last !== response.through || obj.last <= "2026-01-01" || !obj.regions?.["全市"] || !obj.windows?.length || !summary && !obj.homes?.length)
            throw Error("snapshot_unavailable");
          if (!summary) obj.map = new Map(obj.homes.map((h) => [h[0], h]));
          obj.latest = true;
          obj.revision = response.revision;
          ready.set(type, obj);
          return obj;
        })().finally(() => {
          if (ticket === generation) active2.delete(type);
        });
        active2.set(type, task);
      }
      return active2.get(type);
    }
    async function trend(place, index2) {
      const ticket = generation;
      const r = await rpc("housing_bj_summary", {
        p_section: "trend",
        p_district: place.district,
        p_business_area: place.business_area,
        p_community: place.community
      });
      if (ticket !== generation) throw Error("session_changed");
      if (r?.through !== index2.last || r?.revision !== index2.revision || !r?.months || !Number.isSafeInteger(r.new_count) || r.new_count < 0) throw Error("snapshot_unavailable");
      return r;
    }
    return { reset, load, trend, catalog: () => ready.get("homes") };
  }
  function membership(user, context, summary) {
    const signed = user.tier !== "free";
    const member = user.tier === "paid";
    const full = unmetered(user);
    const detail = context === "detail", city = context === "city", homes = context === "homes";
    const cta = (action, label) => `<button data-action="${action}">${label} <span aria-hidden="true">›</span></button>`;
    const wrap = (title2, text, button2 = "", style = "") => `<div class="z-pass ${style}"><div><strong>${title2}</strong><p>${text}</p></div>${button2}</div>`;
    if (full) {
      if (detail) return wrap("已开通最新成交", "查看北京成交至 2026-11-09，不扣次数。", cta("unlock", "重试"), "is-current");
      return wrap("北京成交更新至 2026-11-09", homes ? "榜单统计至10月，点进小区可看11月成交。" : "11月仅含1至9日，统计截至10月", city ? cta("market", "市场报告") : "", "is-current");
    }
    if (metered(user)) {
      const remain = `<span data-member-quota>${Math.max(0, Math.trunc(Number(user.remaining_views)))}</span>`;
      if (detail && summary?.new_count === 0) return wrap("暂无新增成交", "2026 年 1 月 2 日起暂无新记录，本次未扣次数。", "", "is-member");
      if (detail) return wrap(
        summary ? `新增 ${summary.new_count} 笔成交 · 截至 2026-11-09` : "会员可查至 2026-11-09",
        `剩余 ${remain} 次，查看走势不扣次。`,
        cta("unlock", "查看最新逐套成交 · 1 次"),
        "is-member"
      );
      if (homes) return wrap("会员榜单 · 统计至 2026 年 10 月", `剩余 ${remain} 次。看榜单和走势不扣次，逐套成交可查至 11 月 9 日。`, "", "is-member");
      if (city) return wrap("北京成交更新至 2026-11-09", "全市和各区行情不扣次。11 月仅含 1 至 9 日，涨跌统计至 10 月。", cta("market", "去市场分析"), "is-member");
      return wrap("北京成交更新至 2026-11-09", "行情、榜单和走势不扣次，最新逐套成交和完整报告按次查看。", cta("bjCity", "看最新行情"), "is-member");
    }
    const headline = member ? "会员次数已用完" : "北京成交更新至 2026-11-09";
    const instructions = member ? "续费后兑换会员码，继续查看最新数据" : signed ? "在账号页兑换会员码，查看最新数据" : "登录并兑换会员码，查看最新数据";
    return wrap(headline, instructions, cta("contact", member ? "续费会员" : "购买会员"), "is-offer");
  }

  // static/explorer/trend.js
  var import_chart = __toESM(require_chart());
  var import_market = __toESM(require_market());

  // static/detail-math.mjs
  function quantile(values, metric2 = "median") {
    const a = values.filter(Number.isFinite).sort((a2, b) => a2 - b);
    if (!a.length) return null;
    if (metric2 === "mean") return a.reduce((x, y) => x + y, 0) / a.length;
    if (metric2 === "min") return a[0];
    if (metric2 === "max") return a.at(-1);
    const i = (a.length - 1) * (metric2 === "p30" ? 0.3 : metric2 === "p60" ? 0.6 : 0.5), lo = Math.floor(i), hi = Math.ceil(i);
    return a[lo] + (a[hi] - a[lo]) * (i - lo);
  }
  function monthShift(month, n) {
    const [y, m] = month.split("-").map(Number), v = y * 12 + m - 1 + n;
    return `${Math.floor(v / 12)}-${String((v % 12 + 12) % 12 + 1).padStart(2, "0")}`;
  }

  // static/explorer/trend.js
  var periods = ["近6个月", "近1年", "近3年", "近5年", "全部"];
  var labels = ["成交单价", "挂牌单价", "成交总价", "挂牌总价", "议价率", "议价额", "成交周期", "成交量"];
  var units = ["元/㎡", "元/㎡", "万", "万", "%", "万", "天", "笔"];
  var digits = [0, 0, 2, 2, 2, 2, 1, 0];
  var esc = (v) => String(v ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]);
  var pct = (n) => n == null ? "—" : `<span class="${n > 0 ? "z-up" : n < 0 ? "z-down" : ""}">${n > 0 ? "+" : ""}${(0, import_market.fmt)(n, 2)}%</span>`;
  var seg = (names, idx, key = "period", extra = "") => `<div class="z-seg ${extra}">${names.map((name, i) => `<button data-${key}="${i}" aria-pressed="${i === idx}">${esc(name)}</button>`).join("")}</div>`;
  function byMonth(rows) {
    const buckets = {};
    for (const r of rows) {
      const ask = r.listing_price, sale = r.sale_price;
      const item = [r.unit_price, ask ? ask * 1e4 / r.area : null, sale, ask, ask ? 100 * (1 - sale / ask) : null, ask ? ask - sale : null, r.cycle_days > 0 ? r.cycle_days : null];
      (buckets[r.sale_date.slice(0, 7)] ??= []).push(item);
    }
    return Object.fromEntries(Object.entries(buckets).map(([m, group]) => [m, [...group[0].map((_, i) => quantile(group.map((row) => row[i]))), group.length]]));
  }
  var axes = [[0, 1], [2, 3], [4], [7], [6], [5]];
  var observer;
  function releasePlot() {
    observer?.disconnect();
  }
  function plot(host, items, start2, end, { compare = false, partial = false, onMonth, volume = false } = {}) {
    releasePlot();
    const names = compare ? labels : ["单价", "总价", "议价率", "成交量", "周期", "议价额"];
    const colors = ["#69e6c4", "#ffc181", "#c5afff"];
    const months = [];
    for (let m = start2; m <= end; m = monthShift(m, 1)) months.push(m);
    let metric2 = volume ? compare ? 7 : 3 : 0, index2 = months.length - 1 - (partial ? 1 : 0), graph;
    const draw = () => {
      const canvas = host.querySelector("canvas");
      if (canvas?.clientWidth) (0, import_chart.paint)(canvas, canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio, graph, index2);
    };
    function select(i) {
      index2 = Math.max(0, Math.min(i, months.length - 1));
      const pt = (0, import_market.focus)(graph, index2);
      host.querySelector("[data-at]").textContent = pt.stamp + (pt.incomplete ? " · 部分月" : "");
      host.querySelector(".z-values").innerHTML = pt.legend.map((x) => `<div><div class="z-value-title"><i style="background:${x.color}"></i>${esc(x.name)}</div>
      <b>${x.value}</b><small>${esc(graph.unit)}</small><p><span>同比 <strong>${x.change.yoy}</strong></span> <span>环比 <strong>${x.change.mom}</strong></span></p></div>`).join("");
      host.querySelector("[data-prev]").disabled = index2 === 0;
      host.querySelector("[data-next]").disabled = index2 === months.length - 1;
      draw();
    }
    function update() {
      const keys = compare ? [metric2] : axes[metric2], key = keys[0], series = [];
      items.forEach((item) => keys.forEach((k) => {
        const value2 = (m) => item.months[m]?.[k] ?? null;
        series.push({ name: compare ? item.name : labels[k], color: colors[series.length], data: months.map(value2), prior: Array.from({ length: 12 }, (_, i) => value2(monthShift(start2, i - 12))) });
      }));
      graph = { labels: months, unit: units[key], bar: key === 7, series, digits: digits[key], partial, missingVolume: true };
      host.innerHTML = `<div class="z-plot">
     <div class="z-line"><div class="z-stamp"><button data-prev aria-label="上一个月">‹</button><b data-at></b><button data-next aria-label="下一个月">›</button></div>
        <span>${key === 7 ? "按月统计" : "月度中位数"} · ${units[key]}</span></div>
     <div class="z-values" style="--series:${series.length}"></div>
     <canvas tabindex="0" aria-label="${esc(names[metric2])}历史趋势，用左右键选择月份"></canvas>
     <div class="z-line z-caption"><span>${partial ? "末月样本不完整" : "按自然月统计"} · 缺失月份留空</span>${onMonth ? "<button data-month>看本月成交 〉</button>" : "<span>滑动查看各月</span>"}</div>
     ${seg(names, metric2, "metric", compare ? "z-eight" : "")}</div>`;
      host.querySelector("[data-prev]").onclick = () => select(index2 - 1);
      host.querySelector("[data-next]").onclick = () => select(index2 + 1);
      if (onMonth) host.querySelector("[data-month]").onclick = () => onMonth(months[index2]);
      host.querySelectorAll("[data-metric]").forEach((b) => b.onclick = () => {
        metric2 = Number(b.dataset.metric);
        update();
      });
      const canvas = host.querySelector("canvas");
      canvas.onkeydown = (e) => {
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          select(index2 + (e.key === "ArrowLeft" ? -1 : 1));
        }
      };
      canvas.onpointermove = canvas.onpointerdown = (e) => select((0, import_chart.indexAt)(e.clientX - canvas.getBoundingClientRect().left, canvas.clientWidth, months.length));
      select(index2);
    }
    update();
    observer = new ResizeObserver(draw);
    observer.observe(host);
  }

  // static/explorer/review.js
  var delta = (x, y) => x != null && y > 0 ? (x / y - 1) * 100 : null;
  var price = (rows) => quantile(rows.map((r) => r[1]));
  var positive = (x) => Number.isFinite(x) && x > 0 ? x : null;
  var monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
  var index = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5));
  function bedrooms(layout) {
    const found = String(layout || "").match(/(\d+|[一二三四五六七八九十])\s*(?:室|居|房)/);
    if (!found) return 0;
    return Math.min(4, Number(found[1]) || "一二三四五六七八九十".indexOf(found[1]) + 1);
  }
  function summarize(item, name, start2, end, width) {
    const tx = [];
    for (const r of item.transactions || []) {
      const month = String(r.sale_date || "").slice(0, 7);
      if (!monthPattern.test(month) || month < start2 || month > end || !positive(r.unit_price)) continue;
      const ask = positive(r.listing_price), sale = positive(r.sale_price);
      tx.push([
        month,
        r.unit_price,
        positive(r.area),
        bedrooms(r.layout),
        positive(r.cycle_days),
        ask && sale ? (1 - sale / ask) * 100 : null,
        sale
      ]);
    }
    const listed = tx.map((r) => r[5]).filter(Number.isFinite);
    const cycles = tx.map((r) => r[4]).filter(Number.isFinite);
    const firstEnd = monthShift(start2, width - 1), lastStart = monthShift(end, 1 - width);
    const left = tx.filter((r) => r[0] <= firstEnd);
    const right = tx.filter((r) => r[0] >= lastStart);
    const change3 = Math.min(left.length, right.length) >= 3 ? delta(price(right), price(left)) : null;
    const available = (i) => tx.filter((r) => r[i] != null).length >= 3 ? quantile(tx.map((r) => r[i])) : null;
    return {
      name,
      tx,
      n: tx.length,
      observed: new Set(tx.map((r) => r[0])).size,
      unit: price(tx),
      value: available(6),
      size: available(2),
      change: change3,
      gap: quantile(listed),
      gapN: listed.length,
      days: quantile(cycles),
      daysN: cycles.length
    };
  }
  function matched(subject, peers) {
    if (!subject.size) return null;
    const lower = subject.size * 0.85, upper = subject.size * 1.15;
    const band = (r) => r[2] >= lower && r[2] <= upper;
    const freq = /* @__PURE__ */ new Map();
    for (const r of subject.tx.filter(band)) if (r[3]) freq.set(r[3], 1 + (freq.get(r[3]) || 0));
    const mode = Array.from(freq).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    if (!mode) return null;
    const same = (r) => band(r) && r[3] === mode[0];
    const own = subject.tx.filter(same);
    const options = peers.map((p) => ({ name: p.name, items: p.tx.filter(same) })).filter((x) => x.items.length >= 3).sort((a, b) => b.items.length - a.items.length);
    if (own.length < 3 || !options.length) return null;
    const label = mode[0] === 4 ? "四室及以上" : mode[0] + " 室";
    const base = price(own);
    return {
      label: label + " · " + lower.toFixed(1) + "–" + upper.toFixed(1) + " ㎡",
      n: own.length,
      unit: base,
      options: options.map(({ items, name }) => ({ name, n: items.length, unit: price(items), difference: delta(base, price(items)) }))
    };
  }
  function overview(s, months, width) {
    const title2 = `<b>${esc(s.name)} · ${(0, import_market.fmt)(s.n)} 笔</b>`;
    if (s.n < 3) return `<div class="z-stat">${title2}<p class="z-hint">区间样本不足 3 笔，暂不计算中位数与涨跌幅。</p></div>`;
    const coverage = `${s.observed} / ${months} 个月有成交记录`;
    const density = s.observed < Math.ceil(months * 0.75) ? "空白月份仅代表未收录成交" : s.n >= 12 ? "样本较连续" : "样本总量较少";
    const reason = width ? "首尾至少一段不足 3 笔，暂不计算涨跌幅" : "单月不计算区间涨跌幅";
    const gap = s.gapN >= 3 ? (0, import_market.fmt)(s.gap, 2) + "%" : "—";
    const days = s.daysN >= 3 ? (0, import_market.fmt)(s.days, 1) : "—";
    return `<div class="z-stat z-profile">${title2}
    <div class="z-facts">
      <div>单价（元/㎡）<b>${(0, import_market.fmt)(s.unit)}</b></div>
      <div>总价（万）<b>${(0, import_market.fmt)(s.value, 2)}</b></div>
      <div>面积（㎡）<b>${(0, import_market.fmt)(s.size, 2)}</b></div>
      <div>议价率<b>${gap}</b></div>
      <div>周期（天）<b>${days}</b></div>
      <div>单价变化<b>${s.change == null ? "—" : pct(s.change)}</b></div>
    </div>
    <small>${coverage}，${density}。挂牌价有效 ${s.gapN} 笔，周期有效 ${s.daysN} 笔。${s.change == null ? reason + "。" : ""}</small>
  </div>`;
  }
  function comparison(all) {
    const base = all[0];
    const pair = matched(base, all.slice(1));
    if (!pair) return '<p class="z-hint">按首个小区的面积中位数上下 15% 和该范围内最常见的室数筛选，暂时没有双方都达到 3 笔的可比样本。</p>';
    return `<div class="z-stat"><b>相近户型 · ${pair.label}</b>
    <p class="z-hint">${esc(base.name)} ${pair.n} 笔，单价中位数 ${(0, import_market.fmt)(pair.unit)} 元/㎡。${pair.options.map((o) => `${esc(o.name)} ${o.n} 笔，${(0, import_market.fmt)(o.unit)} 元/㎡，首个小区相对该小区 ${pct(o.difference)}。`).join("")}</p>
    <small>按首个小区的面积中位数上下 15% 和该范围内最常见的室数筛选，仅列双方均满 3 笔的组合。楼层、楼龄与成交月份仍可能不同。</small>
  </div>`;
  }
  function review(items, start2, end, city) {
    if (!items?.length || !monthPattern.test(start2) || !monthPattern.test(end) || end < start2) return "";
    const months = index(end) - index(start2) + 1;
    const width = Math.min(months > 60 ? 12 : 3, Math.floor(months / 2));
    const all = items.map((item) => {
      const same = items.some((other) => item !== other && item.name === other.name);
      const name = same ? [item.district, item.areaName, item.name].filter(Boolean).join(" · ") : item.name;
      return summarize(item, name, start2, end, width);
    });
    return `<details class="z-card z-review">
    <summary><b>统计解读</b>　<small>${city === "sh" ? "上海" : "北京"} · ${months} 个完整月</small></summary>
    <p class="z-hint">${esc(start2)} 至 ${esc(end)} · 按区间内可见成交计算中位数。各项有效样本不足 3 笔时留空。</p>
    ${all.map((s) => overview(s, months, width)).join("")}
    ${all.length > 1 ? comparison(all) : ""}
    <small>议价率为挂牌价减成交价后除以挂牌价，负值表示溢价。${width ? `单价变化比较期末与期初各 ${width} 个月的中位数，户型及面积构成也会影响结果。` : ""}</small>
  </details>`;
  }

  // static/explorer/quote-check.mjs
  var finite = (x) => Number.isFinite(x) && x > 0;
  var median = (values) => percentile(values, 0.5);
  function percentile(values, q) {
    if (!values.length) return null;
    const a = values.slice().sort((a2, b) => a2 - b), pos = (a.length - 1) * q, i = Math.floor(pos);
    return a[i] + (a[Math.ceil(pos)] - a[i]) * (pos - i);
  }
  function bedrooms2(layout) {
    const x = String(layout ?? "").trim().match(/^(\d+|[一二三四五六七八九十])\s*(?:室|居|房)/);
    return x ? Math.min(4, Number(x[1]) || "一二三四五六七八九十".indexOf(x[1]) + 1) : 0;
  }
  function level(floor) {
    return String(floor ?? "").trim().match(/^[底低中高顶]/)?.[0] || "";
  }
  function validSale(r) {
    return finite(r.area) && finite(r.unit_price) && finite(r.sale_price) && bedrooms2(r.layout) > 0 && !/车位|车库|商铺|写字楼|办公室|办公楼|商办|底商|储藏室/.test(r.layout) && !/^地下/.test(String(r.floor ?? "").trim()) && Math.abs(r.unit_price * r.area / 1e4 / r.sale_price - 1) <= 0.02;
  }
  function defaultInput(rows, typical2, room, size) {
    const band = size ? size.split(",").map(Number) : null;
    const selected = rows.filter((r) => validSale(r) && (!room || r.layout === room) && (!band || r.area >= band[0] && r.area < band[1]));
    let count = bedrooms2(room) || (!band ? typical2?.rooms : 0);
    if (!count) {
      const freq = [0, 0, 0, 0, 0];
      selected.forEach((r) => freq[bedrooms2(r.layout)]++);
      count = freq.indexOf(Math.max(...freq));
    }
    const mid = room || size || !typical2 ? median(selected.filter((r) => bedrooms2(r.layout) === count).map((r) => r.area)) : typical2.area;
    return { area: mid ? Number(mid.toFixed(2)) : "", rooms: count || "", level: "", tol: 15 };
  }
  function evaluate(rows, input) {
    const { area, rooms: rooms2, level: floor = "", tol = 15, ask = null, bid = null, extra = null } = input;
    if (!finite(area) || area > 2e3 || ![1, 2, 3, 4].includes(rooms2) || !["", "低", "底", "中", "高", "顶"].includes(floor) || ![5, 10, 15].includes(tol) || [ask, bid].some((v) => v != null && (!finite(v) || v > 1e6)) || extra != null && (!Number.isFinite(extra) || extra < 0 || extra > 1e6)) return null;
    const lo = Number((area * (1 - tol / 100)).toFixed(2)), hi = Number((area * (1 + tol / 100)).toFixed(2));
    const eligible = rows.filter(validSale);
    const sizes = eligible.filter((r) => r.area >= lo && r.area <= hi);
    const same = sizes.filter((r) => bedrooms2(r.layout) === rooms2);
    const strict = same.filter((r) => !floor || level(r.floor) === floor).sort((a, b) => b.sale_date.localeCompare(a.sale_date) || Math.abs(a.area - area) - Math.abs(b.area - area));
    const n = strict.length, units2 = strict.map((r) => r.unit_price).sort((a, b) => a - b);
    const mid = n >= 3 ? median(units2) : null;
    const observed = new Set(strict.map((r) => r.sale_date.slice(0, 7))).size;
    const enough = n >= 5 && observed >= 3;
    const result = {
      area,
      rooms: rooms2,
      lo,
      hi,
      floor,
      n,
      observed,
      excluded: rows.length - eligible.length,
      sizeN: sizes.length,
      roomN: same.length,
      unknown: same.filter((r) => !level(r.floor)).length,
      samples: strict.slice(0, 5),
      mid,
      latest: strict[0]?.sale_date,
      sensitivity: n >= 4 ? [median(units2.slice(0, -1)), median(units2.slice(1))] : null,
      range: enough ? [0.25, 0.75].map((q) => percentile(units2, q) * area / 1e4) : null,
      offers: [],
      saving: ask && bid ? ask - bid : null,
      extra
    };
    for (const [title2, total] of [["挂牌", ask], ["意向", bid]]) {
      if (!total) continue;
      const unit = total * 1e4 / area;
      result.offers.push({
        title: title2,
        total,
        unit,
        subtotal: extra != null ? total + extra : null,
        diff: enough ? total - mid * area / 1e4 : null,
        pct: enough ? (unit / mid - 1) * 100 : null,
        lower: enough ? units2.filter((x) => x < unit).length : null
      });
    }
    if (ask && enough) {
      const pairs = strict.filter((t) => finite(t.listing_price));
      const gaps = pairs.map((t) => (1 - t.sale_price / t.listing_price) * 100);
      if (gaps.length >= 5 && new Set(pairs.map((t) => t.sale_date.slice(0, 7))).size >= 3) {
        const want = bid ? 100 * (1 - bid / ask) : 100 * (1 - mid * area / 1e4 / ask);
        result.negotiation = {
          n: gaps.length,
          median: median(gaps),
          want,
          fromBid: !!bid,
          reached: gaps.filter((g) => g + 1e-8 >= want).length
        };
      }
    }
    return result;
  }

  // static/explorer/home-check.js
  var num = (x, d = 1) => Number.isFinite(x) ? (0, import_market.fmt)(x, d) : "—";
  var yuan = (x) => num(x, 0);
  var ratio = (v, w) => (v / w - 1) * 100;
  var change = (v) => Number.isFinite(v) ? (v >= 0.05 ? "+" : "") + (Math.abs(v) < 0.05 ? "0" : num(v)) + "%" : "—";
  var rooms = (n) => n === 4 ? "四室及以上" : n + " 室";
  var money = (x) => num(x) + " 万";
  var personalMoney = (x) => num(x, 2) + " 万";
  var signedMoney = (x) => Math.abs(x) < 0.05 ? "基本持平" : (x > 0 ? "高 " : "低 ") + money(Math.abs(x));
  var when = (a, b) => esc(a.replace("-", ".")) + " – " + esc(b.replace("-", "."));
  var cell = (label, value2, small = "") => `<div><small>${label}</small><strong>${value2}</strong>${small ? `<small>${small}</small>` : ""}</div>`;
  var note = (text) => `<p class="hc-note">${text}</p>`;
  var title = (s, k = "") => `<div class="hc-title"><h3>${s}</h3>${k ? `<small>${k}</small>` : ""}</div>`;
  var card = (content, style = "") => `<section class="hc-card ${style}">${content}</section>`;
  var table = (labels2, rows, cls = "") => `<table class="hc-table ${cls}"><thead><tr>${labels2.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
   <tbody>${rows.map((values) => `<tr>${values.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  var quoteJump = `<button type="button" class="hc-go" data-hc="quote">拿一套报价来比 <span>→</span></button>`;
  var lastDay = (s) => (/* @__PURE__ */ new Date(s + "T00:00:00+08:00")).getTime();
  var dated = (s) => s && Date.now() - lastDay(s) > 120 * 864e5;
  var proportion = (a, b) => b ? num(100 * a / b, 0) + "%" : "—";
  var verdict = (n, match, raw, floor) => {
    if (!match) return n ? "找不到足够的同类成交" : "这段时间没有完整月成交";
    if (match.groups < 2 || match.after < n * 0.25) return "可比房型太少，先看具体成交";
    if (raw * match.change < 0 && Math.abs(raw) >= 1 && Math.abs(match.change) >= 1) return "换成同类房源，涨跌方向反转";
    if (floor && floor.groups >= 2 && floor.change * match.change < 0 && Math.abs(floor.change) >= 1 && Math.abs(match.change) >= 1) return "楼层不同，涨跌结论也不同";
    if (Math.abs(match.change) < 1) return "同类成交单价变化不到 1%";
    if (match.down === match.groups) return match.groups + " 组可比房型的单价全部回落";
    if (match.change < 0 && match.down / match.groups >= 0.65) return "多数可比房型单价回落";
    return match.change > 0 ? "同类房型的涨跌中位数为正" : "同类房型的涨跌中位数为负";
  };
  function movement(m, period) {
    const { dates: [from, to, start2, end], a, b, raw, match: h, floor: f } = m[9].trend;
    const label = period < 2 ? "同比" : "跨年对比";
    const titleText = verdict(b[0], h, raw, f);
    const base = Number.isFinite(raw);
    const explain = !h ? base ? "两期都能计算整体中位数，但同室数、同面积段的成交不够，无法分辨房型变化的影响。" : "两期中至少一期不足 3 笔，暂不计算整体涨跌。" : h.groups < 2 || h.after < b[0] * 0.25 ? `本期 ${b[0]} 笔里只有 ${h.after} 笔能和基期配成 ${h.groups} 组。这个结果只适用于这些组。` : `本期 ${b[0]} 笔中，${h.after} 笔能按室数和每 10 ㎡ 与基期配对。` + (h.down === h.groups ? "" : `${h.groups} 组里有 ${h.down} 组回落。`) + (f && f.groups >= 2 && f.change * h.change > 0 ? "再细分楼层后，整体方向仍一致。" : Math.abs(raw - h.change) >= 3 ? "调整房型构成前后相差 " + num(Math.abs(raw - h.change)) + " 个百分点。" : "未控制楼号、朝向和装修。");
    let detail = table(["成交窗口", "笔数", "单价中位数"], [[when(from, to), a[0], yuan(a[1])], [when(start2, end), b[0], yuan(b[1])]]);
    if (h) detail += `<h4>可比组举例 · 元/㎡</h4>` + table(["户型 / ㎡", "基期", "本期", "变化"], h.examples.map(([r, area, n, k, x, y]) => [
      rooms(r) + `<small>${area}–${area + 10}</small>`,
      yuan(x) + `<small>${n} 笔</small>`,
      yuan(y) + `<small>${k} 笔</small>`,
      change(ratio(y, x))
    ])) + note(`基期 ${h.before} 笔、本期 ${h.after} 笔进入可比组。每期每组至少 2 笔，先算各组单价中位数的涨跌，再取各组涨跌的中位数。面积分档含下限、不含上限。${f ? "再分楼层有 " + f.groups + " 组，分别纳入 " + f.before + " 和 " + f.after + " 笔。" : ""}`);
    return card(`<span class="hc-kicker">${label} · 同类成交</span><h3 class="hc-headline">${titleText}</h3>
    <p class="hc-period">${when(from, to)} → ${when(start2, end)}</p>
    <div class="hc-numbers">${cell("全小区", change(raw), a[0] + " → " + b[0] + " 笔")}${cell("同室数与面积段", change(h?.change), h ? h.groups + " 组" : "未配对")}${cell("再分楼层", change(f?.change), f ? f.groups + " 组" : "未配对")}</div>
    <p>${explain}</p>
    ${m[3] != null && base && Math.abs(raw - m[3]) >= 5 ? note("所选时段首尾各 " + (period === 4 ? 12 : 3) + " 个月相比为 " + change(m[3]) + "，与上方同期比较的时间窗口不同。") : ""}
    <details class="hc-details"><summary>查看两期样本与分组</summary>${detail}</details>`, "hc-move");
  }
  function typical(m, options, o) {
    const x = m[9].typical;
    if (!x) return card(title("哪类房子可以参考？") + `<p>区间内收录 ${m[0]} 笔，没有找到至少 3 笔同室数、相近面积的成交。可以指定目标面积和楼层逐条查。</p>` + quoteJump);
    const peers = options?.map((p) => ({ ...p, name: o.label(p.id) })).filter((p) => p.name) || [];
    const band = `${rooms(x.rooms)} · ${num(x.lo, 2)}–${num(x.hi, 2)} ㎡`;
    const status = x.n < 5 ? "只有 " + x.n + " 笔，不报价格区间" : x.months < 3 ? "成交不足 3 个月，不报价格区间" : "中间一半成交总价";
    const range = x.n >= 5 && x.months >= 3 ? `<strong class="hc-range">${num(x.total[0])}–${num(x.total[2])} <small>万元</small></strong>` : "";
    const stamp = `样本分布在 ${x.months} 个月。最近一笔 ${esc(x.last)}。`;
    return card(`${title("成交较多的房型", x.n + " 笔")}<h4 class="hc-cohort">${band}</h4>
    <p class="hc-range-label">${status}</p>${range}
    <div class="hc-facts">${cell("总价中位数", money(x.total[1]))}${cell("单价中位数", yuan(x.unit[1]) + " 元/㎡")}</div>
    ${note(stamp + (dated(x.last) ? "距今已超过 120 天，需补查新成交。" : ""))}${quoteJump}`, "hc-typical") + card(title("同商圈还有哪些选择？", "同室数 · 同面积范围") + (peers.length ? peerTable(x, peers, o.name) : `<p>${options == null ? "当前仅解锁本小区，未读取其他小区的最新成交。" : "这组条件下，未找到至少 3 笔成交的其他小区。可换较长时段再看。"}</p>`), "hc-peers");
  }
  function peerTable(x, peers, name) {
    const ref = peers.find((p) => (x.unit[1] - p.unit) * (x.total[1] - p.total) < 0 && Math.abs(ratio(x.unit[1], p.unit)) >= 1 && Math.abs(ratio(x.total[1], p.total)) >= 1) || peers[0];
    const pct2 = ratio(x.unit[1], ref.unit), diff = x.total[1] - ref.total;
    const dir = Math.abs(pct2) < 0.05 ? "接近" : (pct2 > 0 ? "高 " : "低 ") + num(Math.abs(pct2)) + "%";
    const row = (p) => [`<b>${esc(p.name)}</b><small>${p.n} 笔</small>`, num(p.area), yuan(p.unit), num(p.total)];
    const list = [row({ name, n: x.n, area: x.area, unit: x.unit[1], total: x.total[1] }), ...peers.map(row)];
    const adjustment = `都按 ${num(x.area, 2)} ㎡ 折算，本小区总价${signedMoney((x.unit[1] - ref.unit) * x.area / 1e4)}。`;
    return `<p class="hc-direct">和 <b>${esc(ref.name)}</b> 相比，所选小区单价中位数${dir}，总价中位数${pct2 * diff < 0 ? "反而" : ""}${signedMoney(diff)}。</p>
    ${table(["小区", "面积 ㎡", "单价 元/㎡", "总价 万"], list, "hc-local")}
    ${note(`表中均为各列中位数。两组面积中位数相差 ${num(Math.abs(x.area - ref.area), 2)} ㎡。${adjustment}各小区楼层、房龄、装修可能不同。`)}`;
  }
  function contracts(m) {
    const terms = m[9].terms;
    if (!terms) return "";
    const { listed, discount, days, slow, cheaper, duration } = terms;
    const gap = listed >= 3 ? `${cheaper} / ${listed} 笔低于挂牌价成交。逐笔拿挂牌价减成交价，差额中位数为 ${money(discount[1])}。` + (listed >= 5 ? `中间一半在 ${num(discount[0])} 至 ${money(discount[2])} 之间。` : "") : "有挂牌价的记录不足 3 笔，无法判断挂牌与成交的差距。";
    const daysText = days >= 3 ? `${days} 笔记录了成交周期，其中 ${slow} 笔超过 90 天，占 ${proportion(slow, days)}。` + (duration[2] != null ? "约 75% 在 " + num(duration[2]) + " 天内成交。" : "") : "记录成交周期的样本不足 3 笔。";
    return card(`${title("挂牌到签约", "全小区 · " + m[0] + " 笔")}
    <div class="hc-facts">${cell("议价率中位数", m[4] != null ? num(m[4]) + "%" : "—")}${cell("成交周期中位数", m[5] != null ? num(m[5]) + " 天" : "—")}</div>
    <p>${gap}</p><p>${daysText}</p>${note("挂牌记录可能已经调过价。周期只包含已成交房源，做置换计划还要核对未售挂牌。")}`, "hc-terms");
  }
  function quoteForm(o, x, seed) {
    const field = (label, id, value2 = "", placeholder = "选填") => `<label>${label}
    <input type="text" autocomplete="off" inputmode="decimal" data-field="${id}" value="${esc(value2)}" placeholder="${placeholder}" maxlength="11"></label>`;
    const select = (label, id, choices, value2) => `<label>${label}<select data-field="${id}">${choices.map(([v, s]) => `<option value="${v}" ${v === value2 ? "selected" : ""}>${s}</option>`).join("")}</select></label>`;
    const floor = [["", "不限"], ["底", "底层"], ["低", "低楼层"], ["中", "中楼层"], ["高", "高楼层"], ["顶", "明确顶层"]];
    return `<div class="hc-private">
    <form class="hc-card hc-form" autocomplete="off">
    ${title("核对一套房的报价", "仅在本机计算")}
    ${note(o.room || o.size ? "按详情页筛选预填面积和室数，可改为目标房源的实际条件。" : x ? "按常见房型预填，可改成目标房源的证载面积和室数。" : "填写目标房源的证载面积和室数，再看有哪些相近成交。")}
    <div class="hc-fields">
     <div class="hc-span">${select("报价参照时段 · 截至 " + esc(o.end), "window", [[6, "最近 6 个完整月"], [12, "最近 12 个完整月"], [24, "最近 24 个完整月"]], o.period === 0 ? 6 : 12)}</div>
     ${field("面积 ㎡", "area", seed.area, "必填")}
     ${select("户型", "rooms", [["", "选择室数"], ...[1, 2, 3, 4].map((n) => [n, rooms(n)])], seed.rooms)}
     ${select("楼层档", "level", floor, seed.level)}
     ${select("面积范围", "tol", [5, 10, 15].map((t) => [t, "± " + t + "%"]), seed.tol)}
     ${field("挂牌价 万", "ask") + field("意向价 万", "bid")}
    </div>
    <details class="hc-cost"><summary>计入装修、税费等已知支出</summary>${field("额外费用合计 万", "extra", "", "填写已核实金额")}</details>
    <button class="hc-go" type="submit">核对报价与成交</button>
    ${note("本页输入仅用于本次试算。关闭分析后清空，意向价按你的假设计算。")}
    </form>
    <div class="hc-result" aria-live="polite" tabindex="-1"></div></div>`;
  }
  function formInput(form) {
    const query = {};
    form.querySelectorAll("[data-field]").forEach((el) => {
      const k = el.dataset.field, v = el.value.trim();
      query[k] = k === "level" ? v : v === "" ? null : /^\d+(?:\.\d{1,2})?$/.test(v) ? Number(v) : NaN;
    });
    return query;
  }
  function sampleTable(samples) {
    return table(["日期 / 户型", "楼层 / ㎡", "单价 元/㎡", "总价 万"], samples.map((r) => [
      `${esc(r.sale_date.slice(2).replaceAll("-", "."))}<small>${esc(r.layout || "未知")}</small>`,
      `${esc((r.floor || "未标注").split(/[（( ]/)[0])}<small>${num(r.area, 2)}</small>`,
      yuan(r.unit_price),
      num(r.sale_price, 2)
    ]), "hc-sales");
  }
  function answer(q, o) {
    if (!q) return card(`<h3>补充房源信息</h3><p>请选择室数，面积在 0 到 2,000 ㎡ 之间。金额用万元填写正数，均支持两位小数。</p>`);
    const scope = rooms(q.rooms) + " · " + num(q.lo, 2) + "–" + num(q.hi, 2) + " ㎡" + (q.floor ? " · " + q.floor + "层档" : "");
    let outcome = "";
    if (!q.range) {
      outcome = `<div class="hc-warn"><b>${q.n === 0 ? "没有直接可比成交" : q.n < 5 ? "同类样本少于 5 笔" : "成交集中在不到 3 个月"}</b>
      <p>${q.floor === "顶" ? "只认明确标注的顶层，高楼层未计入。" : ""}${q.floor && q.roomN > q.n ? "放宽楼层可看到 " + q.roomN + " 笔同类成交，不能直接用来给这套定价。" : "可扩大时间范围或向经纪人补查同楼栋记录。"}</p></div>`;
    } else {
      outcome = `<p class="hc-range-label">按 ${num(q.area, 2)} ㎡ 折算 · 中间一半单价对应的总价</p>
      <strong class="hc-range">${num(q.range[0])}–${num(q.range[1])} <small>万元</small></strong>
      ${note("以同类单价中位数 " + yuan(q.mid) + " 元/㎡ 折算为 " + money(q.mid * q.area / 1e4) + "。仅对应所选历史样本。")}`;
    }
    const offers = q.offers.map((p) => {
      const desc = p.pct == null ? "条件不足，暂不判断高低" : Math.abs(p.pct) < 0.05 ? "接近可比单价中位数" : `比同类中位单价折算${signedMoney(p.diff)}（${change(p.pct)}）`;
      return `<div class="hc-offer"><div><strong>${p.title} ${personalMoney(p.total)}</strong><small>${yuan(p.unit)} 元/㎡</small></div>
      <p>${desc}${p.lower == null ? "" : "。" + q.n + " 笔中有 " + p.lower + " 笔单价更低"}。</p>
      ${p.subtotal == null ? "" : note("计入已知支出后小计 " + personalMoney(p.subtotal) + "，未填费用另计。")}</div>`;
    }).join("");
    const timing = dated(q.latest) ? `<p class="hc-warn">最新可比成交在 ${esc(q.latest)}，距今超过 120 天。请先补查近期签约样本。</p>` : "";
    const amount = q.saving == null ? "" : note(q.saving > 0 ? "从挂牌谈至意向价，需要少付 " + personalMoney(q.saving) + "，该金额尚未经卖方确认。" : q.saving === 0 ? "意向价与挂牌一致。" : "意向价超过挂牌 " + personalMoney(-q.saving) + "，请核对输入。");
    const g = q.negotiation;
    const negotiation = g && g.want > 0 ? `<div class="hc-bargain"><h4>${g.fromBid ? "意向价需要让多少？" : "降到同类中位单价要让多少？"}</h4>
    <p>从挂牌价下调 <b>${num(g.want, 2)}%</b> 才能达到。可比成交中有 ${g.n} 笔记录了挂牌价，议价率中位数 ${num(g.median, 2)}%，有 ${g.reached} 笔让价达到这一幅度。</p>
    ${note("这是同类样本的历史分布，不能当作卖方接受报价的概率。")}</div>` : "";
    const sense = q.sensitivity ? note(`分别去掉单价最高、最低的各一笔后重算，中位单价依次是 ${yuan(q.sensitivity[0])} 和 ${yuan(q.sensitivity[1])} 元/㎡。主结果保留两笔。`) : "";
    return card(`${title("同小区可比成交", q.n + " 笔")}<h4 class="hc-cohort">${scope}</h4>
    ${note(`${esc(o.start)} 至 ${esc(o.end)} · 面积范围内 ${q.sizeN} 笔，含同室数 ${q.roomN} 笔${q.floor ? "，同楼层档 " + q.n + " 笔" : ""}。`)}
    ${timing}${outcome}${offers}${amount}${negotiation}
    ${q.samples.length ? `<h4>最近 ${q.samples.length} 笔可比成交</h4>${sampleTable(q.samples)}${sense}` : ""}
    ${note("楼层只按原记录归档。楼栋、电梯、朝向和装修未匹配。历史区间不能证明今天的成交底价。")}`, "hc-answer");
  }
  function checklist(m, o, q) {
    const x = m[9].typical, p = o.profile?.(), where = esc(o.name);
    const scope = q ? rooms(q.rooms) + "、" + num(q.lo, 2) + "–" + num(q.hi, 2) + " ㎡" + (q.floor ? "、" + q.floor + "层档" : "") : x ? rooms(x.rooms) + "、" + num(x.lo, 2) + "–" + num(x.hi, 2) + " ㎡" : "面积相近、同户型";
    const floor = q?.floor;
    const action = floor === "顶" ? ["明确顶层", "请物业提供本栋屋面防水的维修、验收与保修记录，雨后复看外墙和顶棚。如果是复式，先核对上层是否计入证载面积。"] : floor === "低" || floor === "底" ? ["低楼层", "在早晚高峰实测沿街噪声和采光。向物业核对本单元排水维修单，查看墙根和柜后是否返潮。"] : floor === "高" ? ["高楼层", "到本单元确认电梯实际停靠层、末段楼梯与供水情况。核对总层数，确认是否真的顶层。"] : ["入户条件", "从门口走到目标入户层，记录电梯实际停靠、需步行的楼梯和临街噪声。楼栋和单元条件要分别核实。"];
    const profile = p?.year && p.marketAligned !== false && /^\d{4}$/.test(String(p.year)) ? `档案竣工年份为 ${p.year} 年，先确认是否为同一期、同一栋。` : "";
    const origin = `${esc(q?.start || o.start)} 至 ${esc(o.end)}，${where}${q ? "符合试算条件的有 " + q.n + " 笔" : "全小区有 " + m[0] + " 笔"}。`;
    const budget = q?.offers.length ? "我想对照挂牌和实际签约的差别，能否同时标注首次挂牌、调价日期和最终签约价？" : "请标出每笔签约月份、楼层、朝向和电梯是否直达。";
    const rows = [
      ["先核签约材料", "请卖方出示登记用途、证载面积和附图，核实共有、抵押、租约与交房时间。面积或交付条件不一致，先暂停按当前报价比较。"],
      action,
      ["向物业核对", profile + "索取本栋管线、防水与电梯的维修或验收记录。若工程只覆盖其他楼栋，单独估算本户仍要承担的费用。"],
      ["长期自住", "工作日早晚各走一遍通勤路线，在目标房间开窗和关窗各听一次。若对装修投入敏感，按当前实际条件重算总支出。"],
      ["短期置换", m[9].terms?.days >= 3 ? `有周期的 ${m[9].terms.days} 笔已售记录中，${m[9].terms.slow} 笔超过 90 天。再看同户型在售多久、是否撤牌重挂，核对卖旧和买新的时间差。` : "现有记录不足以判断周转速度，补查同户型在售、撤牌重挂和实际签约时间。"]
    ];
    return card(title("发给经纪人的问题") + `<p>${origin}</p><div class="hc-message">我在看${where}，请帮我找${scope}的近期签约记录，优先同一栋。${budget}${floor === "顶" ? "请单列明确顶层的成交，不要混入仅标注高楼层的房源。" : ""}</div>
    <button type="button" class="hc-copy" data-hc="copy">复制问题</button>`) + card(title("复看顺序", "以下事项待核实") + rows.map(([a, b], i) => `<div class="hc-step"><i>${i + 1}</i><div><h4>${a}</h4><p>${b}</p></div></div>`).join(""));
  }
  var pages = { overview: "成交分析", quote: "核对报价", visit: "复看清单" };
  function mountCheck(body, r, o, views) {
    const m = r.facts[0].m, d = m[9];
    const records = o.rows.filter((t) => t.sale_date?.slice(0, 7) >= o.start && t.sale_date.slice(0, 7) <= o.end);
    const complete = records.length === m[0];
    const recent = (len) => o.rows.filter((t) => t.sale_date?.slice(0, 7) >= monthShift(o.end, 1 - len) && t.sale_date.slice(0, 7) <= o.end);
    const seed = defaultInput(recent(o.period === 0 ? 6 : 12), o.period > 1 ? null : d.typical, o.room, o.size);
    const status = r.status === "sparse" ? "样本不足，本期只展示成交与核查清单。" : r.status === "limit" ? "今日新报告额度已用完，以下为统计分析。" : "模型未返回可验证的结果，以下为统计分析。";
    const a = r.status === "ready" && r.advice;
    const lead = a ? `<div class="za-advice hc-ai">${views.point("AI 复核 · " + esc(a.focus), a.finding + (a.reading || ""), "✦")}
    ${views.point(a.probe ? "反证 · " + esc(a.probe) : "还要核对什么", a.risk, "!")}
    ${views.point("可以这样问经纪人", a.next, "?")}</div>` : `<p class="hc-warn za-fallback">${status}</p>`;
    const tabs = Object.entries(pages).map(([key, name]) => `<button data-hc="${key}" aria-pressed="${key === "overview"}">${name}</button>`).join("");
    const endMonth = o.end;
    const boundary = dated(d.last) ? `<p class="hc-warn">本期最近成交在 ${esc(d.last)}，距今已超过 120 天。请先补查近期签约记录。</p>` : "";
    const within = `<p>本期 ${m[0]} 笔，覆盖 ${m[1]} 个月，单价中位数 ${yuan(m[2])} 元/㎡。${m[3] != null ? "本期首尾各 " + (o.period === 4 ? 12 : 3) + " 个月比较为 " + change(m[3]) + "，时间窗口与上方同期比较不同。" : ""}</p>`;
    body.innerHTML = `<div class="hc-tabs" role="group" aria-label="分析视图">${tabs}</div>
    <div class="hc-page" data-hc-page="overview">
    ${r.refresh_failed ? '<p class="hc-warn">更新未完成，保留上次报告。</p>' : ""}${boundary}
    <div class="hc-layout">${movement(m, o.period)}${typical(m, m[10], o)}${contracts(m)}</div>
    ${lead}
    <details class="za-method"><summary>数据来源与计算口径</summary>
      ${within}
      <p>小区全户型，完整月截至 ${esc(endMonth)}。少于 3 笔不计算整体变化。近半年和近一年对照去年同期，长区间比较区间内月份对齐的最早和最近两个年度。不同分组的涨跌均按组等权。</p>
      <p>常见房型按各室数的面积中位数上下 15% 筛选，取样本最多的一组。四室及以上合并。中间一半对应第 25 至 75 百分位。备选小区限同区同商圈，按同条件成交量排列，至少 3 笔，最多列 3 个。</p>
      <p>同类匹配排除无室数、地下室、非住宅标记和单价与总价反算相差超过 2% 的记录，本期排除 ${d.excluded} 笔。议价率按挂牌价减成交价后除以挂牌价计算，负数表示溢价。</p>
      <p>遵循小区购前核查流程。价格与样本均由程序计算，AI 根据匿名统计分档选择需要复核的差异和核查方式。分析历史成交，不预测未来售价。</p>
    </details>
    ${views.meta}</div>
    <div class="hc-page" data-hc-page="quote" hidden>${complete ? quoteForm(o, d.typical, seed) : card("<h3>明细与汇总未对齐</h3><p>请重新进入小区详情后再核对报价。</p>")}</div>
    <div class="hc-page" data-hc-page="visit" hidden></div>`;
    const form = body.querySelector(".hc-form");
    const result = body.querySelector(".hc-result");
    const visit = body.querySelector("[data-hc-page=visit]");
    let checked = null;
    function calculate(explicit) {
      const input = formInput(form);
      const start2 = monthShift(o.end, 1 - input.window);
      checked = evaluate(recent(input.window), input);
      if (checked) checked.start = start2;
      result.innerHTML = answer(checked, { ...o, start: start2 });
      if (explicit) {
        if (window.innerWidth <= 780) result.scrollIntoView?.({ block: "start" });
        else body.scrollTop = 0;
      }
    }
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        calculate(true);
      };
      form.oninput = () => calculate(false);
      form.onchange = () => calculate(false);
      calculate(false);
    }
    body.onclick = async (event) => {
      const btn = event.target.closest("[data-hc]");
      if (!btn) return;
      const key = btn.dataset.hc;
      if (key === "copy") {
        const msg = visit.querySelector(".hc-message");
        try {
          await navigator.clipboard.writeText(msg.textContent);
          btn.textContent = "已复制";
        } catch {
          const range = document.createRange();
          range.selectNodeContents(msg);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
          btn.textContent = "已选中，请手动复制";
        }
        return;
      }
      if (!Object.hasOwn(pages, key)) return;
      if (key === "visit") visit.innerHTML = checklist(m, o, checked);
      for (const tab of body.querySelectorAll(".hc-tabs button")) tab.setAttribute("aria-pressed", String(tab.dataset.hc === key));
      for (const page of body.querySelectorAll(".hc-page")) page.hidden = page.dataset.hcPage !== key;
      body.scrollTop = 0;
    };
  }

  // static/explorer/insight.js
  var stars = `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M10 3C9 10 8 11 1 12c7 1 8 2 9 9 1-7 2-8 9-9-7-1-8-2-9-9ZM19 0c-.6 3.7-1.3 4.4-5 5 3.7.6 4.4 1.3 5 5 .6-3.7 1.3-4.4 5-5-3.7-.6-4.4-1.3-5-5Zm0 15c-.4 2.9-1 3.5-4 4 3 .5 3.6 1.1 4 4 .4-2.9 1-3.5 4-4-3-.5-3.6-1.1-4-4Z"/></svg>`;
  var insightButton = (compare = false, history2 = false) => `<button class="z-ai-open" aria-haspopup="dialog" data-action="insight">${stars}AI ${history2 ? "历史" : ""}${compare ? "对比" : "分析"}</button>`;
  var value = (n, suffix = "", places = 0) => Number.isFinite(n) ? (0, import_market.fmt)(n, places) + suffix : "—";
  var change2 = (n) => n == null ? "—" : (n > 0 ? "+" : "") + value(n, "%", 1);
  var metric = (title2, s) => `<span>${title2}<b>${s}</b></span>`;
  var flag = (t, i) => `<span class="za-tag">${t[i]}</span>`;
  var colored = (title2, text, icon) => `<div class="za-point"><i aria-hidden="true">${icon}</i><div><h3>${title2}</h3><p>${esc(text)}</p></div></div>`;
  function evidence(facts, names, focus2) {
    const multi = facts.length > 1;
    return facts.map(({ id, m: [n, observed, unit, delta2, gap, days, , peer, match, checks] }, i) => {
      const same = checks?.trend?.match;
      const coverage = multi && checks?.trend ? `<p class="za-peer">${same ? "同室数、同面积段的 " + same.groups + " 组涨跌中位数 " + change2(same.change) + "，本期纳入 " + same.after + " 笔。" + (same.groups === 1 ? "仅一组可比，代表性有限。" : "") : "两期没有足够的同室数、同面积段成交，暂不判断同类涨跌。"}</p>` : "";
      const other = match && peer != null && focus2 !== "同类参照" ? `<p class="za-peer">同商圈${match[0] === 4 ? "四室及以上" : match[0] + " 室"}、相近面积的成交中，本小区单价中位数${Math.abs(peer) < 0.1 ? "与周边持平" : (peer > 0 ? "高于" : "低于") + "参照组 " + value(Math.abs(peer), "%", 1)}。本小区 ${match[1]} 笔，另有 ${match[3]} 个小区共 ${match[2]} 笔。</p>` : "";
      return `<div class="za-subject">${multi ? `<h3>${flag("甲乙丙", i)}${esc(names.get(id))}</h3>` : ""}
      <div class="za-values">${metric("成交样本", value(n, " 笔"))}${metric("单价中位数", value(unit, " 元/㎡"))}${metric("首尾变化", change2(delta2))}</div>
      ${multi ? coverage : `<div class="za-values za-more">${metric("有成交月份", value(observed, " 个月"))}${metric("议价率中位数", value(gap, "%", 1))}${metric("周期中位数", value(days, " 天", 1))}</div>${other}`}
    </div>`;
    }).join("");
  }
  function fallback(status, period) {
    const messages = {
      sparse: ["样本不足，暂不生成判断", "每个对象至少需要 6 笔成交，覆盖 3 个完整月。" + (period === 4 ? "建议先补充同类房源记录。" : "可切换到更长的时间段再试。")],
      limit: ["今日新报告额度已用完", "已生成的报告仍可查看。下面保留统计结果，未消耗会员查看次数。"],
      unavailable: ["正在展示统计解读", "本次没有获得可核实的模型回复。可以先查看下方数据，稍后再试。"]
    };
    const [title2, text] = messages[status] || messages.unavailable;
    return `<div class="za-fallback"><h3>${title2}</h3><p>${text}</p></div>`;
  }
  function report(r, o, body) {
    const ready = r.status === "ready" && r.advice;
    const date = ready ? new Date(r.created).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" }) : "";
    const meta = `<div class="za-meta"><span>${ready ? `AI 复核 · ${esc(r.model)}<br>${date}${r.cached ? " · 已保存的报告" : ""}` : "统计解读 · 未使用模型结论"}</span>
    ${r.admin && r.status !== "sparse" && r.status !== "limit" ? '<button data-ai="refresh">重新生成</button>' : ""}</div>`;
    if (o.names.size === 1 && r.facts[0].m?.[9]?.trend && Array.isArray(o.rows)) {
      body.closest("dialog").classList.add("hc-dialog");
      mountCheck(body, r, { ...o, name: [...o.names.values()][0] }, { meta, point: colored });
      return;
    }
    const view = ready ? `<div class="za-advice">
     ${colored("重点核查 · " + esc(r.advice.focus), r.advice.finding, "↗")}
     ${colored("可能的误判", r.advice.risk, "!")}
     ${colored("下一步核实", r.advice.next, "✓")}
   </div>` : fallback(r.status, o.period);
    const proof = `<div class="za-evidence">${evidence(r.facts, o.names, ready ? r.advice.focus : null)}</div>`;
    body.innerHTML = `${r.refresh_failed ? '<p class="za-fallback">本次更新未完成，保留上次报告。</p>' : ""}
    ${ready ? proof + view : view + proof}
    <details class="za-method"><summary>统计口径与样本范围</summary>
      <p>按${o.district ? "各区" : "各小区"}全部户型、面积的成交计算，未满月的数据不参与。单价取逐套中位数，首尾变化比较期初与期末各 ${o.period === 4 ? 12 : 3} 个月，任一端不足 3 笔不计算。议价率为挂牌价减成交价后除以挂牌价，负数表示溢价。缺失或有效样本不足时显示「—」。</p>
      ${o.names.size > 1 && r.facts.some((x) => x.m[9]?.trend) ? "<p>同类涨跌按各小区分别匹配。近半年或一年对比上一年同期，长区间对比区间内首尾月份对齐的年度。每个室数与 10 ㎡ 面积档两期各至少 2 笔，再对各组涨跌取中位数。小区之间的房屋条件仍可能不同。</p>" : ""}
      ${o.names.size === 1 && r.facts.some((x) => x.m[8]) ? "<p>参照组取同一商圈、主力居室相同、面积在本小区中位数上下 15% 内的成交。本小区至少 5 笔，参照组至少 3 个其他小区、10 笔。</p>" : ""}
    </details>
    ${meta}`;
  }
  function preview(o) {
    return `<div class="za-preview">
    <div class="za-badge">会员报告预览</div>
    <h3>${o.names.size > 1 ? "把几个选择放在同一时间段里看" : "哪些成交能作为价格参照？"}</h3>
    <p>${esc(o.preview)}</p>
    ${o.names.size > 1 ? colored("成交与议价", "比较各组的价格、成交周期和样本范围。", "↗") : colored("同类房价怎么变", "按室数和每 10 ㎡ 分组，再分楼层，看看同类成交和全小区涨跌是否一致。", "↗")}
    ${o.names.size > 1 ? colored("可比性", "核查整组价差是否可能来自房型构成。", "!") : colored("换个小区能省多少", "在同一商圈对齐室数和面积，比较总价、单价和实际买到的面积。", "!")}
    ${o.names.size > 1 ? colored("下一步核实", "根据差异列出需要补充的材料。", "✓") : colored("核对具体房源", "输入面积、楼层与报价，查相似成交和议价差额，生成可以直接发给经纪人的问题。", "✓")}
    <div class="za-buttons"><button data-ai="login">${o.signed ? "兑换会员码" : "登录 / 兑换会员码"}</button><button data-ai="buy">购买会员</button></div>
    <p class="za-fine">AI 分析包含在会员权益内，不额外扣次。仅分析当前可查看的数据。</p></div>`;
  }
  var wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  function analysisPanel({ load, login, buy }) {
    let run, dialog;
    function close() {
      run?.abort();
      run = null;
      if (dialog?.open) dialog.close();
      dialog?.remove();
      dialog = null;
    }
    function open(o) {
      close();
      const multi = o.names.size > 1, name = multi ? o.district ? "行政区对比" : "小区对比" : [...o.names.values()][0];
      const el = dialog = document.createElement("dialog");
      el.className = "za-dialog";
      el.id = "zAiDialog";
      el.setAttribute("aria-labelledby", "zaHeading");
      el.innerHTML = `<div class="za-shell"><div class="za-top"><div class="za-label">${stars}AI ${multi ? "对比分析" : "小区分析"}</div>
      <button type="button" data-ai="close" aria-label="关闭分析" autofocus>×</button>
      <h2 id="zaHeading">${esc(name)}</h2>
      <p>${o.scope === "bj-current" ? "北京最新成交" : o.scope === "bj-history" ? "北京免费历史" : "上海历史样本"} · ${periods[o.period]} · ${esc(o.start)} 至 ${esc(o.end)}</p>
      <small>${multi ? "全部户型与面积" : "小区概况含全部户型"} · 仅统计完整月 · 不额外扣次</small></div>
      <div class="za-body" aria-live="polite"></div></div>`;
      document.getElementById("zhFoot").before(el);
      const body = el.querySelector(".za-body");
      async function generate(refresh = false) {
        run?.abort();
        const controller = run = new AbortController();
        const current = () => dialog === el && !controller.signal.aborted;
        const request = { scope: o.scope, period: o.period, ids: [...o.names.keys()], refresh, receipt: o.receipt || null };
        body.innerHTML = `<div class="za-pending" role="status"><div class="za-spin">${stars}</div>
         <h3>${refresh ? "正在更新报告" : "正在分析成交样本"}</h3><p>正在核对成交时段、同类房型与价差</p><i></i><i></i><i></i></div>`;
        el.scrollTop = 0;
        body.scrollTop = 0;
        body.onclick = null;
        try {
          for (let i = 0; i < 15; i++) {
            if (!current()) return;
            const r = await load(request, controller.signal);
            if (!current()) return;
            if (r.status === "pending") {
              request.refresh = false;
              await wait(1800);
              continue;
            }
            if (r.scope !== o.scope || r.period !== o.period || r.facts?.length !== o.names.size || !r.facts.every((x) => o.names.has(x.id))) throw Error("report_unavailable");
            report(r, o, body);
            return;
          }
          throw Error("busy");
        } catch (e) {
          if (!current()) return;
          const auth = ["verified_email_required", "membership_required"].includes(e.message);
          const text = auth ? "请登录有效会员账号后再试。" : e.message === "community_locked" ? "请先在小区详情查看最新成交，再分析已解锁的数据。" : e.message === "rate_limited" ? "查询较频繁，请稍后再试。" : "报告暂时无法读取。可先返回页面查看统计解读。";
          body.innerHTML = `<div class="za-fallback"><h3>本次未生成报告</h3><p>${text}</p></div>
          <div class="za-buttons"><button data-ai="close">返回</button><button data-ai="${auth ? "login" : "retry"}">${auth ? "登录 / 兑换会员码" : "重试"}</button></div>`;
        }
      }
      el.onclick = (event) => {
        if (dialog !== el) return;
        const action = event.target.closest("[data-ai]")?.dataset.ai;
        if (event.target === el || action === "close") return close();
        if (action === "buy" || action === "login") {
          close();
          return action === "buy" ? buy() : login();
        }
        if (action === "refresh" || action === "retry") void generate(action === "refresh");
      };
      el.oncancel = (e) => {
        e.preventDefault();
        close();
      };
      el.onclose = () => {
        if (dialog === el) close();
      };
      el.showModal();
      if (o.member) void generate();
      else body.innerHTML = preview(o);
    }
    return { open, close };
  }

  // static/explorer/budget.js
  var import_plan = __toESM(require_plan());
  var storageKey = "zhihui.housing.budgets.v1";
  var modes = { equal: "等额本息", principal: "等额本金" };
  var fmt2 = (value2, digits2 = 0) => value2.toLocaleString("zh-CN", { maximumFractionDigits: digits2 });
  var wan = (value2) => fmt2(value2 / 1e4, 2);
  var defaults = () => Object.fromEntries(import_plan.fields.map((f) => [f.key, String(f.value)]));
  var css = `
html:has(.zhb[open]){overflow:hidden}
dialog.zhb{width:min(864px,calc(100vw - 32px));max-width:none;max-height:calc(100vh - 40px);max-height:calc(100dvh - 40px);padding:0;border:0;border-radius:20px;box-shadow:0 20px 90px #102e3945;color:#152e39;background:white;overflow:hidden;font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
dialog.zhb[open]{display:flex;flex-direction:column}
.zhb::backdrop{background:#0e24386b;backdrop-filter:blur(3px)}
.zhb *{box-sizing:border-box}
.zhb h2,.zhb h3,.zhb p{margin:0}
.zhb h2{font-size:20px;color:#152e39}
.zhb h3{font-size:15px;margin:0 0 8px}
.zhb small{display:block;font-size:12px;color:#627582;line-height:1.6;overflow-wrap:anywhere}
.zhb button{min-height:40px;border:0;background:#e8f4f1;padding:0 14px;border-radius:10px;font:inherit;font-weight:600;color:#006c64;white-space:nowrap;cursor:pointer}
.zhb button:hover{box-shadow:inset 0 0 0 1px #006c6460}
.zhb button:disabled{opacity:.5;cursor:default}
.zhb .zhb-go{background:#006c64;color:#fff}
.zhb .zhb-close{padding:0;width:40px;font-size:23px;font-weight:400;color:#455d67;background:#f0f4f5;flex-shrink:0;border-radius:50%}
.zhb-bar,.zhb-actions,.zhb-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
.zhb-bar,.zhb-actions{flex:none;padding:17px 22px}
.zhb-actions{border-top:1px solid #e5ecee}
.zhb-body{overflow:auto;overscroll-behavior:contain;background:#f3f6f8;padding:16px 20px;min-height:0}
.zhb-grid{display:grid;gap:14px;grid-template-columns:1fr 1fr;align-items:start}
.zhb-card,.zhb-bill{border-radius:14px;padding:16px 18px;background:#fff;min-width:0}
.zhb-params{align-self:stretch;display:flex;flex-direction:column}
.zhb-result{display:grid;gap:14px;min-width:0}
@media(min-width:721px) and (min-height:740px){.zhb-result{position:sticky;top:0}}
.zhb-bill{background:#132f3a;color:white;overflow-wrap:anywhere}
.zhb-bill .zhb-row{padding:2px 0;color:#c9dcde;font-size:13px}
.zhb-bill .zhb-row b{color:#84e7cd;font-weight:600}
.zhb-amount{font-size:clamp(26px,7vw,36px);line-height:1.25;margin:3px 0 12px;font-weight:650}
.zhb-gauge{height:5px;border-radius:8px;overflow:hidden;background:#365460;margin:0 0 12px}
.zhb-gauge i{height:100%;background:#84e7cd;display:block;border-radius:8px}
.zhb-row{padding:4px 0;overflow-wrap:anywhere}
.zhb-row b{text-align:right;font-weight:600}
.zhb-row strong{font-size:16px;color:#006c64}
.zhb-summary h3:not(:first-child){border-top:1px solid #e3ebed;padding-top:14px;margin-top:15px}
.zhb-summary small{margin-top:5px}
.zhb .zhb-warn{background:#fff2e4;color:#95410d;padding:9px 12px;border-radius:8px}
.zhb .zhb-negative{color:#a84126}
.zhb-mode{display:flex;border-radius:12px;padding:3px;background:#edf3f4;margin-bottom:10px}
.zhb-mode button{flex:1;background:none;color:#526977;font-size:14px;padding:0 4px}
.zhb-mode button[aria-pressed="true"]{background:white;color:#006c64;box-shadow:0 1px 4px #102e3920}
.zhb-field{display:grid;align-items:center;grid-template-columns:6em minmax(0,1fr) 30px;gap:8px;padding:8px 0;color:#334f5b;font-size:14px;font-weight:500;flex:auto}
.zhb-field span:last-child{font-size:12px;text-align:right;color:#637884}
.zhb-field input{font:inherit;font-size:16px;font-weight:550;text-align:right;min-width:0;padding:8px 10px;width:100%;color:#152e39;background:#fff;border:1px solid #dbe4e8;border-radius:9px;min-height:40px}
.zhb-field input[aria-invalid="true"]{border-color:#ba6236}
.zhb details{border-top:1px solid #e3ebed;margin-top:10px}
.zhb summary{cursor:pointer;font-weight:600;color:#006c64;padding:14px 0 6px}
.zhb summary:focus-visible{outline:2px solid #006c64}
.zhb .zhb-hint{margin-top:12px}
.zhb-actions small[data-kind="ok"]{color:#006c64}
.zhb-actions small[data-kind="error"]{color:#95410d}
dialog.zhb-list{width:min(560px,calc(100vw - 32px))}
.zhb-list .zhb-card+.zhb-card{margin-top:10px}
.zhb-list .zhb-card{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.zhb-list .zhb-card b{display:block;overflow-wrap:anywhere}
.zhb-list .zhb-delete{background:#f6f7f9;color:#94412c}
.zhb-list .zhb-empty{text-align:center;color:#627582;padding:30px 5px}
@media(max-width:720px){
  dialog.zhb,dialog.zhb-list{width:calc(100vw - 16px);max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);border-radius:16px}
  .zhb-grid{grid-template-columns:minmax(0,1fr);gap:10px}
  .zhb-bill{grid-row:1}
  .zhb-result{display:contents}
  .zhb-body{padding:10px}
  .zhb-card,.zhb-bill{padding:14px}
  .zhb-bar,.zhb-actions{padding:12px 14px}
  .zhb-bar h2{font-size:18px}
  .zhb-actions{padding-bottom:max(12px,env(safe-area-inset-bottom))}
  .zhb-field{padding:5px 0;font-size:13px;gap:5px}
  .zhb-field input{padding:8px}
  .zhb-actions button,.zhb-list button{padding:0 10px}
  .zhb-list .zhb-row{margin-left:auto}
}
`;
  var active;
  function dismiss(dialog) {
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
    dialog.remove();
    if (active === dialog) active = null;
  }
  function panel(title2, hint, list = false) {
    if (active) dismiss(active);
    if (!document.getElementById("zhb-styles")) {
      const style = document.createElement("style");
      style.id = "zhb-styles";
      style.textContent = css;
      document.head.append(style);
    }
    const dialog = document.createElement("dialog");
    dialog.className = list ? "zhb zhb-list" : "zhb";
    dialog.setAttribute("aria-labelledby", "zhb-title");
    dialog.innerHTML = `<div class="zhb-bar"><div><h2 id="zhb-title">${title2}</h2><small>${hint}</small></div>
    <button class="zhb-close" aria-label="关闭">×</button></div>
    <div class="zhb-body"></div><div class="zhb-actions"><small role="status"></small></div>`;
    dialog.querySelector(".zhb-close").onclick = () => dismiss(dialog);
    dialog.onclose = () => dismiss(dialog);
    document.body.append(dialog);
    active = dialog;
    const note2 = dialog.querySelector("[role=status]");
    const status = (text, kind = "") => {
      note2.textContent = text;
      note2.dataset.kind = kind;
    };
    return { dialog, body: dialog.querySelector(".zhb-body"), actions: dialog.querySelector(".zhb-actions"), status };
  }
  window.addEventListener("zh-clear", () => {
    if (active) dismiss(active);
  });
  window.addEventListener("pagehide", () => {
    if (active) dismiss(active);
  });
  function readPlans() {
    const plans = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(plans)) throw Error("invalid plans");
    for (const p of plans) {
      if (typeof p.id !== "string" || !["equal", "principal"].includes(p.form.mode)) throw Error("invalid plan");
      (0, import_plan.calc)(p.form);
    }
    return plans;
  }
  function writePlans(plans) {
    if (plans.length) localStorage.setItem(storageKey, JSON.stringify(plans));
    else localStorage.removeItem(storageKey);
  }
  function button(parent, text, className, onClick) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = className;
    node.textContent = text;
    node.onclick = onClick;
    parent.append(node);
    return node;
  }
  var renderField = (f) => `<label class="zhb-field"><span>${f.label}</span>
  <input autocomplete="off" spellcheck="false" name="${f.key}" aria-label="${f.label}" maxlength="14"
    inputmode="${f.min < 0 ? "text" : f.unit === "年" ? "numeric" : "decimal"}"><span>${f.unit}</span></label>`;
  function display(bill, summary, m, years) {
    bill.innerHTML = `<div class="zhb-row">首月还款 · 元<b>占收入 ${fmt2(m.ratio, 1)}%</b></div>
    <div class="zhb-amount">${fmt2(m.first)}</div>
    <div class="zhb-gauge" aria-hidden="true"><i style="width:${Math.min(m.ratio, 100)}%"></i></div>
    <div class="zhb-row"><span>首付 ${wan(m.cash)} 万</span><span>贷款 ${wan(m.loan)} 万</span></div>
    <div class="zhb-row"><span>末月 ${fmt2(m.last)} 元</span><span>总利息 ${wan(m.interest)} 万</span></div>`;
    const pair = (label, amount, suffix, negative) => `<div class="zhb-row"><span>${label}</span><b class="${negative ? "zhb-negative" : ""}">${amount} ${suffix}</b></div>`;
    summary.innerHTML = `<h3>现金流压力</h3>
    ${pair("年利率增加 1 个百分点后首月", fmt2(m.stress), "元")}
    ${pair("购入后现金", wan(m.buffer), "万", m.buffer < 0)}
    ${pair("首月收支结余", fmt2(m.remaining), "元", m.remaining < 0)}
    <small>计入其他月供、每月生活支出和持有费用。</small>
    <h3>${years} 年后净资产</h3>
    ${m.shortage ? `<p class="zhb-warn">${m.shortage}，暂不比较净资产。</p>` : pair("买房后出售", wan(m.owner), "万") + pair("持续租房", wan(m.tenant), "万") + `<div class="zhb-row">买房减租房<strong>${wan(m.difference)} 万</strong></div>`}
    <small>结余按月计息，房价和租金按年变化。出售时扣除费用和未还本金，税费可计入购入和卖出费用。</small>`;
  }
  function openBudget(price2, privatePrice = false) {
    const form = { ...defaults(), mode: "equal" };
    const amount = Number(price2);
    if (Number.isFinite(amount) && amount > 0) form.price = String(Math.round(amount * 1e4) / 1e4);
    editor(form, privatePrice);
  }
  function editor(form, privatePrice, id) {
    const { dialog, body, actions, status } = panel("购房试算", "参数为假设值，可按实际情况修改。");
    body.innerHTML = `<div class="zhb-grid">
    <div class="zhb-card zhb-params">
      <div class="zhb-mode" role="group" aria-label="还款方式"></div>
      ${import_plan.fields.slice(0, 5).map(renderField).join("")}
      <details><summary>现金流与租买参数</summary>${import_plan.fields.slice(5).map(renderField).join("")}</details>
      <small class="zhb-hint">比较期从购入当月开始，最长 40 年。利率和收益率均按年填写。</small>
    </div>
    <div class="zhb-result"><div class="zhb-bill"></div><div class="zhb-card zhb-summary"></div></div>
  </div>`;
    const inputs = [...body.querySelectorAll("input")];
    const bill = body.querySelector(".zhb-bill");
    const summary = body.querySelector(".zhb-summary");
    const modeGroup = body.querySelector(".zhb-mode");
    const modeButtons = Object.keys(modes).map((key) => [key, button(modeGroup, modes[key], "", () => {
      form.mode = key;
      refresh();
    })]);
    const save = privatePrice ? null : button(actions, id ? "更新方案" : "保存到我的预算", "zhb-go", () => {
      if (!refresh()) return;
      try {
        const plans = readPlans().filter((p) => p.id !== id);
        if (plans.length >= 20) return status("最多可保存 20 份，请先删除旧方案。", "error");
        const next = id || String(Date.now());
        writePlans([{ id: next, form }, ...plans]);
        id = next;
        save.textContent = "更新方案";
        status("已保存到本机，可在「我的」查看。", "ok");
      } catch {
        status("无法保存，请检查浏览器的本地存储权限。", "error");
      }
    });
    function refresh() {
      for (const [key, btn] of modeButtons) btn.setAttribute("aria-pressed", String(key === form.mode));
      for (const input of inputs) input.removeAttribute("aria-invalid");
      try {
        display(bill, summary, (0, import_plan.calc)(form), Number(form.period));
        summary.hidden = false;
        if (save) save.disabled = false;
        status(privatePrice ? "本次试算仅临时查看，关闭后清空。" : "方案仅保存在当前浏览器。");
        return true;
      } catch (e) {
        if (save) save.disabled = true;
        const field = import_plan.fields.find((f) => e.message.startsWith(f.label));
        if (field) body.querySelector(`[name="${field.key}"]`).setAttribute("aria-invalid", "true");
        bill.textContent = "填写有效参数后显示试算结果";
        summary.replaceChildren();
        summary.hidden = true;
        status(e.message, "error");
        return false;
      }
    }
    for (const input of inputs) {
      input.value = form[input.name];
      input.oninput = () => {
        form[input.name] = input.value.trim();
        refresh();
      };
    }
    refresh();
    dialog.showModal();
  }
  function budgetList() {
    const { dialog, body, actions, status } = panel("我的预算", "打开方案可继续调整参数。", true);
    button(actions, "新建方案", "zhb-go", () => openBudget());
    try {
      const plans = readPlans();
      status(`仅本机保存 · ${plans.length} / 20`);
      if (!plans.length) body.innerHTML = '<p class="zhb-empty">还没有保存的预算方案</p>';
      for (const { id, form } of plans) {
        const card2 = document.createElement("div");
        card2.className = "zhb-card";
        const text = document.createElement("div");
        const title2 = document.createElement("b");
        title2.textContent = `${fmt2(Number(form.price), 4)} 万 · 首月 ${fmt2((0, import_plan.calc)(form).first)} 元`;
        const subtitle = document.createElement("small");
        subtitle.textContent = `${modes[form.mode]} · ${form.years} 年 · 年利率 ${form.rate}%`;
        text.append(title2, subtitle);
        const controls = document.createElement("div");
        controls.className = "zhb-row";
        button(controls, "打开", "", () => editor(form, false, id));
        const remove = button(controls, "删除", "zhb-delete", () => {
          if (remove.textContent === "删除") {
            remove.textContent = "确认删除";
            return;
          }
          try {
            writePlans(readPlans().filter((item) => item.id !== id));
            budgetList();
          } catch {
            status("无法删除，请检查浏览器的本地存储权限。", "error");
          }
        });
        remove.onblur = () => {
          remove.textContent = "删除";
        };
        card2.append(text, controls);
        body.append(card2);
      }
    } catch {
      body.textContent = "读取方案失败，请检查浏览器的本地存储。";
    }
    dialog.showModal();
  }

  // static/explorer/House-on.png
  var House_on_default = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAYAAABV7bNHAAAACXBIWXMAAAsTAAALEwEAmpwYAAADwElEQVR4nO1bz2sTQRR+QREPomitgoj44+DB2os9SAVvBUHFg+aksWTnJTb7ZhLqRQQh1v9Ab3oq1IPH2p686MWrFAS14s2D4I9WpSKCPyozaZHSZnd2smvebveDB4Fkv/3my+x+k50XgBw5soGRkV1QE/2m9Osc0DKF8BZI8RokLq4owlmQOAaq3Ls+vfK9EhB+XWXMqhJfQIpLsG5QLG4Awtvhxqyqu9BsboRMw/e3AOGUgznLl90jUBe3QiahcC9IMeNszr9LbsZwZQo10Q8S33ZuzvJMEu+gjscgE1DiLEixYDEzJoHwjCkpHlp8fsFwpxqEVSDxM2Swf4DETQAorDy20gASv0OO/QWE1yCVSSXFHYtL5UdghEtRBBLfLXjupSfhfMukIpwD3zsZyqfwOEjxPhsJR94ekOKZxY32DTS8w9a8tfJBkPjS4r70HOrVfZDqpCJ8CtXqzuj8te1A+Ngq4cgbAFbwxSmrnw2ED2B4eLPzeZrFTSBx3OI838DHc5D6pHJFKhKuGFNSuULhBb4J58ecVK6IknDV6jZIdVK5glXC1RJOKmddHBLO/09JlcqEo0rDpEJYUkm8EVtSuaFgNLS0hCRcpRHPKQmvdi2pkk+4652diMSwxc3vI0hxArhBazLaQvTrZ+NOoFIPSPwUcj3PgqoeAq7Q2lq7I8FfsB5rZOiVrwx0/wmMih3AHVqj1ho8lmZ0YhKvAgjHTWqkBWEJR/gi+rqi/ZSc7HJSuaIQuPqPtNKue33tDfJOQ1phnne3u1njEXsiVRlsS6Qqg5BWxDau3KAuG9S4st/sa0UpfUymZ1Bd7AbCCavFW+CaBScMV6YMIjHUmTFrGSWGsmGQKvdaPdRyMSnqTGJpEIn78ZuzVPpyS79B+CExg/QsSrVBEg8kZ85SRUk3dgapAB4SZeuI159NWg87g1SKedgJUsx42AlSzHjYCVLMeNgJUsx42AlSzHjYCVLMeNgJUsx42AlSzHjYCVLMeNgJUsx42AlSzHjYCVLMeNgJUsx42AlSzHjYCVLMeNgJUsx4gKpHY9mbV8wGFrQ3r8dsDd2h2pYIp6y7O3gZVAApptvyRO51Cuo9Jpwy30bo8+SAZ8n6Peut5w55Wv96nI6vP0jD/OEfF9dJjbk2Z88xEJ9sEX52byWUeLnrA0i8Om1fptBmzjSXQ/PmWvC9Ekgxn6FZMx9/4/uoaacdM3f8rg/QsVrax5JvX6ZSj2n0tN469gagXjlvyryO2F3WMY/Xl4qe7hw5cuTIAZHwF3elirWRXA5dAAAAAElFTkSuQmCC";

  // static/explorer/Earth.png
  var Earth_default = "data:image/png;base64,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";

  // static/explorer/Landmark.png
  var Landmark_default = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAYAAABV7bNHAAAACXBIWXMAAAsTAAALEwEAmpwYAAACIElEQVR4nO2bv0oDQRDGN1gpPoCFvaBY+QSWgu3sCoKlSHai+ASzSSWKhaWVYGnrM2ilvTY+gaCQylgoK6hc/rnGuzh3+X4wkGJZdr7MfjuXvRgDAJgEqCGL1sthjPj5v9ejBto/nnZegvPhxXF4+wgfXq0PJ1SXWTPJ2EZz1XK4/xKmO7w8OG6umUmD6jJnWc4HCtMVlsPlZkPmzQRQsyxbjuUxVZzvkGfnwx7RxZSpIuRby47l+vfC9Ah1HecyVWF9W2Ysy4Fl6QxN3Icn8rITI34evuWkE+eMc5tKmzD395hkjyqriVNOCUaBnZe7Kpl4LcmEf9Hn9O2TymjilGrCXm5ot7UyyvzWh6sEI78dZf7CoPF+w7lXqEoT/ivqTZyULFCjide0lbgaE9+ot5ZSO+FoppbD6VgjzcA/OvGYS67i0F5rwXFopy2gFNGOOeUmkOVwpCCpXCPmBIF4TAIRtliaSDb+Zjxu883dzOUwV/8BAAAAqgt9Hv+Jx6e28YVCvQ3k0GccbeMLx/Z5RhvWwmsbXzjWh7OeBflwVpbxhWOVJQyBGAJlQAUxtlgGeBDDpFVXBE4xhkAZUEGMLZYBHsQwadUVgVOMIVAGVBBji2WABzFMWnVF4BTjsgnEum4p1N1qkLJ7LnX3YhpvSlXdrAIAAAB6oaq8G13EO9MVfLv+bUCM1kxW8Q8sbkCM9DgCgX4AWywBgkkDAEyhvANDoB0A7KFetgAAAABJRU5ErkJggg==";

  // static/explorer/TradeSearch.png
  var TradeSearch_default = "data:image/png;base64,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";

  // static/explorer/Columns2.png
  var Columns2_default = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAYAAABV7bNHAAAACXBIWXMAAAsTAAALEwEAmpwYAAACBElEQVR4nO2cPU7DQBCFHRR6OAw/HUdAENiNOEAk2EV0/FSzrugTQUiBUtMALZyCEk4BNwANIBo7PGKvkzi8TxopcrE788m7qZ6ThBBCCPkXiMhC+yBdMy6cWS9d48MgYt1YJ09a+jvm2tqr9XKqvSdJ0qhETvtQdowPL9aH9zqXzmBc2oomptMZLFonV9MerILqb4g0SwuyPvRnYJhqyoXr0sfKTnuIyku2C1/IZtSd48Kr8XIb7SI9yO6jz6Jd0i7cac/5s8hzoYvbHMp63oLGhYfNI1kqZH3UXi4Mc/YZxtxDe9be82ba9bI69oL6t2hz3pzYciYlSNnbP1+2Xt4ye3k5LtJ0L2eh29hNT1KQ8nncsvdQd6abNnXcq5ZN/wEKAlAQgIIAFASgIAAFASgIQEEACgJQEICCABQEoCAABQEoCEBBAAoCUBCAggAUBKAgAAUBKAhAQQAKAlAQgIIAFASgIAAFASgIQEEACgJQEICCABQEoCAABQEoCEBBExTUm8cogvFyHyWKwDALQAOwdo7iUJr0MV4ec2faT1eKrNkYHeKVN03N1CVQ93WssjGoUoE6xbi0NX7EsV7VdulWITk/krxcTnuIysqFi6QsGyLNOU0+9zXynsTCetnW81r/t0aeSx+rX2jojW9dOKndpylcOPkO71bzaQpCCCEkmTU+AIfivAB55IeCAAAAAElFTkSuQmCC";

  // static/explorer/UserRound.png
  var UserRound_default = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAYAAABV7bNHAAAACXBIWXMAAAsTAAALEwEAmpwYAAAFPklEQVR4nO2bS2wcRRBA24kUJAJBAk4gLgQIJ34HEIKITwjKIYIg0V3j2CA+ZpGnamKFKBypmnVAITYHbnAK3wAGgZA4BHFHQgS4BEQSY8X8YwgJNlISHATqXYMD273rtWfWPWaeNNJqdrerp7Z+Xd2rVElJSUlJSck82JA8exbE6bqIeAsgDxuS5+1lX9t7EfHt9jPq/4RmXgHIm4F4BJAngeTPZpdB+RVI3rDfsd9VS5guoFQb5NFWSvFeKOOAXGHmZWopoQeqawzyp/NWTIOieF/3lurlaikACd8JKMcyU86Zroe8URUZQK4A8ek5POw3QLwXSF6rX7y3fq+ly00b5D5VRKKYNzRTjkH+0ZCwoerVvjHse/XPyJFmSoowXa+KRDfxlUB83BM/TgKy6JjPmet4d21/+lyDXAWUU05lE/8CyFeoIsDMy4DkM/eDyBFD6U3zHRsoXQvIE56xP7aZUoWOJu71KQeSwdULHd+O4VUScqRCRjOvMCRfOVzgd0C+NSs51gprrtrovmNBV95Qq5CdcUeyllWLSUWzIoPypsu1bJDNWpYN8jYTOhT0ugp24YmNayubpvOSaUhSVwEZ5JoN4nSdy+Sjfr4qL5lRUr3W6WZJepsKjci2LBwVcs5iuwzJd41KYlKhYUiecSjo/bzlAsoHDrceUqFhbKOrcaKv5i0XkPc4suZzKjTMYimovsANX0GAPFy6WJtBGoi/VflSnCANnjTfrJ2RV5rPclmz5ApFID4eZKFoqe0+NP6aEz0Jr1IZU+sRuRppyHtUqGiSbs8Cspq1LEO8o3CLVW3bHY5tnazbHTrmm53dReSxYN1rDi2PiSwaZjrmywzJT04ZJKAK0nL9xKskStfOd2ydpLd4lYPyUSFarhbbQK810t0PcgpQBtvpEdkgb1CerLmqe8yj1rJUATcMpz2uULcmZLG1jG8Mg3xdLZV7etAzypk2xHeoImKQ+5oqaTaITxriwwZltHbZ19T6YMPM2A+rIhNhut7rbgu47JiF2zD0xo+EdxmSE9kpR07YMfMoQDtG77ahlTO7oZkfXDjTimwcs7JUkYgwvccQf52XYhyxaNwQb1Kh07ttaCUQv9Dew/EkoIwZkkOzQVoO2XtzOYH2L4tC2R2sNUEyuNoQfzGHB5kClBdtxR0hX9RqXPsZk0gPoLxc+25ra/p8cz9fqkJCx3wNkPzQIrAesGl/Ib/wzGZhn0E+2NyS+Ps8+1DtKwf9gdguDXTCD2k9sjwzmXpkua1/mqzJrCUdW3QlgT1p0dRy+C29lc/PS/4mfOoCQ/x2M0taNHfrtWncG3P4NKAMdGgqXRHJVoPyh6cU2L+xwmerTgO+bIV8Mkr43s7PJ9XeE2gouzte54DHchZDOX+jYzY+S4I4vbtztQ7KuCcwdsqtvADyYx5XO9wRVzPOnYR6QFZh0AUo73jc/4lcJfckvMqZ0pEn8sxW7dJd4QuB+GeHhR/N4zDXPxjixz1B8EEVGJrkEU/6356bUED+0lFrjGZZBGaFnZOr4rb38hGI6Y2eXyTYjp7PijTx9ZkLMyRDDmFTwa6eZ9duvzky2s7MhQHyPoegl1TgAPIrni2i7NCVnee5/phi2xAqcCCW+1wFbabtWu2JP/rRHRerwIH+wUtcc4/i9IbshBA/4KopVEFw1W6G+P4MBbA4zPRDVRBszMm1qjauI74k76qCYJDfcyhouPAnWPM8KmyfKdcayIR4WHux5q8Hqmv+s6MwZe+pgtCR+ev6f9932atIylkq8y8pKSkpKVFt8xfKrUYxYZbdPwAAAABJRU5ErkJggg==";

  // static/explorer/Calculator-on.png
  var Calculator_on_default = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAYAAABV7bNHAAAACXBIWXMAAAsTAAALEwEAmpwYAAACYklEQVR4nO2cX07jMBDGv3CDBW6wLyDBA+KNK7DcgIIUD5GC7UqcoLQnAvYi+7DbPQV/bhDkAhJCJAV1HI/T+SQ/1ZLHv05mPLZsQKVKq6raxrjcw5gOZbVyb2FbEtnRFizNYM1/OGpEt2BjsPXKbPYEx5zDmafkE/82KHqEo7PYcK6TT3R1j7qOBec8+eS42mU54oVT1z9g6T75xNi8iB4XcZRNlmbJJ8XfpoyATEe2Mjew9Ct9Wv/Qgk3O3HZ40T8mOKOtDji3AArIVQFLd632s6R+W+23AyqPIV0LT2qxPywmV5a/OGodIPwmXdHt9wooFqACrtqJHozDGF1xUKQH+eonLP3pLWWHscKYmQAqeoXzHtJnniQOUG12e4fz1sLYCogyBwT9xBoN0jwuWmia97qShq6k+YO0LAnMYrIkPkjXZheTycYXRorTP49azPx9LSrRe/+MarF5yz8dt39WtZgvD3rvr4AoM0DQT6zRIM3jooWmea8LRehKmj9Iy5LALCZLft2DtBvEuZiJW4sN5FxsHrUWG8S5mI9ci2Vx7FMLKz7FAYKw7QuBgCBqA0wkIElbqIIBxZECWiIFtEQKaH0AFRqkvaZ56EKR+xOrtdRokgLKvliFbnc0SWuxAWyYvUm3XKGb9pBXrIqz3w74Ql2Y28qqqu32AehO/JVMZ3632s/2GoOjeSckiZd6vTnphMN2qTdIr4Wv4cMCV9yPnTg6Sz4xtmZOEUV2AI+bOJogqi7LEZx5yNBrHuJ5zkeF7ze8fREyQfKJL2kvNk77e2Dps6crpD7RlQyKSoVXPQO4QKSSqes89gAAAABJRU5ErkJggg==";

  // static/explorer/index.js
  if (window.DASHBOARD_STATIC_BUILD) start();
  function start() {
    const $ = (id) => document.getElementById(id), header = $("zhHeader"), page = $("zhPage"), detail = $("zhDetail");
    const tabs = ["全国", "城市", "小区成交", "对比", "我的"], icons = [Earth_default, Landmark_default, TradeSearch_default, Columns2_default, UserRound_default];
    const params = new URLSearchParams(location.search);
    const places = { bj: "北京", sh: "上海" }, cache = {}, compare = { bj: [[], []], sh: [[], []] };
    let city = params.get("city") === "sh" ? "sh" : "bj", tab = 0, sub = "", district = "全市", period = 1, mode = 0, board = 0, side = 0, top = 20, filter = "", query = "", limit = 30, compareMode = 0, personal = 0, sort = 0, regionSort = 0, regionReverse = false;
    let session = "", hadUnlimited = false, data, selection, sales = [], paid = false, user = accessState, prior = 0, dispose, toastTimeout, revision = 0, searchVersion = 0;
    let room = "", size = "", order = 0, month = "", profile = {}, overview2 = null, showHistory = false, hadMetered = false;
    const get = (k) => {
      try {
        return JSON.parse(localStorage.getItem("zh-web-" + k)) || [];
      } catch {
        return [];
      }
    };
    const save = (k, v) => {
      try {
        localStorage.setItem("zh-web-" + k, JSON.stringify(v));
      } catch {
        toast("浏览器无法保存，请检查隐私设置");
      }
    };
    const favorites = () => get(city + "-favorites"), recent = () => get(city + "-recent");
    const signed = () => user.tier !== "free";
    const insights = analysisPanel({
      login: () => openAccessDialog(),
      buy: () => contact(),
      load: (query2, signal) => cloud.communityInsight(query2, signal)
    });
    const memberCache = memberIndexes((...args) => cloud.rpc(...args));
    const full = () => city === "bj" && unmetered(user);
    const summaries = () => city === "bj" && (unmetered(user) || metered(user));
    const badge = () => user.is_admin ? "超级管理员" : user.tier === "paid" ? "会员中心" : signed() ? "我的账号" : "登录";
    const identity = () => JSON.stringify([user.user_id, identifier(), user.tier, !!user.is_admin, unmetered(user), metered(user)]);
    const inMarket = () => city === "bj" && tab === 1 && sub === "market";
    const place = () => places[city];
    const chosen = (i = compareMode) => compare[city][i];
    const heads = () => Object.keys(data.regions).filter((x) => x !== "全市");
    const lookup = (id) => data?.map?.get(id);
    const scope = (h) => ({ district: h[1], business_area: h[2], community: h[3] });
    const homeID = (r) => data?.homes?.find((h) => h[1] === r.district && h[2] === r.business_area && h[3] === r.community)?.[0];
    const cityLabel = (d) => d === "浦东" ? "浦东新区" : d === "全市" ? d : d + "区";
    const identifier = () => user.email || "";
    const nav = (title3, idx) => `<button class="z-link" data-tab="${idx}">${esc(title3)} 〉</button>`;
    const budgetLink = `<button class="z-link" data-action="loan"><img src="${Calculator_on_default}" alt="">算月供</button>`;
    const districtOptions = (list2, selected) => list2.map((x) => `<option value="${esc(x)}" ${selected === x ? "selected" : ""}>${esc(x || "全部行政区")}</option>`).join("");
    const citySwitch = () => `<label class="z-place"><select aria-label="切换城市" data-change="city">${Object.entries(places).map(([k, v]) => `<option value="${k}" ${k === city ? "selected" : ""}>${v}</option>`).join("")}</select></label>`;
    const directoryLink = '<button class="z-link" data-action="directory">全国查小区 〉</button>';
    const title2 = (name, right = "", hint = "") => `<div class="z-line z-title"><div><h1>${esc(name)}</h1>${hint ? `<p>${esc(hint)}</p>` : ""}</div><div class="z-actions">${right}</div></div>`;
    const blank = (msg) => `<div class="z-card z-empty">${esc(msg)}</div>`;
    const locked = () => `<div class="z-card z-empty">邮箱登录后可免费查询，不扣次数。<button class="z-primary" data-action="login">登录查看</button></div>`;
    const report2 = () => '<button class="z-link" data-action="market">地图与市场报告 〉</button>';
    function toast(msg) {
      $("zhToast").textContent = msg;
      $("zhToast").hidden = false;
      clearTimeout(toastTimeout);
      toastTimeout = setTimeout(() => $("zhToast").hidden = true, 2600);
    }
    function renderHeader() {
      const count = compare[city].flat().length;
      header.innerHTML = `<div class="z-bar"><button class="z-brand" data-tab="0"><i><img src="${House_on_default}" alt=""></i>智慧买房</button>
     ${tab > 0 && !(tab === 2 && !sub) ? citySwitch() : ""}
     <nav aria-label="主导航">${tabs.map((name, i) => `<button data-tab="${i}" ${i === tab ? 'aria-current="page"' : ""}><img src="${icons[i]}" alt="">${name}${i === 3 && count ? `<b>${count}</b>` : ""}</button>`).join("")}</nav>
     <div class="z-tools"><button data-action="contact">联系我<span>${unmetered(user) ? "" : " · 购买会员"}</span></button><button data-action="login" class="z-account">${badge()}</button></div></div>`;
    }
    function go(i, view = "", replace = false) {
      if (i !== 2 || view !== "detail") closeCommunityView();
      if (i !== tab) district = "全市";
      if (i === 1 && city !== "bj" && ["macro", "market"].includes(view)) view = "";
      tab = i;
      sub = view;
      selection = null;
      const key = "#" + ["national", "city", "homes", "compare", "me"][tab] + (view ? "/" + view : "");
      if (location.hash !== key) history[replace ? "replaceState" : "pushState"]({ tab, view }, "", key);
      render();
      window.scrollTo(0, 0);
    }
    function onRoute() {
      const [target, view] = location.hash.slice(1).split("/");
      const i = ["national", "city", "homes", "compare", "me"].indexOf(target);
      const tabParam = Number(params.get("tab"));
      go(i < 0 ? { 1: 1, 2: 1, 3: 2 }[tabParam] || 0 : i, ["market", "macro", "directory"].includes(view) ? view : "", true);
    }
    function teardown() {
      insights.close();
      dispose?.();
      dispose = null;
      releasePlot();
      revision++;
      searchVersion++;
      $("zhAccount").hidden = true;
      document.querySelector(".access-banner").hidden = true;
      $("communityDetail").hidden = true;
      $("marketSection").hidden = true;
      page.hidden = false;
      page.innerHTML = "";
      renderHeader();
    }
    const pending = /* @__PURE__ */ new Map();
    async function fetchIndex(id, summary) {
      const file = id + (summary ? "-city" : "-explorer");
      const path = `data/${file}.json.gz`;
      const sha = summary ? "" : header.dataset[id];
      const fetchLocal = async (signal) => {
        const controller = new AbortController(), cancel = () => controller.abort();
        signal.addEventListener("abort", cancel);
        const timer = setTimeout(cancel, 6e4);
        try {
          const res = await fetch("./" + path + (sha ? "?v=" + sha : ""), { signal: controller.signal });
          if (!res.ok) throw Error("数据目录加载失败");
          return new Uint8Array(await res.arrayBuffer());
        } finally {
          clearTimeout(timer);
          signal.removeEventListener("abort", cancel);
        }
      };
      const bytes = await globalThis.readPublicSnapshot(path, sha, fetchLocal);
      const body = bytes[0] === 31 ? new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))) : new Response(bytes);
      const obj = await body.json();
      if (!summary) obj.map = new Map(obj.homes.map((h) => [h[0], h]));
      return obj;
    }
    async function load(summary = false) {
      if (summaries()) return memberCache.load(summary, full());
      const id = city, key = summary ? id + "-city" : id;
      if (cache[id] || cache[key]) return cache[id] || cache[key];
      if (!pending.has(key)) {
        pending.set(key, fetchIndex(id, summary).then((obj) => cache[key] = obj).finally(() => pending.delete(key)));
      }
      return pending.get(key);
    }
    function fail(e) {
      console.warn("查询未完成", e.name);
      if (summaries()) return blank(/rate_limited/.test(e.message) ? "查询较频繁，请稍后重试。" : "最新数据暂时无法加载，请重试或重新登录。") + '<button class="z-primary" data-action="retry">重试加载最新数据</button>';
      return blank(/rate_limited/.test(e.message) ? "查询频繁，请稍后重试。" : "暂时无法读取数据，请检查网络后重试。") + '<button class="z-primary" data-action="retry">重新加载</button>';
    }
    async function render() {
      teardown();
      const tick = revision;
      if (tab === 0 || tab === 1 && sub === "macro") {
        page.innerHTML = tab === 0 ? title2("全国宏观", nav(place() + "行情", 1), "帮助大家消除买房信息差") : cityTabs();
        if (tab === 1) $("zStatus").textContent = "北京公开统计 · 所有用户均可查看";
        else if (!unmetered(user)) page.insertAdjacentHTML("beforeend", membership(user, "national"));
        page.insertAdjacentHTML("beforeend", '<div id="zMacro"></div>');
        dispose = window.ZhMacro.mount($("zMacro"), tab === 0 ? "national" : "beijing");
        return;
      }
      if (tab === 1 && sub === "market") {
        page.innerHTML = cityTabs() + (signed() && user.tier !== "registered" ? "" : membership(user, "market"));
        $("marketSection").hidden = false;
        window.HousingMarketAccess?.enter?.();
        if (state.result && state.trend) window.dispatchEvent(new Event("resize"));
        if (state.meta && !state.result) void analyze();
        if (!state.amapConfig?.configured) void loadPublicMapConfig();
        return;
      }
      page.innerHTML = blank("正在读取" + place() + (summaries() ? "最新行情" : "数据") + "…");
      try {
        if (tab === 2 && sub === "directory") {
          await directory();
          return;
        }
        if (tab === 4 && !recent().length && !favorites().length) {
          mine();
          return;
        }
        const loaded = await load(tab === 1 || tab === 3 && compareMode === 1);
        if (tick !== revision) return;
        data = loaded;
        if (loaded.map) compare[city][0] = chosen(0).filter((id) => loaded.map.has(id));
        if (tab === 1) {
          cityPage();
          if (!navigator.connection?.saveData) void load().catch(() => {
          });
        }
        if (tab === 2) browse();
        if (tab === 3) await comparePage();
        if (tab === 4) mine();
      } catch (e) {
        if (tick === revision) page.innerHTML = fail(e);
      }
    }
    const cityTabs = () => `<div class="z-line z-city-head"><div class="z-seg z-toggle"><button data-tab="1" aria-pressed="${!sub}">全市行情</button>${city === "bj" ? `<button data-action="macro" aria-pressed="${sub === "macro"}">城市宏观</button><button data-action="market" aria-pressed="${sub === "market"}">市场分析</button>` : ""}</div>${city === "bj" ? '<small id="zStatus"></small>' : ""}</div>`;
    const note2 = () => city === "bj" ? membership(user, tab === 1 ? "city" : "homes") : `<div class="z-notice">上海历史样本 · 截至 ${data.last}，8 月只含 2 天</div>`;
    const periodBar = () => seg(periods, period);
    const plus = (id, type = 0) => `<button class="z-plus" aria-pressed="${chosen(type).includes(id)}" data-add="${esc(id)}" data-kind="${type}" aria-label="${chosen(type).includes(id) ? "移出" : "加入"}对比 ${esc(type ? id : lookup(id)?.[3])}">${chosen(type).includes(id) ? "✓" : "+"}</button>`;
    function cityPage() {
      const [start2, end] = data.windows[period], region = data.regions[district] || data.regions["全市"];
      const [n, avg, growth] = region.periods[period];
      const d = district === "全市" ? place() : cityLabel(district);
      const districts = heads().sort((a, b) => {
        const x = data.regions[a].periods[period][regionSort], y = data.regions[b].periods[period][regionSort];
        return x == null ? 1 : y == null ? -1 : regionReverse ? x - y : y - x;
      });
      page.innerHTML = cityTabs() + title2(d + "二手房", directoryLink + budgetLink, data.latest ? "" : "免费至 " + data.last) + note2() + `<div class="z-grid"><div>${periodBar()}<div class="z-change z-line"><b>单价涨跌幅</b><span>${start2} 至 ${end}</span><b>${pct(growth)}</b></div><div id="zPlot"></div>
     <div class="z-card z-facts"><div>区间成交笔数<b>${(0, import_market.fmt)(n)} 笔</b></div><div>成交均价<b>${(0, import_market.fmt)(avg)} 元/㎡</b></div><div>${district === "全市" ? '<button class="z-link" data-tab="2">查小区 〉</button>' : '<button class="z-link" data-region="全市">返回全市 〉</button>'}</div></div>
     <p class="z-hint">区间统计按完整月计算。涨跌幅比较首尾各 ${period === 4 ? 12 : 3} 个月单价中位数，每端至少 3 笔。月度价格不足 3 笔留空。</p>
     ${city === "bj" ? `<div class="z-card z-line"><div><b>最新市场报告</b><p class="z-hint">样本至 2026-11-09 · 11 月仅含月初</p></div>${report2()}</div>` : ""}</div>
     <div class="z-card"><div class="z-line"><h2>行政区行情</h2><small>${periods[period]} · 点击看走势</small></div>
     <div class="z-row z-areas z-head"><span>区域</span>${["成交数", "均价", "涨跌幅"].map((t, i) => `<button data-sort="${i}">${t}${regionSort === i ? regionReverse ? "↑" : "↓" : "↕"}</button>`).join("")}<span>对比</span></div>
     ${districts.map((key) => {
        const [count, price2, p] = data.regions[key].periods[period];
        return `<div class="z-row z-areas ${district === key ? "z-selected" : ""}"><button data-region="${esc(key)}">${esc(cityLabel(key))}</button><span>${(0, import_market.fmt)(count)}</span><b>${(0, import_market.fmt)(price2)}</b>${pct(p)}${plus(key, 1)}</div>`;
      }).join("")}
     </div></div>`;
      plot($("zPlot"), [region], start2, data.latest ? data.last.slice(0, 7) : end, { partial: data.latest });
    }
    function homeRow(h, index2 = "", val = "", change3 = "", compact = false) {
      const [id, d, b, c] = h;
      return `<div class="z-row z-house ${compact ? "z-compact" : ""}">${compact ? "" : `<span class="z-num">${index2}</span>`}<button data-home="${id}"><b>${esc(c)}</b><small>${esc(cityLabel(d))} · ${esc(b)}</small></button><strong>${val}</strong>${compact ? "" : `<span>${change3}</span>`}${plus(id)}</div>`;
    }
    function browse() {
      page.innerHTML = `<div class="z-cover ${city}"><div>${citySwitch()}<b>二手房成交</b></div>${directoryLink}</div>
    ${seg(["热门榜", "全部小区"], mode, "mode", "z-switch")}
    <div class="z-browse"><div class="z-side">
    ${mode ? `<form class="z-find" id="zSearch"><input type="search" aria-label="搜索小区" value="${esc(query)}" maxlength="60" placeholder="小区、商圈或拼音首字母"><button>搜索</button></form>` : seg(["最热成交榜", "涨跌幅榜", "绝对价格榜", "溢价空间榜"], board, "board", "z-board")}
    <div class="z-selects"><select aria-label="行政区" data-change="filter">${districtOptions(["", ...heads()], filter)}</select>
     ${mode ? `<select aria-label="排序" data-change="sort">${["近1年成交最多", "历史成交最多", "小区名称"].map((name, i) => `<option value="${i}" ${i === sort ? "selected" : ""}>${name}</option>`).join("")}</select>` : `<select aria-label="时间范围" data-change="period">${periods.map((p, i) => `<option value="${i}" ${i === period ? "selected" : ""}>${p}</option>`).join("")}</select><select aria-label="排行数" data-change="top">${[20, 30].map((x) => `<option value="${x}" ${top === x ? "selected" : ""}>Top ${x}</option>`).join("")}</select>`}
    </div>
    ${!mode && board ? seg([[], ["涨幅榜", "跌幅榜"], ["成交单价", "成交总价"], ["溢价榜", "议价榜"]][board], side, "side") : ""}
    ${note2()}
    ${city === "bj" && !data.latest ? '<p class="z-hint">当前展示免费历史，截至 2026-01-01</p>' : ""}
    ${mode ? '<p class="z-hint">可搜索小区、区域、商圈、全拼或首字母。</p>' : `<details class="z-hint"><summary>${data.windows[period].slice(0, 2).join(" 至 ")}　统计口径</summary>按完整月排名，涨跌比较首尾各 ${period === 4 ? 12 : 3} 个月单价中位数。价格和涨跌两端至少 3 笔，溢价及议价按成交与挂牌之差占挂牌价比例的绝对值分方向统计，取至少 3 笔的中位数。</details>`}
    <div class="z-desk-actions">${nav("查看对比", 3)}${budgetLink}</div></div><div id="zResults" class="z-card"></div></div>`;
      if (mode) {
        const form = $("zSearch");
        form.oninput = () => {
          query = form.elements[0].value;
          limit = 30;
          list();
        };
        form.onsubmit = (e) => {
          e.preventDefault();
          query = form.elements[0].value;
          list();
          form.elements[0].blur();
        };
      }
      list();
    }
    function list() {
      const host = $("zResults"), key = [0, 3, 1, 4][board] + (board >= 2 ? side : 0);
      const words = query.trim().toLowerCase().split(/\s+/);
      let rows = data.homes.filter((h) => !filter || h[1] === filter);
      if (mode) {
        if (query.trim()) rows = rows.filter((h) => words.every((w) => [h[1], cityLabel(h[1]), h[2], h[3], h[4], cityLabel(h[1]) + h[2] + h[3]].join("|").toLowerCase().includes(w)));
        rows.sort((a, b) => sort === 2 ? a[3].localeCompare(b[3], "zh-Hans") : sort === 1 ? b[5] - a[5] : b[7][0] - a[7][0] || b[5] - a[5]);
      } else {
        rows = rows.filter((h) => {
          const v = h[6 + period][key];
          return v != null && (board !== 1 ? v > 0 : side ? v < 0 : v > 0);
        });
        rows.sort((a, b) => Math.abs(b[6 + period][key]) - Math.abs(a[6 + period][key]));
      }
      const heading = mode ? sort === 0 ? "近1年成交" : "历史成交" : ["成交笔数", "涨跌幅", side ? "总价 / 万" : "单价 / 元", "幅度"][board];
      host.innerHTML = `<div class="z-row z-house z-head ${mode ? "z-compact" : ""}">${mode ? "" : "<span>#</span>"}<span>${mode ? (0, import_market.fmt)(rows.length) + " 个小区" : "小区"}</span><span>${heading}</span>${mode ? "" : `<span>${board ? "成交笔数" : "涨跌幅"}</span>`}<span>对比</span></div>` + rows.slice(0, mode ? limit : top).map((h, i) => {
        if (mode) return homeRow(h, "", (0, import_market.fmt)(sort === 0 ? h[7][0] : h[5]) + " 笔", "", true);
        const v = h[6 + period];
        return homeRow(h, i + 1, board === 1 ? pct(v[key]) : board === 3 ? (0, import_market.fmt)(v[key], 2) + "%" : (0, import_market.fmt)(v[key], key === 2 ? 2 : 0), board ? (0, import_market.fmt)(v[0]) : pct(v[3]));
      }).join("") + (mode && rows.length > limit ? '<button class="z-link z-more" data-action="more">加载更多</button>' : "");
      host.classList.toggle("z-result-empty", rows.length === 0);
      const version = ++searchVersion;
      if (!rows.length) {
        host.innerHTML = blank("未找到符合条件的小区，请更换关键词或筛选条件。");
        if (mode && city === "bj" && !filter && query.trim().length > 1) {
          cloud.rpc("housing_search_catalog", { p_query: query.trim() }).then((results) => {
            if (version !== searchVersion || !results?.length) return;
            host.replaceChildren();
            for (const r of results) {
              const b = document.createElement("button");
              b.className = "z-link z-more";
              b.textContent = `${r.community} · ${r.district} · ${r.business_area} · 仅付费期`;
              b.onclick = () => openCommunity(r, true);
              host.appendChild(b);
            }
          }).catch(() => {
          });
        }
      }
    }
    const archive = (kind, id, q = "", p = 0) => cloud.rpc("housing_explorer", { p_kind: kind, p_code: id, p_query: q, p_page: p });
    const parseSH = (rows) => rows.map(([sale_date, layout, orientation, floor, area, listing_price, sale_price, unit_price, cycle_days]) => ({ sale_date, layout, orientation, floor, area, listing_price, sale_price, unit_price, cycle_days }));
    const visibleRows = async (h) => {
      if (city === "sh") return parseSH((await archive("sh", h[0])).sales);
      const latest = !!data.latest;
      const request = new URLSearchParams({ ...scope(h), end_month: latest ? "2025-12" : data.end, window: "6", metric: "median", compare: "adjacent" });
      const local = DashboardData.communityDetail(request).then((r) => r.transactions).catch((e) => {
        if (latest && /未找到.*成交记录/.test(e.message)) return [];
        throw e;
      });
      if (!latest || !full()) return local;
      const current = cloud.rpc("housing_bj_latest", { p_section: "home", ...communityArgs(scope(h)), p_request_id: crypto.randomUUID() }).then((r) => r.transactions || []).catch((e) => {
        if (e.message === "no_new_data") return [];
        throw e;
      });
      const [old, recent2] = await Promise.all([local, current]);
      return [...old.filter((r) => r.sale_date <= "2026-01-01"), ...recent2.filter((r) => r.sale_date > "2026-01-01")];
    };
    async function comparePage() {
      const group = chosen();
      const aggregateOnly = city === "bj" && data.latest && !full();
      const options2 = compareMode ? heads().map((d) => [d, cityLabel(d)]) : data.homes.map((h) => [h[0], h[3] + " · " + h[1] + " " + h[2]]);
      page.innerHTML = title2("同口径对比", budgetLink + (group.length >= 2 ? insightButton(true, aggregateOnly) : "")) + seg(["小区对比", "行政区对比"], compareMode, "compare", "z-toggle") + `<div class="z-choices">${group.map((id) => `<button data-add="${esc(id)}" data-kind="${compareMode}">${esc(compareMode ? cityLabel(id) : lookup(id)?.[3])}　×</button>`).join("")}
    ${group.length < 3 ? `<button class="z-add" data-action="choose">＋ 选${compareMode ? "行政区" : "小区"}</button>` : ""}</div><div id="zChoose" class="z-card" hidden></div>
    <div id="zCompare"></div>`;
      const chooser = $("zChoose");
      function showOptions() {
        chooser.hidden = !chooser.hidden;
        if (chooser.hidden) return;
        chooser.innerHTML = `<div class="z-find"><input type="search" aria-label="添加对比" placeholder="搜索${compareMode ? "行政区" : "小区或商圈"}"><button data-action="choose">收起</button></div><div id="zPick"></div>`;
        const field = chooser.querySelector("input");
        field.oninput = () => {
          const choices = options2.filter(([id, t]) => !group.includes(id) && t.toLowerCase().includes(field.value.trim().toLowerCase())).slice(0, 10);
          $("zPick").innerHTML = choices.map(([id, t]) => `<button class="z-option" data-add="${esc(id)}" data-kind="${compareMode}">${esc(t)}<b>＋</b></button>`).join("") || blank("暂无匹配项");
        };
        field.oninput();
      }
      const choose = page.querySelector('[data-action="choose"]');
      if (choose) choose.onclick = () => {
        if (chooser.hidden) showOptions();
        chooser.querySelector("input")?.focus();
      };
      chooser.onclick = (e) => {
        if (e.target.closest("[data-action=choose]")) showOptions();
      };
      if (group.length < 2) {
        showOptions();
        $("zCompare").innerHTML = '<p class="z-hint">选择同一城市的 2 至 3 个对象，按相同月份和指标比较。</p>';
        return;
      }
      const result = $("zCompare");
      if (!compareMode && city === "sh" && !signed()) {
        result.innerHTML = locked();
        return;
      }
      const tick = revision;
      const [start2, end] = data.windows[period];
      result.innerHTML = blank("正在汇总可见成交…");
      const rows = await Promise.all(group.map(async (id) => {
        if (compareMode) return { name: cityLabel(id), ...data.regions[id] };
        const h = lookup(id);
        const same = group.filter((k) => lookup(k)?.[3] === h[3]);
        const [transactions, summary] = await Promise.all([visibleRows(h), aggregateOnly ? memberCache.trend(scope(h), data) : null]);
        return { transactions, district: h[1], areaName: h[2], name: same.length > 1 ? h[1] + "·" + h[2] + "·" + h[3] : h[3], months: { ...byMonth(transactions), ...summary?.months }, periods: [h[6 + period]] };
      }));
      if (tick !== revision) return;
      result.innerHTML = `<div class="z-grid"><div>${periodBar()}<div id="zPlot"></div></div><div class="z-card"><h2>区间数据</h2>
    <p class="z-hint">${start2} 至 ${end} · ${data.latest ? "已含最新完整月" : "仅对比免费完整月"}，不扣次数</p>
    ${rows.map((item) => {
        const [n, p, , v] = compareMode ? [...item.periods[period].slice(0, 2), null, item.periods[period][2]] : item.periods[0];
        return `<div class="z-stat"><b>${esc(item.name)}</b><div class="z-line"><span>成交 ${(0, import_market.fmt)(n)} 笔</span><span>${compareMode ? "均价" : "中位数"} ${(0, import_market.fmt)(p)} 元/㎡</span><b>${pct(v)}</b></div></div>`;
      }).join("")}
    <p class="z-hint">涨跌比较首尾各 ${period === 4 ? 12 : 3} 个月中位数，每端至少 3 笔。成交较少时，请结合户型和面积核对可比性。</p></div></div>`;
      if (aggregateOnly) result.insertAdjacentHTML("beforeend", '<p class="z-hint">最新汇总不扣次。AI 历史对比使用截至 2025 年 12 月的完整月数据。</p>');
      else if (!compareMode) result.insertAdjacentHTML("beforeend", review(rows, start2, end, city));
      plot($("zPlot"), rows, start2, data.latest ? data.last.slice(0, 7) : end, {
        compare: true,
        partial: data.latest,
        volume: aggregateOnly && rows.every((r) => !Number.isFinite(r.months[end]?.[0]))
      });
    }
    function profileHTML(p) {
      const facts = [["竣工年份", p.year, " 年"], ["总户数", p.households, " 户"], ["绿化率", p.greenRate, "%"], ["建筑类型", p.buildingType], ["物业类型", p.propertyType], ["房屋性质", p.ownership]];
      return `<div class="z-profile">${p.address ? `<p>${esc(p.address)}</p>` : ""}<div class="z-facts">${facts.filter((x) => x[1] != null && x[1] !== "").map(([k, v, u]) => `<div>${k}<b>${esc(v)}${u || ""}</b></div>`).join("")}</div><small>档案批次 ${esc(p.snapshot || "2026-09")}${p.marketAligned === false ? " · 商圈划分有差异，请核对地址" : ""}</small></div>`;
    }
    async function directory() {
      const req = revision;
      page.innerHTML = title2("全国查小区", nav("回到小区", 2), "按所在城市查询住宅档案");
      if (!signed()) {
        page.insertAdjacentHTML("beforeend", locked());
        return;
      }
      const names = await (await fetch("./data/directory-cities.json")).json();
      if (req !== revision) return;
      page.insertAdjacentHTML("beforeend", `<div class="z-card"><form id="zDirectory"><input aria-label="档案城市" list="zPlaces" placeholder="输入城市" value="${place()}" required><datalist id="zPlaces">${names.map((c) => `<option value="${esc(c)}"></option>`).join("")}</datalist><input type="search" placeholder="小区、区域或地址" required maxlength="60"><button class="z-primary">搜索</button></form><p class="z-hint">收录 ${names.length} 个城市和地区标签，含县级地区。档案不含房价。</p><div id="zMatches"></div></div>`);
      const f = $("zDirectory"), out = $("zMatches");
      async function run(c, q, p) {
        const id = ++searchVersion;
        if (!names.includes(c) || !q) {
          out.innerHTML = blank("请选择已收录的城市，填写小区名、区域或地址。");
          return;
        }
        if (!p) out.innerHTML = blank("正在查询…");
        try {
          const hits = await archive("directory", c, q, p);
          if (req !== revision || id !== searchVersion) return;
          if (!p) out.innerHTML = "";
          out.querySelector("button")?.remove();
          out.insertAdjacentHTML("beforeend", hits.slice(0, 20).map(([name, d, b, address, year, households, greenRate, buildingType, propertyType, ownership]) => `<details class="z-stat"><summary><b>${esc(name)}</b>　${esc(c)} · ${esc(d)} · ${esc(b)}</summary>${profileHTML({ address, year, households, greenRate, buildingType, propertyType, ownership })}</details>`).join("") || blank("未找到匹配档案"));
          if (hits.length > 20) {
            out.insertAdjacentHTML("beforeend", '<button class="z-link z-more">加载更多</button>');
            out.querySelector("button").onclick = () => run(c, q, p + 1);
          }
        } catch (e) {
          if (req === revision && id === searchVersion) out.innerHTML = fail(e);
        }
      }
      f.onsubmit = (e) => {
        e.preventDefault();
        run(f.elements[0].value.trim().replace(/市$/, ""), f.elements[1].value.trim(), 0);
      };
    }
    function mine() {
      const ids = personal ? favorites() : recent();
      page.innerHTML = title2("我的", budgetLink) + `<div class="z-grid"><div>
    <div class="z-plot z-member"><div class="z-line"><b id="zTier"></b><button data-action="login">${user.is_admin ? "账号详情" : signed() ? "兑换会员码" : "邮箱登录"} 〉</button></div>
    <p id="zQuota"></p><p id="zEmail"></p><div class="z-line"><button data-action="contact">${user.is_admin ? "联系我" : "联系我 · 购买会员"}</button>${signed() ? '<button data-action="logout">退出登录</button>' : ""}</div></div>
    <div class="z-card z-menu"><button data-action="plans">预算方案 〉</button><button data-action="directory">全国查小区 〉</button><button data-action="guide">使用指南 〉</button><button data-action="contact">联系与反馈 〉</button>
    ${user.is_admin ? '<a href="./admin.html">管理员后台 〉</a>' : ""}</div></div>
    <div>${seg(["浏览记录 · " + recent().length, "收藏小区 · " + favorites().length], personal, "personal")}
    <div class="z-card"><div class="z-line"><h2>${place()} · ${personal ? "收藏小区" : "浏览记录"}</h2>${!personal && ids.length ? '<button class="z-link" data-action="clean">清空记录</button>' : nav("查小区", 2)}</div>
    ${ids.map(lookup).filter(Boolean).map((h) => homeRow(h, "", (0, import_market.fmt)(h[5]) + " 笔", "", true)).join("") || blank(personal ? "在小区详情页点击收藏，方便下次查看。" : "查看小区后，浏览记录会出现在这里。")}
    <p class="z-hint">浏览记录、收藏及预算方案仅保存在当前浏览器。</p></div></div></div>`;
      quota();
    }
    function quota() {
      if (!$("zTier")) return;
      $("zTier").textContent = $("accessTier").textContent;
      $("zQuota").textContent = signed() ? $("accountQuota").textContent : "北京成交免费至 2026-01-01。登录并兑换会员码后，可查至 2026-11-09。";
      $("zEmail").textContent = identifier() + (user.expires_at && user.tier === "paid" ? " · 有效至 " + new Date(user.expires_at).toLocaleDateString("zh-CN") : "");
    }
    function clearDetail() {
      insights.close();
      revision++;
      window.dispatchEvent(new Event("zh-clear"));
      sales = [];
      paid = false;
      profile = {};
      overview2 = null;
      showHistory = false;
      month = room = size = "";
      order = 0;
      detail.innerHTML = "";
      if (sub === "detail") releasePlot();
    }
    function beginDetail(item) {
      if (sub !== "detail") {
        prior = tab;
        history.pushState({ tab: 2 }, "", "#homes/detail");
      }
      city = "bj";
      data = summaries() ? memberCache.catalog() : cache.bj;
      tab = 2;
      sub = "detail";
      teardown();
      selection = { ...item, id: homeID(item) };
      page.hidden = true;
      $("communityDetail").hidden = false;
      detail.innerHTML = blank("正在读取成交记录…");
      window.scrollTo(0, 0);
    }
    async function renderDetail(result, isPaid, warning = "") {
      const tick = revision;
      let loaded = data;
      try {
        loaded ||= await load();
      } catch (e) {
        if (tick === revision) detail.innerHTML = fail(e);
        return;
      }
      if (tick !== revision || !selection) return;
      data = loaded;
      selection.id ??= homeID(selection);
      sales = result?.transactions || [];
      paid = isPaid;
      if (!paid && metered(user) && data.latest) {
        try {
          const summary = await memberCache.trend(selection, data);
          if (tick !== revision) return;
          overview2 = summary;
        } catch {
          if (tick !== revision) return;
          warning ||= "最新汇总暂时无法读取，当前显示免费历史。";
        }
      }
      if (result && !state.amapConfig?.configured && !state.mapConnectionFailed) void loadPublicMapConfig();
      remember();
      drawHome(warning);
      if (signed() && selection.id) {
        try {
          const res = await archive("bj", selection.id);
          if (tick !== revision) return;
          profile = res.profile;
          if ($("zProfile")) $("zProfile").innerHTML = profileBox();
        } catch {
          if (tick === revision && $("zProfile")) $("zProfile").textContent = "档案暂时无法读取";
        }
      }
    }
    function remember() {
      const id = selection?.id;
      if (id) save(city + "-recent", [id, ...recent().filter((k) => k !== id)].slice(0, 30));
    }
    async function openHome(id) {
      const h = lookup(id);
      if (!h) return;
      if (city === "bj") {
        if (!state.meta) {
          const tick2 = revision;
          for (let i = 0; i < 60 && !state.meta; i++) await new Promise((resolve) => setTimeout(resolve, 100));
          if (tick2 !== revision) return;
          if (!state.meta) {
            toast("数据尚未就绪，请稍后重试");
            return;
          }
        }
        return openCommunity(scope(h), true);
      }
      if (sub !== "detail") {
        prior = tab;
        history.pushState({ tab: 2 }, "", "#homes/detail");
      }
      tab = 2;
      sub = "detail";
      teardown();
      clearDetail();
      selection = { ...scope(h), id };
      remember();
      window.scrollTo(0, 0);
      const tick = revision;
      if (!signed()) {
        page.innerHTML = title2(h[3], nav("返回小区", 2), h[1] + " · " + h[2]) + locked();
        return;
      }
      page.innerHTML = blank("正在读取上海历史…");
      try {
        const res = await archive("sh", id);
        if (tick !== revision) return;
        sales = parseSH(res.sales).sort((a, b) => b.sale_date.localeCompare(a.sale_date));
        profile = res.profile;
        page.hidden = true;
        $("communityDetail").hidden = false;
        drawHome();
      } catch (e) {
        if (tick === revision) page.innerHTML = fail(e);
      }
    }
    function profileBox() {
      if (!signed()) return '<button class="z-link" data-action="login">登录查小区档案 〉</button>';
      if (!Object.keys(profile).length) return "<small>暂无已匹配档案</small>";
      return `<details><summary>小区档案<span>　${esc(profile.address || "查看详情")}</span></summary>${profileHTML(profile)}</details>`;
    }
    const options = (key, pairs, v) => `<select data-change="${key}" aria-label="${esc(pairs[0][1])}">${pairs.map(([x, t]) => `<option value="${esc(x)}" ${x == v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    function filtered() {
      return sales.filter((r) => (!room || r.layout === room) && (!size || r.area >= Number(size.split(",")[0]) && r.area < Number(size.split(",")[1])));
    }
    function drawSummary() {
      const [start2, end] = data.windows[period], last = data.last.slice(0, 7);
      const months = { ...byMonth(sales), ...overview2.months };
      const keys = Object.keys(overview2.months).filter((k) => k >= start2 && k <= last).sort().reverse();
      const volume = !Number.isFinite(months[end]?.[0]);
      detail.insertAdjacentHTML("beforeend", `<div class="z-grid z-home-grid"><div>${periodBar()}
     <div id="zPlot"></div>
     <p class="z-hint">2026 年起每月每项指标至少 3 笔才显示中位数，11 月仅含 1 至 9 日。查看最新逐套成交后，AI 分析会纳入最新完整月。</p>
     <div class="z-line">${sales.length ? '<button class="z-link" data-action="history">免费逐套历史与筛选 〉</button>' : ""}${nav("对比小区", 3)}</div></div>
     <div id="zOverview" class="z-card"><div class="z-line"><h2>2026 年成交</h2><small>所选区间 · 按月汇总</small></div>
     <div class="z-month-summary z-head"><span>月份</span><span>成交笔数</span><span>单价中位数（元/㎡）</span></div>
     ${keys.map((k) => `<div class="z-month-summary"><span>${esc(k)}</span><b>${(0, import_market.fmt)(months[k][7])}</b><b>${(0, import_market.fmt)(months[k][0])}</b></div>`).join("") || '<p class="z-hint">所选区间内暂无成交</p>'}
     </div></div>`);
      plot($("zPlot"), [{ months }], start2, last, { partial: true, volume });
    }
    function drawHome(warning = "") {
      if (!selection) return;
      const { id, district: district2, business_area, community } = selection;
      const rows = filtered();
      const preview2 = overview2 && overview2.new_count > 0 && !showHistory;
      const end = paid ? "2026-11" : data.latest ? "2025-12" : data.end, start2 = period === 4 ? data.windows[4][0] : monthShift(end, 1 - data.windows[period][2]);
      const latest = paid ? "2026-11-09" : data.last;
      const lastSale = paid ? sales.reduce((date, r) => date > r.sale_date ? date : r.sale_date, "") : "";
      const layouts = [...new Set(sales.map((r) => r.layout))].filter(Boolean).sort();
      $("communityDetail").dataset.city = city;
      detail.innerHTML = `<div class="z-line z-crumb"><button data-action="back">‹ 返回</button><span>${esc(place())} 〉 ${esc(district2)} 〉 ${esc(business_area)}</span><button data-action="records">${preview2 ? "月度汇总" : "逐套成交"} ↓</button></div>
    ${title2(community, id ? `<button class="z-link" data-action="favorite">${favorites().includes(id) ? "♥ 已收藏" : "♡ 收藏"}</button>${plus(id)}` : "")}
    <div class="z-line z-meta"><div id="zProfile">${profileBox()}</div><div class="z-actions">${budgetLink}${id && sales.length ? insightButton(false, !!overview2) : ""}</div></div>
    ${city === "bj" && !paid ? full() && /暂未收录新数据/.test(warning) ? "" : membership(user, "detail", overview2) : `<p class="z-hint z-current">${paid ? "本小区最近成交 " + esc(lastSale) : "上海历史"} · 数据截至 ${latest}，末月不完整</p>`}
    ${warning ? `<p role="status" class="z-hint">${esc(warning)}</p>` : ""}`;
      if (preview2) return drawSummary();
      detail.insertAdjacentHTML("beforeend", `${city === "bj" && !paid ? `<div class="z-line"><p class="z-hint">免费成交截至 2026-01-01</p>${showHistory ? '<button class="z-link" data-action="history">返回最新走势 〉</button>' : ""}</div>` : ""}
    ${sales.length ? `<div class="z-grid z-home-grid"><div>${periodBar()}
     <div class="z-selects">${options("room", [["", "户型不限"], ...layouts.map((x) => [x, x])], room)}${options("size", [["", "面积不限"], ["0,60", "60㎡ 以下"], ["60,90", "60–90㎡"], ["90,120", "90–120㎡"], ["120,501", "120㎡ 及以上"]], size)}${options("order", [[0, "最新成交"], [1, "单价从低到高"], [2, "总价从低到高"]], order)}</div>
     <div id="zPlot"></div>
     <p class="z-hint">按月展示筛选后的成交样本。虚线连接非连续月份，稀疏样本易受户型和面积影响。</p>
     <div class="z-line">${city === "bj" ? '<button class="z-link" data-action="advanced">滑动趋势与地图 ↓</button>' : ""}${nav("对比小区", 3)}</div></div>
     <div id="zRecords" class="z-card"></div></div>` : blank("该小区在免费范围内暂无成交。")}`);
      if (!sales.length) return;
      const completeEnd = paid ? monthShift(end, -1) : end;
      const completeStart = period === 4 ? start2 : monthShift(completeEnd, 1 - data.windows[period][2]);
      $("zPlot").insertAdjacentHTML("afterend", review([{ name: community, district: district2, areaName: business_area, transactions: rows }], completeStart, completeEnd, city));
      plot($("zPlot"), [{ months: byMonth(rows) }], completeStart, end, { partial: paid, onMonth: (m) => {
        month = m;
        records();
        $("zRecords").scrollIntoView({ block: "start" });
      } });
      records();
    }
    function records() {
      const rows = filtered().filter((r) => !month || r.sale_date.startsWith(month));
      rows.sort((a, b) => order === 1 ? a.unit_price - b.unit_price : order === 2 ? a.sale_price - b.sale_price : b.sale_date.localeCompare(a.sale_date));
      const box = $("zRecords");
      box.innerHTML = `<div class="z-line"><h2>逐套成交 · ${(0, import_market.fmt)(rows.length)} 笔</h2>${month ? `<button class="z-link" data-action="allMonths">${month} ×</button>` : "<small>参考价 · 万元及元/㎡</small>"}</div>
    <div class="z-ledger"><div class="z-trade z-head"><span>户型 / 日期</span><span>总价 / 挂牌</span><span>单价 / 面积</span><span>议价 / 周期</span></div>
    ${rows.map((r, i) => {
        const gap = r.listing_price ? 100 * (1 - r.sale_price / r.listing_price) : null;
        return `<details><summary class="z-trade"><div>${esc(r.layout)}<small>${r.sale_date.slice(2).replaceAll("-", ".")}</small></div><div>${(0, import_market.fmt)(r.sale_price, 2)}万<small>${r.listing_price ? (0, import_market.fmt)(r.listing_price, 2) + "万" : "—"}</small></div><div>${(0, import_market.fmt)(r.unit_price)}<small>${(0, import_market.fmt)(r.area, 2)}㎡</small></div><div>${gap == null ? "—" : (gap < 0 ? "溢" : "") + (0, import_market.fmt)(Math.abs(gap), 2) + "%"}<small>${r.cycle_days ? r.cycle_days + " 天" : "—"}</small></div></summary>
      <div class="z-line z-more-info"><span>${esc(r.floor)}　${esc(r.orientation)}<br>${r.sale_date} · ${(0, import_market.fmt)(r.unit_price)} 元/㎡</span><button class="z-link" data-calc="${i}">算月供 〉</button></div></details>`;
      }).join("") || blank("当前条件下暂无成交")}</div>`;
      box.querySelectorAll("[data-calc]").forEach((b) => b.onclick = () => {
        const r = rows[Number(b.dataset.calc)];
        openBudget(Number(r.sale_price.toFixed(2)), city === "sh" || r.sale_date > "2026-01-01");
      });
    }
    function accountChanged(next) {
      const previous = session, wasUnlimited = hadUnlimited, wasMetered = hadMetered;
      const sameUser = user.user_id === next.user_id && identifier() === (next.email || "");
      const oldEmail = identifier(), oldQuota = user.remaining_views;
      user = next;
      session = identity();
      hadUnlimited = unmetered(next);
      hadMetered = metered(next);
      quota();
      const changed2 = previous !== session;
      if (!changed2) {
        if (hadMetered && oldQuota !== next.remaining_views) {
          document.querySelectorAll("[data-member-quota]").forEach((el) => el.textContent = String(next.remaining_views));
        }
        return;
      }
      const lastView = sub === "detail" && city === "bj" && wasMetered && sameUser && user.tier === "paid" && user.remaining_views === 0 && typeof privateVisible !== "undefined" && privateVisible;
      insights.close();
      memberCache.reset();
      if ((wasUnlimited || wasMetered) && city === "bj") data = lastView && data?.windows ? { windows: data.windows } : cache.bj;
      if ((wasUnlimited || wasMetered) && (!sameUser || !hadUnlimited && !hadMetered)) compare.bj[0] = [];
      renderHeader();
      if (sub === "detail" && selection) {
        if (city === "sh") void openHome(selection.id);
        if (city === "bj" && currentSelection && !lastView && (hadUnlimited || wasUnlimited || hadMetered || wasMetered)) {
          void openCommunity(currentSelection, true);
        }
      } else {
        if (tab === 1 && sub === "market") {
          page.innerHTML = cityTabs() + (signed() && user.tier !== "registered" ? "" : membership(user, "market"));
        } else void render();
      }
      if (!oldEmail && identifier() && (sub === "directory" || city === "sh" && sub === "detail")) $("accessDialog").close();
    }
    function add(id, kind) {
      const arr = chosen(kind), at = arr.indexOf(id);
      if (at === -1) {
        if (arr.length >= 3) return toast("最多同时对比 3 个，请先移除一个");
        arr.push(id);
      } else arr.splice(at, 1);
      compareMode = kind;
      if (tab === 3) return render();
      renderHeader();
      document.querySelectorAll("[data-add]").forEach((b) => {
        if (b.dataset.add === id && Number(b.dataset.kind) === kind) b.outerHTML = plus(id, kind);
      });
      toast(at === -1 ? "已加入对比" : "已移出对比");
    }
    function contact() {
      openAccessDialog();
      $("purchasePhone").focus({ preventScroll: true });
      const dialog = $("accessDialog");
      dialog.classList.add("z-contact-only");
      const login = document.createElement("button");
      login.textContent = user.is_admin ? "查看管理员账号" : signed() ? "已有会员码，去兑换" : "登录 / 兑换会员码";
      login.className = "primary-button full-button";
      const reset = () => {
        dialog.classList.remove("z-contact-only");
        login.remove();
      };
      login.onclick = () => {
        reset();
        openAccessDialog();
        dialog.scrollTop = 0;
      };
      dialog.appendChild(login);
      dialog.scrollTop = 0;
      dialog.addEventListener("close", reset, { once: true });
    }
    function search() {
      mode = 1;
      query = "";
      filter = "";
      limit = 30;
      go(2);
      requestAnimationFrame(() => $("zSearch")?.querySelector("input").focus());
    }
    function showInsights() {
      const multi = tab === 3, region = multi && compareMode === 1;
      if (!multi && (!selection?.id || sub !== "detail" || !sales.length)) return;
      const codes = multi ? chosen().slice() : [selection.id];
      if (multi && codes.length < 2) return;
      const names = /* @__PURE__ */ new Map();
      let preview2 = "";
      const current = city === "bj" && (multi ? full() && !!data.latest : paid);
      const scope2 = city === "sh" ? "sh-history" : current ? "bj-current" : "bj-history";
      const end = current ? "2026-10" : city === "sh" ? data.end : "2025-12";
      const start2 = period === 4 ? data.windows[4][0] : monthShift(end, 1 - data.windows[period][2]);
      for (const code of codes) {
        const h = region ? null : lookup(code);
        const same = multi && h && codes.some((id) => id !== code && lookup(id)?.[3] === h[3]);
        const name = region ? cityLabel(code) : multi ? same ? h[1] + " · " + h[2] + " · " + h[3] : h[3] : selection.community;
        names.set(region ? "d:" + code : code, name);
      }
      if (multi) preview2 = Array.from(names.values()).join("、") + " 将按相同月份对比。";
      else {
        const samples = sales.filter((t) => t.sale_date.slice(0, 7) >= start2 && t.sale_date.slice(0, 7) <= end);
        const months = new Set(samples.map((r) => r.sale_date.slice(0, 7))).size;
        preview2 = `在当前可见区间，${(0, import_market.fmt)(samples.length)} 笔成交分布在 ${months} 个月。` + (samples.length < 6 || months < 3 ? "本期样本有限，可先核对具体房源。" : "开通会员可核对具体房源的报价。");
      }
      const member = user.is_admin === true || user.tier === "paid" && Date.parse(user.expires_at) > Date.now();
      const receipt = current && !multi && !unmetered(user) && typeof communityReceipt === "string" ? communityReceipt : null;
      insights.open({
        names,
        preview: preview2,
        period,
        start: start2,
        end,
        scope: scope2,
        receipt,
        member,
        district: region,
        signed: signed(),
        rows: multi ? null : sales,
        room,
        size,
        label: (id) => lookup(id)?.[3],
        profile: () => profile
      });
    }
    function back() {
      go(prior === 2 ? 2 : prior, "", true);
    }
    const actions = {
      insight: showInsights,
      bjCity: () => {
        if (city !== "bj") {
          city = "bj";
          district = "全市";
          filter = query = "";
        }
        go(1);
      },
      retry: () => sub === "detail" && selection ? city === "bj" ? openCommunity(selection, true) : openHome(selection.id) : render(),
      market: () => {
        if (city !== "bj") {
          city = "bj";
          district = "全市";
          filter = query = "";
        }
        go(1, "market");
      },
      macro: () => go(1, "macro"),
      directory: () => go(2, "directory"),
      loan: () => openBudget(),
      plans: () => budgetList(),
      login: openAccessDialog,
      logout: () => logout(),
      contact,
      guide: () => $("openGuide").click(),
      back,
      more: () => {
        limit += 30;
        list();
      },
      clean: () => {
        save(city + "-recent", []);
        mine();
      },
      records: () => ($("zOverview") || $("zRecords"))?.scrollIntoView({ block: "start" }),
      history: () => {
        showHistory = !showHistory;
        month = room = size = "";
        order = 0;
        drawHome();
      },
      advanced: () => {
        document.querySelector(".detail-header").scrollIntoView({ block: "start" });
        window.dispatchEvent(new Event("resize"));
      },
      favorite: () => {
        const id = selection.id, f = favorites(), remove = f.includes(id);
        save(city + "-favorites", remove ? f.filter((k) => k !== id) : [id, ...f].slice(0, 150));
        detail.querySelector('[data-action="favorite"]').textContent = remove ? "♡ 收藏" : "♥ 已收藏";
        toast(remove ? "已取消收藏" : "已收藏到「我的」");
      },
      unlock: () => requestLatest(currentSelection),
      allMonths: () => {
        month = "";
        records();
      }
    };
    function clicked(e) {
      const b = e.target.closest("button");
      if (!b || b.closest(".zh-macro")) return;
      const d = b.dataset;
      if (d.tab !== void 0) return go(+d.tab);
      if (d.action) return actions[d.action]?.();
      if (d.home) return openHome(d.home);
      if (d.add) return add(d.add, +d.kind);
      if (d.region) {
        district = d.region;
        cityPage();
        window.scrollTo(0, 0);
        return;
      }
      if (d.sort !== void 0) {
        regionReverse = +d.sort === regionSort ? !regionReverse : false;
        regionSort = +d.sort;
        return cityPage();
      }
      if (d.mode !== void 0) {
        mode = +d.mode;
        limit = 30;
        return browse();
      }
      if (d.board !== void 0) {
        board = +d.board;
        side = 0;
        return browse();
      }
      if (d.side !== void 0) {
        side = +d.side;
        return browse();
      }
      if (d.personal !== void 0) {
        personal = +d.personal;
        return mine();
      }
      if (d.compare !== void 0) {
        compareMode = +d.compare;
        return render();
      }
      if (d.period !== void 0) {
        period = +d.period;
        month = "";
        if (sub === "detail") return drawHome();
        if (tab === 1) return cityPage();
        if (tab === 3) return render();
      }
    }
    function changed(e) {
      const key = e.target.dataset.change, value2 = e.target.value;
      if (!key) return;
      if (key === "city") {
        if (value2 === city) return;
        city = value2;
        district = "全市";
        query = filter = "";
        limit = 30;
        data = cache[city];
        return go(tab);
      }
      if (sub === "detail") {
        if (key === "size") size = value2;
        if (key === "room") room = value2;
        if (key === "order") order = +value2;
        return drawHome();
      }
      if (key === "filter") filter = value2;
      if (key === "period") period = +value2;
      if (key === "top") top = +value2;
      if (key === "sort") sort = +value2;
      limit = 30;
      browse();
    }
    for (const host of [header, page, detail]) {
      host.addEventListener("click", clicked);
      host.addEventListener("change", changed);
    }
    window.Zh = { beginDetail, renderDetail, clearDetail, accountChanged, search, inMarket };
    session = identity();
    hadUnlimited = unmetered(user);
    hadMetered = metered(user);
    $("closeCommunity").onclick = back;
    document.body.classList.add("zh-web");
    header.hidden = false;
    window.addEventListener("popstate", onRoute);
    onRoute();
  }
})();
