import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';

const bundle = buildSync({
  entryPoints: [fileURLToPath(new URL('../static/explorer/budget.js', import.meta.url))],
  bundle: true, format: 'iife', globalName: 'Budget', write: false,
}).outputFiles[0].text;

function fixture(t) {
  const dom = new JSDOM('<body></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  t.after(() => window.close());
  const { document, localStorage, HTMLDialogElement, Event } = window;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.eval(bundle);
  const q = selector => document.querySelector(selector);
  const button = name => [...document.querySelectorAll('button')].find(el => el.textContent === name);
  const field = name => q(`input[name="${name}"]`);
  const fill = (name, value) => {
    field(name).value = value;
    field(name).dispatchEvent(new Event('input'));
  };
  return { window, localStorage, q, button, field, fill, ...window.Budget };
}

test('mortgage, stress and rent comparison share the mini program assumptions', t => {
  const { openBudget, q, button, fill } = fixture(t);
  openBudget(120);
  fill('years', '10');
  fill('down', '0');
  fill('rate', '0');
  assert.equal(q('.zhb-amount').textContent, '10,000');
  assert.match(q('.zhb-summary').textContent, /买房减租房/);
  button('等额本金').click();
  fill('rate', '3');
  assert.equal(q('.zhb-amount').textContent, '13,000');
  assert.match(q('.zhb-summary').textContent, /14,000 元/);
  fill('years', '1.5');
  assert.ok(button('保存到我的预算').disabled);
  assert.match(q('[role=status]').textContent, /整年/);
  fill('years', '30');
  fill('cash', '0');
  assert.match(q('.zhb-summary').textContent, /购入时资金不足/);
  assert.doesNotMatch(q('.zhb-summary').textContent, /买房减租房/);
});

test('save is explicit, editing updates one budget and deletion requires confirmation', t => {
  const { openBudget, budgetList, localStorage, q, button, field, fill } = fixture(t);
  openBudget(312.5000000001);
  assert.equal(field('price').value, '312.5');
  assert.equal(localStorage.length, 0);
  button('保存到我的预算').click();
  assert.equal(localStorage.length, 1);
  fill('price', '302');
  button('更新方案').click();
  budgetList();
  assert.match(q('[role=status]').textContent, /1 \/ 20/);
  button('打开').click();
  assert.equal(field('price').value, '302');
  budgetList();
  button('删除').click();
  assert.equal(localStorage.length, 1);
  button('确认删除').click();
  assert.equal(localStorage.length, 0);
});

test('private amounts cannot be saved and disappear on zh-clear', t => {
  const { openBudget, window, localStorage, q, button, field } = fixture(t);
  openBudget(123.4567, true);
  assert.equal(field('price').value, '123.4567');
  assert.equal(button('保存到我的预算'), undefined);
  window.dispatchEvent(new window.Event('zh-clear'));
  assert.equal(q('dialog'), null);
  assert.equal(localStorage.length, 0);
  openBudget();
  assert.equal(field('price').value, '400');
});
