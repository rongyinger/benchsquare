(function(root){
  'use strict';
  const key='benchsquare-submissions-v1',statuses=['草稿','审核中','已审核','已录用'];
  function owner(r,state={}){if(r.ownerId)return r.ownerId;const team=state.participation?.teams?.find(t=>t.id===r.teamId);const by=r.history?.[0]?.by||r.updatedBy;return by&&by!=='独立演示用户'?by:team?.leader||'rong';}
  const validScore=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
  const currentScoreReview=r=>r?.revision>0?(r.reviews||[]).filter(h=>h.revision===r.revision).at(-1):undefined;
  const hasFinalScore=r=>validScore(currentScoreReview(r)?.score);
  function locked(r){if(r?.competitionId&&hasFinalScore(r))return true;if(!r?.competitionId||r.status==='草稿'||r.status==='需修改')return false;if(r.status==='已审核'){const review=r.reviews?.at(-1);return review?.revision===r.revision?review.to!=='需修改':r.reviewOutcome!=='需补正';}return true;}
  function status(r){if(!r.competitionId)return '草稿';if(hasFinalScore(r)||['已录用','已通过'].includes(r.status))return '已录用';if((r.draftForm&&!locked(r))||r.status==='草稿')return '草稿';if(['已审核','需修改','未通过'].includes(r.status))return '已审核';return '审核中';}
  const form=r=>locked(r)?r.form:r.draftForm||r.form;
  function read(){const s=JSON.parse(localStorage.getItem(key)||'{"version":1,"records":[],"work":null}');if(s.version!==1||!Array.isArray(s.records))throw Error('本地数据格式无法读取，请先保留原始数据。');return root.DataMocks?root.DataMocks.upgrade(s):s;}
  function list(store,user,state){return store.records.filter(r=>owner(r,state)===user);}
  function filter(records,{search='',competition='',stage='',submissionFormat='',sort='updated'}={},competitions=[]){
    const q=search.trim().toLowerCase();return records.filter(r=>(!competition||(competition==='unbound'?!r.competitionId:r.competitionId===competition))&&(!stage||status(r)===stage)&&(!submissionFormat||(form(r).submissionFormat||'question')===submissionFormat)&&(!q||[form(r).name,form(r).domain,form(r).description,competitions.find(c=>c.id===r.competitionId)?.title].some(s=>String(s||'').toLowerCase().includes(q)))).sort((a,b)=>sort==='name'?String(form(a).name).localeCompare(String(form(b).name),'zh-CN'):String(sort==='created'?b.createdAt||b.history?.[0]?.at||b.updatedAt:b.updatedAt).localeCompare(String(sort==='created'?a.createdAt||a.history?.[0]?.at||a.updatedAt:a.updatedAt)));
  }
  function drafts(records,cid){return records.filter(r=>status(r)==='草稿'&&(!r.competitionId||r.competitionId===cid));}
  function result(r){const s=status(r);if(!r.competitionId)return '未关联比赛 · 关联后可提交';if(s==='草稿')return r.revision?'修改草稿 · 原提交与审核记录保留':'尚未提交';if(s==='审核中')return r.status==='终检中'?'初审通过 · 终检中':'已提交，审核中';if(s==='已录用')return '已录用';return r.reviewOutcome||({'已通过':'已录用','需修改':'需补正','未通过':'审核不通过'})[r.status]||'审核结果待确认';}
  const label=r=>(typeof r==='string'?r:status(r))==='已审核'?'审核结果':(typeof r==='string'?r:status(r));

  function reviewInfo(r){
    const current=(r.reviews||[]).filter(h=>h.revision===r.revision).at(-1);
    const legacy=!(r.reviews||[]).length&&r.competitionId&&['已审核','需修改','未通过','已通过','已录用'].includes(r.status);
    const correction=!!r.competitionId&&!locked(r)&&(current?.to==='需修改'||(!current&&legacy&&(r.status==='需修改'||r.reviewOutcome==='需补正')));
    const passed=!!r.competitionId&&(hasFinalScore(r)|| (current?['已审核','已通过','已录用'].includes(current.to):legacy&&!correction&&(r.reviewOutcome?.startsWith('审核通过')||['已通过','已录用'].includes(r.status))));
    const rejected=!hasFinalScore(r)&&(current?.to==='未通过'||legacy&&(r.status==='未通过'||r.reviewOutcome==='审核不通过'));
    return {current,correction,passed,rejected,score:passed&&validScore(current?.score)?current.score:null,note:current?.note||(legacy?r.reviewNote||'':''),outcome:correction?'需补正':result(r)};
  }
  function timeline(r){
    const versions=new Map();
    for(const h of r.history||[])if(Number.isInteger(h.revision)&&h.revision>0)versions.set(h.revision,{...h});
    if(r.revision&&!versions.has(r.revision))versions.set(r.revision,{revision:r.revision,number:r.number,form:r.form,at:r.submittedAt||r.createdAt,by:r.ownerId});
    return [...versions.values()].sort((a,b)=>b.revision-a.revision).map(h=>({...h,current:h.revision===r.revision,reviews:(r.reviews||[]).filter(review=>review.revision===h.revision).sort((a,b)=>String(a.at).localeCompare(String(b.at)))}));
  }
  const reviewLabel=r=>'已审核 · '+reviewInfo(r).outcome.split(' · ')[0];
  const api={key,statuses,owner,status,label,reviewInfo,reviewLabel,validScore,hasFinalScore,currentScoreReview,locked,form,read,list,filter,drafts,result,timeline};if(typeof module!=='undefined')module.exports=api;else root.DataItems=api;
})(typeof window==='undefined'?globalThis:window);
