import {examples} from './samples.js'
import {countRun} from './policy.js'
import {plate,shot,stations,climate} from './evidence.js'
export const sites=['E','F','G']
export const pairs=[
  {id:'overall',name:'晴天和雨夜',w:['day','wet'],ask:'晴天的第一名，<em>雨夜还领先吗？</em>'},
  {id:'day',name:'白天，有没有雨',w:['day','rain'],ask:'同在白天，<em>下雨后谁变了？</em>'},
  {id:'night',name:'夜晚，有没有雨',w:['night','wet'],ask:'同在夜里，<em>多一场雨有什么影响？</em>'},
  {id:'dry',name:'不下雨，白天和夜晚',w:['day','night'],ask:'没有雨，<em>天黑后还读得清吗？</em>'},
  {id:'rain',name:'都下雨，白天和夜晚',w:['rain','wet'],ask:'同样下雨，<em>白天和夜里差多少？</em>'}
]
export const ids=Array.from({length:8},(_,i)=>i?'gym'+i:'')
export const gymKey=(i,id,w)=>ids[i]+id+w
export const gymPlate=i=>examples[gymKey(i,'E','day')].p.plate
export const gymCounts=(i,w,method)=>sites.map(id=>countRun(examples[gymKey(i,id,w)],method).hits)
export const highest=counts=>counts.flatMap((n,i)=>n===Math.max(...counts)?['ABC'[i]]:[])
export function numbers(weather,method){
  const rows=ids.map((_,i)=>gymCounts(i,weather,method))
  const sum=sites.map((_,col)=>rows.reduce((prev,row)=>prev+row[col],0))
  const rank=rows.map(highest)
  const solo=sites.map((_,col)=>rank.filter(top=>top.length===1&&top[0]==='ABC'[col]).length)
  return {rows,sum,rank,solo,ties:rank.filter(names=>names.length>1).length}
}
export function gymStudy(i,w,method,pair){
  const {rows,sum,rank,solo,ties}=numbers(w,method)
  const effect=(a,b)=>{
    const before=numbers(a,method).sum[2],after=numbers(b,method).sum[2]
    const diff=after-before
    return `<span>${climate[a]} ${before} → ${climate[b]} ${after}</span><b>${diff===0?'持平':(diff>0?'多':'少')+'读对 '+Math.abs(diff)+' 帧'}</b>`
  }
  const [first,second]=pair.w.map(wx=>numbers(wx,method).sum)
  const trend=col=>{
    const change=second[col]-first[col]
    return `<small class="gymDelta">${climate[pair.w[0]]} ${first[col]} → ${climate[pair.w[1]]} ${second[col]}<b>${change>0?'+':''}${change} 帧</b></small>`
  }
  const report=solo.map((count,col)=>count?('ABC'[col]+' 单独领先 '+count+' 次'):'').filter(Boolean)
  if(ties)report.push('并列 '+ties+' 次')
  const allBest=highest(sum)
  const totalNote=allBest.join('、')+(allBest.length>1?' 并列':'')+'第一'
  const note=method==='m'&&w==='wet'?'A 和 B 各有四块车牌读对的帧数更多，但把八次通行合在一起，A 总共多读对了 5 帧。选哪个机位，也取决于你用什么标准比较。':
    '每块车牌分开看，'+report.join('，')+'。把八次通行的读对帧数相加，'+totalNote+'。'
  return `<section class="jGymCheck">
    <div class="jRow jBetween"><h2>换七块车牌，再看一次</h2><span>${climate[w]}　/　${method==='m'?'MLP':'OCR'}</span></div>
    <p>${note}</p>
    <div class="jAggregate">${sum.map((total,col)=>`<div class="${allBest.includes('ABC'[col])?'highest':''}"><span>${'ABC'[col]} · ${stations[sites[col]]}</span><strong>${total} <small>/ 320 帧</small></strong><i><em style="width:${100*total/320}%"></em></i>${trend(col)}</div>`).join('')}</div>
    <div class="jRain">
      <div><h3>C 机位，下雨就更难读吗？</h3><p>同一组 8 块车牌，打开雨景后，白天和夜里的变化方向相反。点一组查看取景。</p></div>
      <button data-paired="day" aria-pressed="${pair.id==='day'}">${effect('day','rain')}</button>
      <button data-paired="night" aria-pressed="${pair.id==='night'}">${effect('night','wet')}</button>
    </div>
    <div class="jTableBox"><table>
      <thead><tr><th scope="col">虚拟车牌</th><th scope="col">A</th><th scope="col">B</th><th scope="col">C</th><th scope="col">最高</th></tr></thead>
      <tbody>${rows.map((counts,j)=>`<tr ${i===j?'class="chosen"':''}><th scope="row"><button data-gym-plate="${j}" aria-pressed="${i===j}" aria-label="查看 ${plate(gymPlate(j))} 的取景">${plate(gymPlate(j))} ↗</button></th>${counts.map((n,col)=>`<td class="${rank[j].includes('ABC'[col])?'good':''}">${n}</td>`).join('')}<td>${rank[j].join(' / ')}</td></tr>`).join('')}</tbody>
      </table></div>
    <p class="jSmall">点击车牌切换取景。每个数字是 40 帧中完整读对的帧数。每处机位、每种天气各跑 8 趟，保持车型和速度不变，只换车牌字符。8 块虚拟车牌不能代表真实车辆分布。</p>
  </section>`
}
export function gymShot(i,col,w){
  const pctX=col*100/3,pctY=['day','wet','rain','night'].indexOf(w)*25
  return `<img alt="${stations[sites[col]]}的${climate[w]}取景，虚拟车牌 ${plate(gymPlate(i))}" class="jSheet" src="${shot(ids[i]+'.webp')}" width="1536" height="1152" style="transform:translate(-${pctX}%,-${pctY}%)">`
}
