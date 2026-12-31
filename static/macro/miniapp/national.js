// Annual observations are never appended to an incomplete year's cumulative releases.
const market = require('./market');
const { diff } = require('./changes');
const facts = require('./national-data');
const finance = require('./finance');
const breaks = '2025 年起 M1 新增个人活期存款和非银行支付机构客户备付金。余额在口径变化处断开，同比采用可比口径。';
const sales = '按《中国统计年鉴 2026》修订值计算，可能与当年公报初值及可比增速不同。';
const population = '全国年末人口，采用《中国统计年鉴 2026》修订口径。';
const family = '国家统计局《中国统计年鉴 2026》表 22-24。结婚登记以对计，初婚以人数计。';
const percent = '年末该年龄组人口占全国年末人口的比例。';
const rate = '按年鉴修订值，较上年为两个年度的千分率之差。';
const price = (value, area) => value.map((v, i) => Math.round(v * 10000 / area[i]));
const December = (idx) => facts.years.map(y => finance.find(row => row[0] === y+'-12')[idx] / 10000);
function indicators(group) {
  const d=facts;
  const list=[];
  const add=(name,unit,values,ref,notes,bar=false,digits=2,extra={})=>
    list.push({name,unit,values,ref,notes,bar,digits,...extra});
  if(group===0){
    add('新建商品房销售面积','万㎡',d.newArea,'Y19-09','含住宅及非住宅。'+sales,true);
    add('其中住宅销售面积','万㎡',d.homes,'Y19-09','只含新建商品住宅。'+sales,true);
    add('二手房网签面积','万㎡',d.used,'A','仅收录 2023–2025 年全国统计公报的二手房交易网签面积。此前各年缺少同口径数值，留空不计为零。',true,0);
    add('新建商品房销售额','亿元',d.newValue,'Y19-10','含住宅及非住宅。'+sales,true);
    add('其中住宅销售额','亿元',d.homeValue,'Y19-10','只含新建商品住宅。'+sales,true);
    add('新建商品住宅均价','元/㎡',price(d.homeValue,d.homes),'Y19-10','按年鉴表 19-10 住宅销售额除以表 19-9 住宅销售面积计算。城市及房型占比会影响均价，不能等同于单套房涨跌。',false,0);
  }else if(group===1){
    add('住户中长期贷款','万亿元',December(1),'L','年末金融机构人民币住户中长期贷款余额，含住房、经营等用途。');
    add('个人住房贷款余额','万亿元',d.mortgages,'H','年末个人住房贷款余额，按人民银行披露的余额与可比同比展示。范围小于住户中长期贷款。',false,2,{official:d.mortgageRate});
    add('M2 余额','万亿元',December(2),'M','年末广义货币余额。同比取年鉴表 18-2 官方可比增速。',false,2,{official:d.m2Rate});
    add('M1 余额','万亿元',December(3),'M',breaks,false,2,{official:d.m1Rate,breakAt:'2025'});
    add('M2 同比','%',d.m2Rate,'Y18-02','年末广义货币余额的官方可比同比增速。',false,1);
    add('M1 同比','%',d.m1Rate,'Y18-02','按各年公布的可比增速。2025 年起调整 M1 统计范围。',false,1);
    add('M2 − M1 剪刀差','个百分点',d.m2Rate.map((v,i)=>+(v-d.m1Rate[i]).toFixed(1)),'Y18-02','年末 M2 同比增速减去 M1 同比增速。正值表示 M2 增速更高。',false,1);
  }else{
    add('年末总人口','万人',d.people,'Y02-01',population,false,0);
    add('出生人口','万人',d.births,'A','采用各年公报发布值，2020 年取第七次人口普查发布会。部分年份与普查后修订的出生率口径有差异。',true,0,{births:true});
    add('出生率','‰',d.birthRate,'Y02-02',rate);
    add('自然增长率','‰',d.natural,'Y02-02','出生率减死亡率。'+rate);
    add('结婚登记','万对',d.marriages,'Y22-24',family,true);
    add('初婚人数','万人',d.firstMarried,'Y22-24',family,true);
    add('常住人口城镇化率','%',d.urban,'Y02-01','年末城镇人口占全国人口的比例。');
    add('0–14 岁占比','%',d.children,'Y02-04',percent,false,1);
    add('15–64 岁占比','%',d.adults,'Y02-04',percent,false,1);
    add('65 岁及以上占比','%',d.senior,'Y02-04',percent,false,1);
    add('死亡率','‰',d.deathRate,'Y02-02',rate);
  }
  return list;
}
function series(group,index){
  const labels=facts.years.slice(1).map(String);
  const all=indicators(group);
  const r=all[index];
  const rows=all.map((item,i)=>{
    const a=item.values.slice(1), max=Math.max(...a.filter(Number.isFinite));
    const columns=item.bar?a.map(x=>x==null?0:Math.max(3,Math.round(x*50/max))):[];
    const lines=item.bar?[]:market.spark(a,item.breakAt?labels.indexOf(item.breakAt):-1);
    return {index:i,name:item.name,columns,lines,
      latest:market.fmt(a[a.length-1],item.digits)+item.unit};
  });
  const values=r.values.slice(1);
  const first=values.findIndex(Number.isFinite);
  const change=diff(values[values.length-1],values[first],r.unit);
  const refIds=labels.map((year,i)=>values[i]==null?'':r.births&&year==='2020'?'B2020':r.ref.length===1?r.ref+year:r.ref);
  const plot={
    annual:true,national:true,labels,refIds,unit:r.unit,bar:r.bar,digits:r.digits,notes:r.notes,
    delta:['%','‰','个百分点'].includes(r.unit),
    caption:r.breakAt?'2025 年调整口径':labels[first]+'–'+labels[labels.length-1]+' 年 · '+change,
    series:[{name:r.name,data:values,color:'#69e6c4',prior:[r.values[0]],official:r.official?r.official.slice(1):null,
      breakAt:r.breakAt||''}]
  };
  return {rows,plot};
}
module.exports={indicators,series};
