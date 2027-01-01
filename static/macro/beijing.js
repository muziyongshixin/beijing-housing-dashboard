// Higher-frequency releases live outside the complete-year series.
const annual = require('./miniapp/annual');
const { housing, marriages } = require('./beijing-releases.json');
const year = Number(housing.at(-1).period.slice(0,4));
const byPeriod = new Map(housing.map(row => [row.period,row]));
const month = p => Number(p.slice(-2));
const key = (y,m) => y+'-'+String(m).padStart(2,'0');

function housingPlots(single) {
  // The first bulletin covers Jan-Feb together. Never infer January or
  // February, or difference across a gap or a change in calendar year.
  const current = housing.filter(r => r.period.startsWith(year+'-') && (!single || month(r.period)>=3));
  const periods = current.map(r => month(r.period));
  const report = (y,m) => byPeriod.get(key(y,m));
  const ref = (y,m) => ['北京市统计局', y+' 年 1–'+m+' 月房地产开发和销售情况',report(y,m).url];
  const sources = periods.map(m => [year,year-1].flatMap(y =>
    single ? [ref(y,m),ref(y,m-1)] : [ref(y,m)]));
  return annual.rows.filter(r => r.group===2).map(({name,unit},i) => {
    const values = y => periods.map(m => {
      const v = report(y,m)?.area[i];
      if (!single) return v;
      const prior = report(y,m-1)?.area[i];
      return v==null || prior==null ? null : Math.round((v-prior)*10000)/10000;
    });
    const previous = values(year-1);
    return {
      beijingHousing:true, cumulative:!single, unit, digits:1, bar:true,
      labels:current.map(r => r.period),
      tickLabels:periods.map(m => (single?'':'1–')+m+'月'),
      stamps:periods.map(m => year+' 年 '+(single?'':'1–')+m+' 月'),
      series:[
        {name, data:values(year), color:'#69e6c4', yearBase:previous,
          official:single?null:current.map(r => r.yoy[i])},
        {name:'上年同期', data:previous, color:'#ffc181'},
      ],
      sources, ref:'房地产开发和销售情况',
      caption:single?'单月 · 相邻累计值之差':'年内累计 · 同期对比',
      notes:(single
        ? '1–2 月合并发布，单月从 3 月起。单月面积用相邻两期累计值相减，可能包含修订。同比按两年同月差值复算。'
        : '每个点为当年 1 月至所选月的累计面积。同比取统计局公布值。')+
        (i===2?'仅含新建商品住宅，不含二手房。':'仅统计房地产开发企业的住宅面积。'),
    };
  });
}

module.exports = { ...annual, housingPlots, marriages, year, hasSingle:month(housing.at(-1).period)>2 };
