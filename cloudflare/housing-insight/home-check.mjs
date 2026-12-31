// The buyer's screening workflow is encoded as a finite set of evidence
// categories. No field accepts an address, user question or free-form prompt.
const slopes=['下行超过百分之十五','下行约百分之五到十五','小幅下行','变化在百分之一以内','小幅上行','上行约百分之五到十五','上行超过百分之十五']
const relative=['本小区较低','两边接近','本小区较高']
const rubric=[
  ['同期全小区单价中位数',...slopes],
  ['仅比较同室数同面积档的各组涨跌中位数',...slopes],
  ['再细分楼层档后的各组涨跌中位数',...slopes],
  ['同类组数量','仅一组','二到四组','五到九组','十组以上'],
  ['本期成交进入同类组的比例','不足四分之一','不足一半','过半','八成以上'],
  ['同类组中单价下降的占比','不到两成','两到五成','五到八成','八成以上'],
  ['典型房型样本','不足五笔','五到十一笔','十几至二十几笔','三十笔以上'],
  ['与同商圈备选相比的典型单价',...relative],
  ['与该备选相比的典型总价',...relative],
  ['与该备选相比的典型面积','本小区较小','两边接近','本小区较大'],
  ['已成交中用时超过三个月的比例','不足一成','一到三成','三到五成','一半以上'],
  ['有挂牌记录中低于挂牌成交的比例','不足三成','三至六成','六至九成','九成以上']
]
export const angles={
  同类走势:'优先指出全小区、同类组、再分楼层的方向是否一致。覆盖不足或只有部分户型入组时限制外推。若方向一致，反证要检查尚未控制的楼栋、朝向或装修。',
  总价反差:'当单价与总价排序相反时，举例说明面积分布可能怎样抵消单价差。重点向经纪人问同样预算在两边实际能买到多大、是否同样有电梯。',
  替代小区:'相似成交仅匹配居室和大致面积，比较总价与单价能否同时支持同一判断。考虑面积分布、楼栋、电梯与装修差异。',
  可比缺口:'同类组很少或覆盖很窄时，指出缺的是哪种成交。解释全小区中位数为什么可能误导某套房，给出补充证据的具体途径。'
}
export const system='你是二手房买方的核价研究员，执行 beijing-home-check 的对照、反证和复看流程。根据历史成交分档，找出足以改变预算判断的主要矛盾。只返回 JSON。strategy 选择一组“分析主题/核查测试”，用最能解释价格差的证据检验初步判断。若出现单价和总价反差，优先总价反差。next 是买方直接问经纪人的一句中文问题，写清需要补哪些成交记录，拿哪个字段作对照，问号结尾。三十至六十个字。不写数字或专名，不重复统计结论。只索取证据，不假定房源现状或预测价格。'
export function describe(check){
  if(!Array.isArray(check)||check.length!==rubric.length)throw Error('invalid')
  const evidence={}
  for(const [i,n] of check.entries()){
    const list=rubric[i]
    if(!Number.isInteger(n)||n<0||n>=list.length)throw Error('invalid')
    if(n)evidence[list[0]]=list[n]
  }
  return evidence
}

// For the single-community report use a restricted choice of falsification
// tests and one question. Claims, assumptions and thresholds are rendered
// from the skill's verified comparisons, never from free-form model prose.
export const probes=['同面积预算','楼栋位置','装修差异','电梯停靠','成交月份','调价记录','撤牌重挂']
export function schema(topics){
  const pairs={
    同类走势:['楼栋位置','装修差异','成交月份','电梯停靠'],
    总价反差:['同面积预算','电梯停靠','装修差异'],
    替代小区:['同面积预算','楼栋位置','电梯停靠','装修差异'],
    可比缺口:['成交月份','楼栋位置','电梯停靠','装修差异'],
    议价率:['调价记录'],
    成交周期:['撤牌重挂']
  }
  const usable=topics.flatMap(topic=>(pairs[topic]||[]).map(probe=>topic+'/'+probe))
  if(!usable.length)throw Error('invalid')
  return {type:'object',properties:{strategy:{type:'string',enum:usable},
    next:{type:'string'}},required:['strategy','next'],additionalProperties:false}
}
