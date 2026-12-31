'use strict';

function isNumber(value) {
  return typeof value === 'number' && isFinite(value);
}

function monthlyPayment(loan, monthlyRate, months, mode) {
  if (mode === 'principal') {
    return loan / months + loan * monthlyRate;
  }
  if (monthlyRate === 0) {
    return loan / months;
  }
  return (loan * monthlyRate) / -Math.expm1(-months * Math.log1p(monthlyRate));
}

function mortgage(options) {
  if (!options || typeof options !== 'object') {
    throw new RangeError('Invalid options');
  }
  var price = options.price;
  var down = options.down;
  var rate = options.rate;
  var years = options.years;
  var income = options.income;
  var mode = options.mode;

  if (
    !isNumber(price) ||
    price <= 0 ||
    !isNumber(down) ||
    down < 0 ||
    down > 100 ||
    !isNumber(rate) ||
    rate < 0 ||
    !isNumber(years) ||
    years <= 0 ||
    Math.floor(years) !== years ||
    !isNumber(income) ||
    income <= 0 ||
    (mode !== 'equal' && mode !== 'principal')
  ) {
    throw new RangeError('Invalid input');
  }

  var total = price * 10000;
  var months = years * 12;
  if (!isFinite(total) || !isFinite(months)) {
    throw new RangeError('Input out of range');
  }

  var cash = (total * down) / 100;
  var loan = total - cash;
  var monthlyRate = rate / 1200;
  var first = loan === 0 ? 0 : monthlyPayment(loan, monthlyRate, months, mode);
  var last = first;
  var interest = 0;

  if (mode === 'principal') {
    last = loan === 0 ? 0 : (loan / months) * (1 + monthlyRate);
    interest = (loan * monthlyRate * (months + 1)) / 2;
  } else if (monthlyRate !== 0) {
    interest = first * months - loan;
  }

  var stress = loan === 0 ? 0 : monthlyPayment(loan, (rate + 1) / 1200, months, mode);

  return {
    cash: cash,
    loan: loan,
    first: first,
    last: last,
    interest: interest,
    ratio: (first / income) * 100,
    stress: stress,
  };
}

module.exports = mortgage;
