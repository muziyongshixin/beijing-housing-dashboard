// Beijing Statistical Yearbook 2026. Years refer to observations, not publication date.
const { fmt, spark } = require('./market');
const table = (code) => 'https://nj.tjj.beijing.gov.cn/nj/main/2026-tjnj/zk/e/html/C' + code + '.jpg';
const building = [
  'https://tjj.beijing.gov.cn/zxfbu/202002/t20200216_1634962.html',
  'https://tjj.beijing.gov.cn/zxfbu/202002/t20200216_1633993.html',
  'https://tjj.beijing.gov.cn/tjsj_31433/sjjd_31444/202002/t20200216_1639813.html',
  'https://tjj.beijing.gov.cn/zxfbu/202002/t20200216_1633123.html',
  'https://tjj.beijing.gov.cn/tjsj_31433/sjjd_31444/202101/t20210120_2227621.html',
  'https://tjj.beijing.gov.cn/tjsj_31433/sjjd_31444/202201/t20220119_2594966.html',
  'https://tjj.beijing.gov.cn/zxfbu/202301/t20230119_2904923.html',
  'https://tjj.beijing.gov.cn/tjsj_31433/sjjd_31444/202401/t20240119_3539840.html',
  'https://tjj.beijing.gov.cn/tjsj_31433/sjjd_31444/202501/t20250121_3994279.html',
  'https://tjj.beijing.gov.cn/zxfbu/202601/t20260121_4451749.html',
];
const family = [
  'https://tjj.beijing.gov.cn/tjsj_31433/sjjd_31444/202105/t20210519_2392526.html',
  'https://tjj.beijing.gov.cn/tjsj_31433/tjgb_31445/rpgb_31449/202606/t20260630_4738621.html',
];
const base = 2188.3; // 2015, needed for the 2016 change
const pop = [2195.4, 2194.4, 2191.7, 2190.1, 2189, 2188.6, 2184.3, 2185.8, 2183.2, 2180];
const birth = [9.23, 8.97, 8.13, 7.98, 6.98, 6.35, 5.67, 5.63, 6.09, 5.55];
const death = [5.16, 5.24, 5.5, 5.4, 4.59, 5.39, 5.72, 6.13, 6.08, 6.28];
const net = [4.07, 3.73, 2.63, 2.58, 2.39, 0.96, -0.05, -0.5, 0.01, -0.73];
const delta = pop.map((x, i) => +(x - (i ? pop[i - 1] : base)).toFixed(1));
const migration = pop.map((x, i) => +(delta[i] - (net[i] * (x + (i ? pop[i - 1] : base))) / 2000).toFixed(2));
const age = (values) => values.map((v, i) => (v * 100) / pop[i]);
const years = pop.map((_, i) => String(i + 2016));
const groups = ['人口变化', '家庭与年龄', '住宅供需'];
const rows = [];
function add(group, name, unit, values, source, note, bar = false, digits = 2) {
  const index = rows.length;
  const data =
    values.length === 2 ? Array(4).fill(null).concat(values[0], Array(4).fill(null), values[1]) : values;
  const isSparse = values.length === 2;
  const links = Array.isArray(source) ? source : [table(source)];
  const ref = Array.isArray(source)
    ? isSparse
      ? '人口普查与抽样调查'
      : '北京市房地产市场运行情况'
    : '北京统计年鉴 2026 · 表 ' + source.replace(/^0/, '').replace('-0', '-');
  const last = values[values.length - 1];
  rows.push({
    index,
    group,
    name,
    unit,
    values: data,
    bar,
    digits,
    links,
    ref,
    note,
    isSparse,
    latest: fmt(last, digits) + unit,
    lines: isSparse ? [] : spark(data),
    columns: bar
      ? data.map((v) => (v == null ? 0 : Math.max(3, Math.round((v * 50) / Math.max(...values)))))
      : [],
  });
}
add(0, '常住人口', '万人', pop, '03-02', '按年末常住人口统计，历史数据采用年鉴修订值。', false, 1);
add(0, '常住人口增量', '万人', delta, '03-02', '本年末与上年末的常住人口之差，负数表示减少。', false, 1);
add(0, '出生率', '‰', birth, '03-02', '常住人口出生率，单位为千分之一。');
add(0, '死亡率', '‰', death, '03-02', '常住人口死亡率，单位为千分之一。');
add(0, '自然增长率', '‰', net, '03-02', '出生率减死亡率，负值表示死亡人数超过出生人数。');
add(
  0,
  '迁移及统计调整残差',
  '万人',
  migration,
  '03-02',
  '估算值。常住人口增量减去自然增长人数，后者按相邻两年末人口均值估算。包含统计调整，无法单独识别净迁入人数。',
);
add(
  1,
  '结婚登记',
  '对',
  [166207, 151454, 137818, 128959, 113790, 103360, 91300, 137335, 114501, 154339],
  '21-09',
  '北京市民政局全年登记结婚对数，单位为对。',
  true,
  0,
);
const explain =
  '2020 年为第七次人口普查，2025 年为全国 1% 人口抽样调查推算。均为 11 月 1 日时点的家庭户，不含集体户。只画已核实的两个观测点。';
add(1, '家庭户', '万户', [823.1, 853], family, explain, true, 1);
add(1, '家庭户户均人口', '人/户', [2.31, 2.23], family, explain, true);
const ageNote = '按年鉴的年末年龄组人数除以年末常住人口计算，与 11 月 1 日的抽样时点可能有差异。';
add(
  1,
  '0–14 岁占比',
  '%',
  age([243.8, 249.1, 252, 253.4, 259.1, 264.7, 264, 262.5, 261.2, 259.3]),
  '03-03',
  ageNote,
);
add(
  1,
  '15–59 岁占比',
  '%',
  age([1572.8, 1550.7, 1532.1, 1518.4, 1500, 1482.3, 1455.2, 1428.5, 1408, 1391.9]),
  '03-03',
  ageNote,
);
add(
  1,
  '60 岁及以上占比',
  '%',
  age([378.8, 394.6, 407.6, 418.3, 429.9, 441.6, 465.1, 494.8, 514, 528.8]),
  '03-03',
  ageNote,
);
add(
  1,
  '65 岁及以上占比',
  '%',
  age([252.6, 264.7, 273, 280.4, 291.2, 311.6, 330.1, 346.9, 359.6, 372.7]),
  '03-03',
  ageNote + '已计入 60 岁及以上。',
);
add(
  2,
  '住宅新开工面积',
  '万㎡',
  [1209.3, 1226.7, 1233.6, 1003.7, 1716.4, 1025.9, 978.4, 715.1, 762.3, 727.8],
  building,
  '各年北京市房地产市场运行情况中，房地产开发企业新开工的住宅面积。',
  true,
  1,
);
add(
  2,
  '住宅竣工面积',
  '万㎡',
  [1275.2, 604, 731.2, 583.2, 728.5, 981.1, 1096.2, 1164.9, 912.8, 746.7],
  '09-06',
  '按年度计的房地产开发企业住宅竣工面积。',
  true,
  1,
);
add(
  2,
  '新建商品住宅销售面积',
  '万㎡',
  [993.5, 612.8, 526.8, 789, 733.6, 877.1, 741.9, 818.3, 785.7, 724],
  '09-06',
  '新建商品房销售中的住宅面积，包含定向安置房，不含二手房。',
  true,
  1,
);
function plot(index) {
  const r = rows[index];
  return {
    annual: true,
    labels: years,
    unit: r.unit,
    series: [{ name: r.name, data: r.values, color: '#69e6c4' }],
    bar: r.bar,
    digits: r.digits,
    caption: r.isSparse ? '普查及抽样 · 仅两期' : years[0] + '–' + years.at(-1) + ' 年',
    notes: r.note,
    ref: r.ref,
    source: r.links,
    isSparse: r.isSparse,
  };
}
module.exports = { groups, rows, plot };
