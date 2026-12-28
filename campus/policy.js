// Gate simulator. Decisions see only the timestamped readings, rules and allow list.
// Ground truth is consulted separately by review() after the decision.
export const policyNames = {
  first:'首个号码', streak:'连续三帧', vote:'五帧投票', agree:'双模型一致'
}
export const rules = {
  first:'MLP 第一次给出完整号码，就查名单。',
  streak:'MLP 连续三帧给出同一完整号码，才查名单。空帧打断计数。',
  vote:'每采满五帧，就看最近五帧。有同一完整号码出现至少三次，才查名单。空帧也占一票。',
  agree:'同一帧中，MLP 和 OCR 给出同一完整号码，才查名单。两者共用一套定位器。'
}
export const usable = text => /^[\u4e00-\u9fff][A-HJ-NP-Z][A-HJ-NP-Z0-9]{5}$/.test(text||'')
export function decide(m, o, {method='streak', roster, until=23, defer=false}){
  const last=Math.min(m.length-1,Math.max(0,Math.floor(until)))
  for(let i=0;i<=last;i++){
    const t=m[i]
    let picked='',indices=[]
    if(method==='first'&&usable(t)){picked=t;indices=[i]}
    if(method==='streak'&&i>=2&&usable(t)&&m[i-1]===t&&m[i-2]===t){picked=t;indices=[i-2,i-1,i]}
    if(method==='vote'&&i>=4){
      const votes=new Map()
      for(let j=i-4;j<=i;j++)if(usable(m[j])){
        if(!votes.has(m[j]))votes.set(m[j],[])
        votes.get(m[j]).push(j)
      }
      for(const [v,arr] of votes)if(arr.length>=3){picked=v;indices=arr;break}
    }
    if(method==='agree'&&usable(t)&&t===o[i]){picked=t;indices=[i]}
    if(picked){
      const listed=roster.includes(picked)
      return {index:i,indices,picked,action:listed?'pass':defer?'check':'deny',reason:listed?'在名单内':'未在名单内'}
    }
  }
  return {index:last,indices:[],picked:'',action:'check',reason:'到时仍未满足规则'}
}
export const resultName={right:'正确放行',stop:'正确拦截',falsePass:'误放',falseDeny:'误拦',check:'转人工'}
export function review(sample,settings){
  const decision=decide(sample.m,sample.o,settings)
  const registered=settings.roster.includes(sample.p.plate)
  const outcome=decision.action==='check'?'check':decision.action==='pass'?(registered?'right':'falsePass'):(registered?'falseDeny':'stop')
  return {...decision,registered,outcome}
}
export function compare(samples,options){
  return Object.keys(policyNames).map(method=>{
    const rows=samples.map(run=>review(run,{...options,method}))
    const counts=Object.fromEntries(Object.keys(resultName).map(key=>[key,rows.filter(row=>row.outcome===key).length]))
    const mean=rows.reduce((sum,row)=>sum+row.index,0)/(5*rows.length)
    return {method,rows,...counts,mean}
  })
}
// All supported speeds yield integral milliseconds. Round in integers, half up.
export const remaining=(duration,index)=>(Math.round((Math.round(duration*1000)-index*200)/10)/100).toFixed(2)
export function countRun(run,field='m'){
  const rows=run[field],hits=rows.filter(t=>t===run.p.plate).length
  const misses=rows.filter(t=>t&&t!==run.p.plate).length
  const first=rows.findIndex((t,i)=>i>=2&&t===run.p.plate&&rows[i-1]===t&&rows[i-2]===t)
  return {hits,misses,empty:rows.length-hits-misses,first,lead:first<0?null:remaining(run.t,first),length:rows.length}
}
