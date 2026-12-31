const mortgage = require('./mortgage');
const fields = [
  ['price', '房屋总价', '万元', 400, 0.01, 1000000],
  ['down', '首付比例', '%', 30, 0, 100],
  ['years', '贷款期限', '年', 30, 1, 40],
  ['rate', '贷款年利率', '%', 3, 0, 30],
  ['income', '家庭月收入', '元', 30000, 1, 1e8],
  ['cash', '现有资金', '万元', 150, 0, 1e7],
  ['fees', '购入费用', '万元', 5, 0, 1e6],
  ['debt', '其他月供', '元', 0, 0, 1e8],
  ['spend', '每月生活支出', '元', 8000, 0, 1e8],
  ['maintenance', '每月持有费用', '元', 400, 0, 1e7],
  ['rent', '可比月租', '元', 6500, 0, 1e7],
  ['period', '比较年限', '年', 5, 1, 40],
  ['interest', '现金年收益', '%', 2, 0, 30],
  ['appreciate', '房价年变化', '%', 0, -50, 50],
  ['raise', '租金年变化', '%', 0, -50, 50],
  ['saleFee', '卖出费用率', '%', 2, 0, 100],
].map(([key, label, unit, value, min, max]) => ({ key, label, unit, value, min, max }));
function calc(form) {
  const x = { mode: form.mode };
  for (const f of fields) {
    const raw = String(form[f.key]);
    const v = Number(raw);
    if (
      !/^-?\d+(\.\d{0,4})?$/.test(raw) ||
      v < f.min ||
      v > f.max ||
      (f.unit === '年' && !Number.isInteger(v))
    )
      throw new Error(
        f.label + '需在 ' + f.min + ' 至 ' + f.max + ' 之间' + (f.unit === '年' ? '，按整年填写' : ''),
      );
    x[f.key] = v;
  }
  const m = mortgage(x);
  let owner = x.cash * 10000 - m.cash - x.fees * 10000,
    tenant = x.cash * 10000;
  const buffer = owner;
  let balance = m.loan;
  let shortage = owner < 0 ? '购入时资金不足' : '';
  const flow = x.income - x.spend - x.debt;
  for (let t = 0; t < x.period * 12; t++) {
    const charge = (balance * x.rate) / 1200;
    const pay = t >= x.years * 12 ? 0 : x.mode === 'equal' ? m.first : m.loan / (x.years * 12) + charge;
    balance = t + 1 >= x.years * 12 ? 0 : Math.max(0, balance + charge - pay);
    owner += (Math.max(0, owner) * x.interest) / 1200 + flow - pay - x.maintenance;
    tenant +=
      (Math.max(0, tenant) * x.interest) / 1200 +
      flow -
      x.rent * Math.pow(1 + x.raise / 100, Math.floor(t / 12));
    if (!shortage && (owner < 0 || tenant < 0))
      shortage = '第 ' + (t + 1) + ' 个月' + (owner < 0 ? '买房' : '租房') + '现金不足';
  }
  const equity =
    x.price * 10000 * Math.pow(1 + x.appreciate / 100, x.period) * (1 - x.saleFee / 100) - balance;
  return Object.assign({}, m, {
    buffer,
    remaining: flow - m.first - x.maintenance,
    shortage,
    owner: owner + equity,
    tenant,
    difference: owner + equity - tenant,
  });
}
module.exports = { fields, calc };
