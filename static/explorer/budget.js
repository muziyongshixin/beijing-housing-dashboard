import { fields, calc } from './plan.js';

const storageKey = 'zhihui.housing.budgets.v1';
const modes = { equal: '等额本息', principal: '等额本金' };
const fmt = (value, digits = 0) => value.toLocaleString('zh-CN', { maximumFractionDigits: digits });
const wan = value => fmt(value / 10000, 2);
const defaults = () => Object.fromEntries(fields.map(f => [f.key, String(f.value)]));

const css = `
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

let active;

function dismiss(dialog) {
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
  dialog.remove();
  if (active === dialog) active = null;
}

function panel(title, hint, list = false) {
  if (active) dismiss(active);
  if (!document.getElementById('zhb-styles')) {
    const style = document.createElement('style');
    style.id = 'zhb-styles';
    style.textContent = css;
    document.head.append(style);
  }
  const dialog = document.createElement('dialog');
  dialog.className = list ? 'zhb zhb-list' : 'zhb';
  dialog.setAttribute('aria-labelledby', 'zhb-title');
  dialog.innerHTML = `<div class="zhb-bar"><div><h2 id="zhb-title">${title}</h2><small>${hint}</small></div>
    <button class="zhb-close" aria-label="关闭">×</button></div>
    <div class="zhb-body"></div><div class="zhb-actions"><small role="status"></small></div>`;
  dialog.querySelector('.zhb-close').onclick = () => dismiss(dialog);
  dialog.onclose = () => dismiss(dialog);
  document.body.append(dialog);
  active = dialog;
  const note = dialog.querySelector('[role=status]');
  const status = (text, kind = '') => {
    note.textContent = text;
    note.dataset.kind = kind;
  };
  return { dialog, body: dialog.querySelector('.zhb-body'), actions: dialog.querySelector('.zhb-actions'), status };
}

window.addEventListener('zh-clear', () => { if (active) dismiss(active); });
window.addEventListener('pagehide', () => { if (active) dismiss(active); });

function readPlans() {
  const plans = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (!Array.isArray(plans)) throw Error('invalid plans');
  for (const p of plans) {
    if (typeof p.id !== 'string' || !['equal', 'principal'].includes(p.form.mode)) throw Error('invalid plan');
    calc(p.form);
  }
  return plans;
}

function writePlans(plans) {
  if (plans.length) localStorage.setItem(storageKey, JSON.stringify(plans));
  else localStorage.removeItem(storageKey);
}

function button(parent, text, className, onClick) {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = text;
  node.onclick = onClick;
  parent.append(node);
  return node;
}

const renderField = f => `<label class="zhb-field"><span>${f.label}</span>
  <input autocomplete="off" spellcheck="false" name="${f.key}" aria-label="${f.label}" maxlength="14"
    inputmode="${f.min < 0 ? 'text' : f.unit === '年' ? 'numeric' : 'decimal'}"><span>${f.unit}</span></label>`;

function display(bill, summary, m, years) {
  bill.innerHTML = `<div class="zhb-row">首月还款 · 元<b>占收入 ${fmt(m.ratio, 1)}%</b></div>
    <div class="zhb-amount">${fmt(m.first)}</div>
    <div class="zhb-gauge" aria-hidden="true"><i style="width:${Math.min(m.ratio, 100)}%"></i></div>
    <div class="zhb-row"><span>首付 ${wan(m.cash)} 万</span><span>贷款 ${wan(m.loan)} 万</span></div>
    <div class="zhb-row"><span>末月 ${fmt(m.last)} 元</span><span>总利息 ${wan(m.interest)} 万</span></div>`;
  const pair = (label, amount, suffix, negative) =>
    `<div class="zhb-row"><span>${label}</span><b class="${negative ? 'zhb-negative' : ''}">${amount} ${suffix}</b></div>`;
  summary.innerHTML = `<h3>现金流压力</h3>
    ${pair('年利率增加 1 个百分点后首月', fmt(m.stress), '元')}
    ${pair('购入后现金', wan(m.buffer), '万', m.buffer < 0)}
    ${pair('首月收支结余', fmt(m.remaining), '元', m.remaining < 0)}
    <small>计入其他月供、每月生活支出和持有费用。</small>
    <h3>${years} 年后净资产</h3>
    ${m.shortage ? `<p class="zhb-warn">${m.shortage}，暂不比较净资产。</p>` :
      pair('买房后出售', wan(m.owner), '万') + pair('持续租房', wan(m.tenant), '万') +
      `<div class="zhb-row">买房减租房<strong>${wan(m.difference)} 万</strong></div>`}
    <small>结余按月计息，房价和租金按年变化。出售时扣除费用和未还本金，税费可计入购入和卖出费用。</small>`;
}

export function openBudget(price, privatePrice = false) {
  const form = { ...defaults(), mode: 'equal' };
  const amount = Number(price);
  if (Number.isFinite(amount) && amount > 0) form.price = String(Math.round(amount * 10000) / 10000);
  editor(form, privatePrice);
}

function editor(form, privatePrice, id) {
  const { dialog, body, actions, status } = panel('购房试算', '参数为假设值，可按实际情况修改。');
  body.innerHTML = `<div class="zhb-grid">
    <div class="zhb-card zhb-params">
      <div class="zhb-mode" role="group" aria-label="还款方式"></div>
      ${fields.slice(0, 5).map(renderField).join('')}
      <details><summary>现金流与租买参数</summary>${fields.slice(5).map(renderField).join('')}</details>
      <small class="zhb-hint">比较期从购入当月开始，最长 40 年。利率和收益率均按年填写。</small>
    </div>
    <div class="zhb-result"><div class="zhb-bill"></div><div class="zhb-card zhb-summary"></div></div>
  </div>`;
  const inputs = [...body.querySelectorAll('input')];
  const bill = body.querySelector('.zhb-bill');
  const summary = body.querySelector('.zhb-summary');
  const modeGroup = body.querySelector('.zhb-mode');
  const modeButtons = Object.keys(modes).map(key =>
    [key, button(modeGroup, modes[key], '', () => { form.mode = key; refresh(); })]);
  const save = privatePrice ? null : button(actions, id ? '更新方案' : '保存到我的预算', 'zhb-go', () => {
    if (!refresh()) return;
    try {
      const plans = readPlans().filter(p => p.id !== id);
      if (plans.length >= 20) return status('最多可保存 20 份，请先删除旧方案。', 'error');
      const next = id || String(Date.now());
      writePlans([{ id: next, form }, ...plans]);
      id = next;
      save.textContent = '更新方案';
      status('已保存到本机，可在「我的」查看。', 'ok');
    } catch {
      status('无法保存，请检查浏览器的本地存储权限。', 'error');
    }
  });

  function refresh() {
    for (const [key, btn] of modeButtons) btn.setAttribute('aria-pressed', String(key === form.mode));
    for (const input of inputs) input.removeAttribute('aria-invalid');
    try {
      display(bill, summary, calc(form), Number(form.period));
      summary.hidden = false;
      if (save) save.disabled = false;
      status(privatePrice ? '本次试算仅临时查看，关闭后清空。' : '方案仅保存在当前浏览器。');
      return true;
    } catch (e) {
      if (save) save.disabled = true;
      const field = fields.find(f => e.message.startsWith(f.label));
      if (field) body.querySelector(`[name="${field.key}"]`).setAttribute('aria-invalid', 'true');
      bill.textContent = '填写有效参数后显示试算结果';
      summary.replaceChildren();
      summary.hidden = true;
      status(e.message, 'error');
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

export function budgetList() {
  const { dialog, body, actions, status } = panel('我的预算', '打开方案可继续调整参数。', true);
  button(actions, '新建方案', 'zhb-go', () => openBudget());
  try {
    const plans = readPlans();
    status(`仅本机保存 · ${plans.length} / 20`);
    if (!plans.length) body.innerHTML = '<p class="zhb-empty">还没有保存的预算方案</p>';
    for (const { id, form } of plans) {
      const card = document.createElement('div');
      card.className = 'zhb-card';
      const text = document.createElement('div');
      const title = document.createElement('b');
      title.textContent = `${fmt(Number(form.price), 4)} 万 · 首月 ${fmt(calc(form).first)} 元`;
      const subtitle = document.createElement('small');
      subtitle.textContent = `${modes[form.mode]} · ${form.years} 年 · 年利率 ${form.rate}%`;
      text.append(title, subtitle);
      const controls = document.createElement('div');
      controls.className = 'zhb-row';
      button(controls, '打开', '', () => editor(form, false, id));
      const remove = button(controls, '删除', 'zhb-delete', () => {
        if (remove.textContent === '删除') {
          remove.textContent = '确认删除';
          return;
        }
        try {
          writePlans(readPlans().filter(item => item.id !== id));
          budgetList();
        } catch {
          status('无法删除，请检查浏览器的本地存储权限。', 'error');
        }
      });
      remove.onblur = () => { remove.textContent = '删除'; };
      card.append(text, controls);
      body.append(card);
    }
  } catch {
    body.textContent = '读取方案失败，请检查浏览器的本地存储。';
  }
  dialog.showModal();
}
