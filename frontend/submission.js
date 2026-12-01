(() => {
  'use strict';
  const M=SubmissionModel, E=M.escape, $=s=>document.querySelector(s), clone=o=>JSON.parse(JSON.stringify(o));
  const W=WorkbenchModel, params=new URLSearchParams(location.search),dashboard=params.get('dashboard')==='1';
  let cid=params.get('competition')||'',tid=params.get('team')||'',scoped=!!(cid||tid);
  if(dashboard)tid=W.context(W.read(),cid,null,DEMO_COMPETITIONS).team?.id||'';
  const embedded=params.get('embed')==='1'&&window.parent!==window;
  if(embedded)document.body.classList.add('submission-embedded');
  const teamWorkspaceKey=scoped?cid+':'+tid:null;
  const context=()=>W.context(W.read(),cid,tid,DEMO_COMPETITIONS);
  const submissionBlock=()=>cid?W.submissionBlock(context()):'';
  const submissionBlockNotice=()=>{const reason=submissionBlock();return reason?`<p class="warning" id="submission-block">${E(reason)} 你仍可保存草稿。</p>`:'';};
  const actor=dashboard||scoped?context().user:null;
  const workspaceKey=dashboard?'dashboard:'+actor+':'+(params.get('item')||params.get('fresh')||'new'):scoped?teamWorkspaceKey+':'+actor:null;
  const issue=(submit=false,targetId)=>{const target=store.records.find(r=>r.id===(targetId||editingId));if(DataItems.locked(target))return '当前数据已锁定，仅可查看详情、下载附件和查看历史记录；只有草稿或退回补正的数据可编辑。';if(dashboard){if(context().user!==actor||sessionStorage.getItem('expert-demo-out')==='yes')return '演示身份已变化，请重新进入。';if(!submit)return '';if(!cid)return '请先选择要提交的比赛。';return W.permission(context(),W.read().participation?.workbenchClock?.[cid],true,target);}if(!scoped)return '';if(!cid||!tid)return '比赛或团队信息不完整，请从比赛详情重新进入。';const x=context();if(x.user!==actor)return '演示身份已变化，请返回比赛详情重新进入。';return W.permission(x,W.read().participation?.workbenchClock?.[cid],submit,store.records.find(r=>r.id===(targetId||(location.hash.startsWith('#detail/')?location.hash.split('/')[1]:editingId))));};
  const visible=r=>dashboard?DataItems.owner(r,W.read())===actor:scoped?W.belongs(r,cid,tid)&&W.ownerOf(r,context().team)===actor:!r.competitionId;
  const S=r=>dashboard&&DataItems.status(r)==='草稿'?'草稿':DataItems.hasFinalScore(r)?'已通过':W.taskStatus(r.status);
  const editable=r=>!DataItems.locked(r);
  const recordLabel=scoped?'任务与提交':'我的提交';
  const back=scoped?'index.html#competition/'+encodeURIComponent(cid):'index.html#mine';
  function contextPanel(){if(dashboard)return '';if(!scoped)return '';const x=context(),c=x.competition,v=c?.values||{};return '<div class="submission-context"><a href="'+back+'">← 返回比赛详情</a><span>'+E(c?.title||v.name||'比赛不可用')+' / '+E(x.team?.name||'团队不可用')+'</span></div>';}
  const files=new Map(); // File objects live only in this page session, never in storage.
  let store={version:1,records:[],work:null}, storageWarning='';
  try{const raw=localStorage.getItem(M.config.storageKey);if(raw){const s=JSON.parse(raw);if(s.version!==1||!Array.isArray(s.records)||s.records.some(r=>!r.form||!Array.isArray(r.form.attachments))||(s.work&&(!s.work.form||!Array.isArray(s.work.form.attachments))))throw Error('格式错误');store=s;}}catch{storageWarning='本地记录无法读取；当前使用空白工作区。保存会覆盖此 Demo 的损坏记录。';}
  const normalizeWork=w=>w?{...w,form:M.normalize(w.form),baseline:JSON.stringify(M.normalize(JSON.parse(w.baseline||'{}')))}:w;
  store=DataMocks.upgrade(store);
  store.records=store.records.map(r=>({...r,form:M.normalize(r.form),...(r.draftForm?{draftForm:M.normalize(r.draftForm)}:{}),history:(r.history||[]).map(h=>({...h,...(h.form?{form:M.normalize(h.form)}:{})}))}));
  store.work=normalizeWork(store.work);
  if(store.workspaces)store.workspaces=Object.fromEntries(Object.entries(store.workspaces).map(([k,w])=>[k,normalizeWork(w)]));
  if(dashboard){store.work=store.workspaces?.[workspaceKey]||null;const chosen=store.records.find(r=>r.id===params.get('item')&&visible(r));if(chosen&&!store.work)store.work={id:chosen.id,form:clone(DataItems.form(chosen)),baseline:JSON.stringify(DataItems.form(chosen))};if(!params.has('competition')&&store.work)cid=store.work.competitionId??chosen?.competitionId??'';if(chosen?.revision&&chosen.competitionId)cid=chosen.competitionId;tid=W.context(W.read(),cid,null,DEMO_COMPETITIONS).team?.id||'';scoped=!!cid;}else if(scoped){const legacy=store.workspaces?.[teamWorkspaceKey];store.work=store.workspaces?.[workspaceKey]||(legacy&&(legacy.id?store.records.some(r=>r.id===legacy.id&&visible(r)):context().leader)?legacy:null);}
  let form=clone(store.work?.form||M.empty()), editingId=store.work?.id||null, baseline=store.work?.baseline||JSON.stringify(M.empty()), errors={}, busy=false, route=location.hash||'#new', skipGuard=false;
  const dirty=()=>JSON.stringify(form)!==baseline;
  function notice(message){$('#notice').textContent=message;$('#notice').classList.add('show');clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('#notice').classList.remove('show'),4800);}
  function deniedSubmission(message,submit){
    notice(message);
    const blocked=submit&&W.restriction(context());
    if(blocked)window.EventContact.openAppeal(blocked);
    else if(submit&&message===submissionBlock())window.EventContact.openSubmissionBlock(message);
  }
  function persist(next){try{let latest=JSON.parse(localStorage.getItem(M.config.storageKey)||'null');if(latest?.records)latest=DataMocks.upgrade(latest);if(latest?.records&&JSON.stringify(latest.records.filter(visible).map(r=>({...r,form:M.normalize(r.form),...(r.draftForm?{draftForm:M.normalize(r.draftForm)}:{}),history:(r.history||[]).map(h=>({...h,...(h.form?{form:M.normalize(h.form)}:{})}))})))!==JSON.stringify(store.records.filter(visible))){notice('你的任务已在其他页面更新，请保留当前内容并刷新后继续。');return false;}if(latest?.records)next.records=[...latest.records.filter(r=>!visible(r)),...next.records.filter(visible)];if(!scoped&&!dashboard&&latest?.workspaces)next.workspaces=latest.workspaces;if(scoped||dashboard)next.workspaces={...(latest?.workspaces||store.workspaces),[workspaceKey]:next.work};localStorage.setItem(M.config.storageKey,JSON.stringify(scoped||dashboard?{...next,work:latest?.work||null}:next));store=next;return true;}catch{notice('浏览器存储不可用或已满，本次未保存。请保留页面后重试。');return false;}}
  function stash(){persist({...store,work:{id:editingId,form:clone(form),baseline,...(dashboard?{competitionId:cid}:{})}});updateProgress();}
  const date=s=>new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  const btn=(action,text,primary=false)=>`<button type="button" data-do="${action}" class="btn ${primary?'primary':''}">${text}</button>`;
  const section=(n,title,desc,body)=>`<section class="form-card" id="section-${n}"><div class="section-head"><div><h2>${title}</h2><p>${desc}</p></div></div>${body}</section>`;
  function attachmentList(f,category,editable=false){const list=M.activeAttachments(f).filter(a=>!category||a.category===category);return list.length?`<ul class="file-list">${list.map(a=>`<li><span class="file-symbol">▤</span><div><strong>${E(a.name)}</strong><small>${a.source==='placeholder'?'演示占位文件 · 未选择实际文件':files.has(a.id)?`${((files.get(a.id)?.size??a.size??0)/1024).toFixed(1)} KB · ${dashboard?'已选择，可保存至当前浏览器':'当前会话已选择，未上传'}`:'仅保留元信息 · 需要重新选择'} </small></div>${dashboard||a.category==='harbor'?`<button type="button" class="dd-file-download" data-download="${E(a.id)}">下载</button>`:''}${editable?`<button type="button" class="remove" data-remove="${E(a.id)}" aria-label="删除 ${E(a.name)}">×</button>`:''}</li>`).join('')}</ul>`:'<p class="empty-files">'+(M.format(f)==='harbor'?'尚未选择 Harbor 压缩包':'未添加附件 · 支持纯文本任务')+'</p>';}
  function uploads(){return `<div id="f-attachments" tabindex="-1" aria-describedby="err-attachments"><label class="dropzone harbor-dropzone" data-category="harbor"><input type="file" accept=".zip,.tar.gz,.tgz" data-upload="harbor" aria-label="选择 Harbor 压缩包"><span class="upload-icon">↑</span><strong>${M.harborAttachments(form).length?'重新选择 Harbor 压缩包':'点击选择 Harbor 压缩包'}</strong><span>或将一个压缩文件拖到这里</span><small>支持 .zip / .tar.gz / .tgz · 单个文件 ≤ 50 GB</small></label><p id="err-attachments" class="error" role="alert"></p>${attachmentList(form,'harbor',true)}<p class="hint">每次提交一个压缩包，重新选择将替换当前文件。</p><p class="hint">${dashboard?'本演示将文件保存在当前浏览器，支持刷新后恢复；本地保存上限为 1 GB。':'本演示仅保留当前会话中的文件，刷新或关闭后需重新选择。'} Harbor 内容完整性与可运行性由后续审核确认。</p></div>`;}
  function syncSubmit(){const reason=submissionBlock();document.querySelectorAll('[data-do="submit"]').forEach(b=>{b.disabled=busy||!!reason||!form.terms;b.title=reason||(!form.terms?'请先勾选诚信承诺':'');});}
  function updateProgress(){syncSubmit();if($('#save-state'))$('#save-state').textContent=dirty()?'有未保存修改':'已保存至当前浏览器';}
  const field=(key,label,control,hint='',required=false)=>`<div class="field" data-field="${key}"><label for="f-${key}">${label}${required?'<b class="required">*</b>':'<small>选填</small>'}</label>${hint?`<p class="hint" id="hint-${key}">${hint}</p>`:''}${control}<p class="error" id="err-${key}" role="alert"></p></div>`;
  const input=(k,placeholder='',type='text')=>`<input id="f-${k}" name="${k}" type="${type}" value="${E(form[k])}" placeholder="${placeholder}" aria-describedby="hint-${k} err-${k}" ${type==='number'?'min="0.01" step="any"':''}>`;
  const area=(k,placeholder,rows=5)=>`<textarea id="f-${k}" name="${k}" rows="${rows}" placeholder="${placeholder}" aria-describedby="hint-${k} err-${k}">${E(form[k])}</textarea>`;
  function uploadGroup(key){const c=M.categories[key];return '<div class="upload-group"><div class="upload-title"><h3>'+c.label+'</h3></div><p class="hint">'+c.hint+'</p><label class="dropzone" data-category="'+key+'"><input type="file" multiple data-upload="'+key+'" aria-label="选择'+c.label+'"><span class="upload-icon">↑</span><span><strong>点击选择</strong> 或将文件拖到这里</span><small>支持多文件 · 单文件 ≤ 50 GB · 不限制格式</small></label>'+attachmentList(form,key,true)+'</div>';}
  function questionUploads(){return '<div id="f-attachments" tabindex="-1" aria-describedby="err-attachments"><div class="info">'+(dashboard?'附件随保存操作存入当前浏览器，刷新后可恢复和下载。单文件超过 1 GB 请使用网盘链接；正式平台规格为 50 GB。':'文件仅在当前面板会话选择，不实际上传。关闭或刷新面板后需重新选择。')+'</div><p id="err-attachments" class="error" role="alert"></p>'+['input','reference'].map(uploadGroup).join('')+'</div>';}
  function single(key,values){return `<div class="choices" id="f-${key}" tabindex="-1" role="radiogroup" aria-label="${key==='os'?'操作系统':'软件许可'}" aria-describedby="err-${key}">${values.map(value=>`<label><input type="radio" name="${key}" value="${E(value)}" ${(key==='os'?form.os.includes(value):form[key]===value)?'checked':''}><span>${E(value)}</span></label>`).join('')}</div>`;}
  function association(){const st=W.read(),cs=[...(st.competitions||[]).filter(c=>c.stage==='已发布'),...DEMO_COMPETITIONS],r=store.records.find(r=>r.id===editingId);return '<div class="dd-association"><label for="data-target-competition">关联比赛</label><select id="data-target-competition" '+(r?.revision&&r.competitionId?'disabled':'')+'><option value="">暂不关联比赛</option>'+cs.map(c=>'<option value="'+E(c.id)+'" '+(c.id===cid?'selected':'')+'>'+E(c.title||c.values?.name||c.id)+'</option>').join('')+'</select><p>草稿可随时保存；提交时检查报名、团队和赛事时间。</p></div>'+(r?.revision?'<div class="dd-edit-warning">正在修改工作副本。此前提交的 v'+r.revision+'、审核意见与版本快照会保留，保存后在看板显示为草稿。</div>':'');}
  function confirmations(){return `<section class="form-card harbor-confirmations" id="section-4" aria-labelledby="confirmation-title"><div class="section-head"><div><h2 id="confirmation-title">提交确认与诚信承诺</h2></div></div><label class="consent terms-confirm"><input type="checkbox" id="f-terms" name="terms" ${form.terms?'checked':''} aria-describedby="err-terms"><span>我承诺提交内容真实、诚信，拥有任务、素材与参考结果的合法提交及使用授权，不存在抄袭、伪造或作弊行为，并已阅读且同意条款与条件。<b class="required">*</b></span></label><p class="error" id="err-terms" role="alert"></p></section>`;}
  function formatSelector(){return `<div class="submission-format" role="group" aria-label="草稿格式">${[['harbor','harbor 格式'],['question','ALE 任务格式']].map(([value,label])=>`<button type="button" data-format="${value}" aria-pressed="${M.format(form)===value}" class="btn ${M.format(form)===value?'primary':''}">${label}</button>`).join('')}</div>`;}
  function editor(){return M.format(form)==='question'?questionEditor():harborEditor();}
  function harborEditor(){const record=store.records.find(r=>r.id===editingId&&visible(r));if(record&&DataItems.locked(record))return detail(record.id);
    if(scoped&&issue())return `<div class="context-locked"><h1>当前仅可查看任务</h1><p>${E(issue())}</p><a class="btn" href="#list">查看我的任务</a></div>`;
    return `<div class="breadcrumb">比赛 <span>/</span> 提交 Harbor 包</div><div class="page-heading harbor-heading"><div><h1>提交 Harbor 包</h1><p>上传完整的 Harbor 任务压缩包，任务说明、运行环境与评测文件均在包内提供。</p></div></div><div class="editor-layout harbor-layout"><div class="form-column">${storageWarning?`<div class="warning">${E(storageWarning)}</div>`:''}${dashboard?association():''}${formatSelector()}<form id="task-form" novalidate>
    ${section(1,'Harbor 包提交','无需单独填写任务信息，上传压缩包并完成下方确认后提交。',uploads())}
    <details class="harbor-guide"><summary>如何准备 Harbor 任务包</summary><p>将完整任务目录压缩为一个文件。任务目录包含 task.toml、instruction.md，以及任务所需的 environment/、tests/ 和参考解答等文件。</p><p>请保留目录结构与文件间的相对路径。</p><a href="https://www.harborframework.com/docs/tasks" target="_blank" rel="noopener">查看 Harbor 格式文档 ↗</a></details>
    ${confirmations()}
    ${submissionBlockNotice()}<div class="action-bar"><span id="save-state"></span><div>${btn('save','保存草稿')}${btn('submit','提交 Harbor 包',true)}</div></div></form></div></div>`;
  }

  function questionEditor(){const record=store.records.find(r=>r.id===editingId&&visible(r));if(record&&DataItems.locked(record))return detail(record.id);
    if(scoped&&issue())return `<div class="context-locked"><h1>当前仅可查看任务</h1><p>${E(issue())}</p><a class="btn" href="#list">查看我的任务</a></div>`;
    return `<div class="breadcrumb">比赛 <span>/</span> 提交数据</div><div class="page-heading"><div><h1>提交数据</h1><p>填写任务、材料与可验证的成功标准。</p></div></div><div class="editor-layout"><aside class="step-sidebar"><div class="steps-label">任务提交</div>${['任务信息','材料与参考结果','验证标准','提交确认'].map((s,i)=>`<a href="#section-${i+1}" data-section="${i+1}" data-step><span>${i+1}</span>${s}<i>✓</i></a>`).join('')}<div class="sidebar-progress"><strong id="progress-label"></strong><div class="progress-track"><div id="progress-fill"></div></div><p>可随时保存草稿，稍后继续。</p></div></aside><div class="form-column">${storageWarning?`<div class="warning">${E(storageWarning)}</div>`:''}${M.unavailable(form,files).length?'<div class="warning">已恢复文本和附件名称。实际文件需要重新选择，也可删除对应附件。</div>':''}${dashboard?association():''}${formatSelector()}<form id="task-form" novalidate>
    ${section(1,'任务信息','按目标、起始状态、指令与规则完整描述任务。',
      field('domain','行业领域 · Industry Domain',input('domain','例如：Mechanical Engineering、Quant Finance'),'任务所属的行业或学科领域，建议使用英文。',true)+
      field('software','软件及版本 · Software & Version',input('software','例如：Blender 4.2, Python 3.12'),'填写软件名与版本，多个软件以逗号分隔。',true)+
      field('os','操作系统 · Operating System',single('os',M.operatingSystems),'三选一，选择任务实际运行的操作系统。',true)+
      field('license','软件许可 · Software Licensing',single('license',M.licenses),'强烈建议尽量使用免费或开源替代方案。',true)+
      field('description','任务说明 · Task Description',area('description','目标：最终需要完成什么？\n\n起始状态：已有的文件、素材和上下文是什么？\n\n指令与规则：必须遵守哪些步骤、输出要求和约束？',9),'让执行者仅凭任务说明与输入材料就能开始工作。',true)+
      field('name','任务短名 · Task Short Name',input('name','例如：video_editing_instance_6'),'使用小写英文字母、数字与下划线，建议“任务类型_instance_序号”，本比赛内不重复。',true))}
    ${section(2,'材料与参考结果','输入素材和参考结果均为选填，建议尽量提供。',questionUploads()+field('cloudLink','Google Drive / Dropbox 链接',input('cloudLink','https://drive.google.com/… 或 https://www.dropbox.com/…','url'),'文件大于 1 GB 时可填写分享链接，请先向审核方开放访问权限。'))}
    ${section(3,'验证标准','定义严格、客观、可机械判定的成功标准。',field('verification','如何验证成功 · How should we verify success?',`<div class="markdown-toolbar"><div role="group" aria-label="Markdown 模式"><button type="button" data-do="md-edit" class="active">Markdown 编辑</button><button type="button" data-do="md-preview">预览</button></div></div>${area('verification','比什么：输出产物与参考结果的哪些指标？\n怎么比：采用什么检查步骤？\n容差：误差多少算通过？\n必检项与否决项：哪些内容必须具备，哪些情况直接失败？',10)}<div id="markdown-preview" class="markdown" hidden></div>`,'支持 Markdown。请写明参考值、容差、必检项与否决条件。',true))}
    ${confirmations()}
    ${submissionBlockNotice()}<div class="action-bar"><span id="save-state"></span><div>${btn('save','保存草稿')}${btn('preview','预览任务')}${btn('submit','提交审核',true)}</div></div></form></div></div>`;
  }

  const read=(label,value)=>`<div class="read-field"><h4>${label}</h4><div>${E(value||'未填写')}</div></div>`;
  function questionPreview(f){f=M.normalize(f);return `<section class="preview-section">${read('任务短名',f.name)}${read('行业领域',f.domain)}${read('软件及版本',f.software)}${read('操作系统',f.os.join(' / '))}${read('软件许可',f.license)}${read('任务说明',f.description)}<h4>完成标准</h4><div class="markdown">${M.markdown(f.verification)||'未填写'}</div>${read('Google Drive / Dropbox 链接',f.cloudLink)}<h4>上传文件</h4>${attachmentList(f)}${read('诚信承诺与条款确认',f.terms?'已确认':'尚未确认')}</section>`;}

  function archiveCard(a){
    const size=files.get(a.id)?.size??a.size;
    const units=['B','KB','MB','GB'];let amount=size,unit=0;
    if(Number.isFinite(size)&&size>0)while(amount>=1024&&unit<units.length-1){amount/=1024;unit++;}
    const sizeLabel=Number.isFinite(size)&&size>0?' · '+(unit?amount.toFixed(1):amount)+' '+units[unit]:'';
    const extension=/\.tar\.gz$/i.test(a.name)?'TAR.GZ':String(a.name||'').split('.').at(-1).toUpperCase();
    return `<button type="button" class="dd-file-download archive-card" data-download="${E(a.id)}" aria-label="下载压缩包：${E(a.name)}"><span class="archive-file-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z"/><path d="M14 3v5h5M10 4v9M10 16v2"/><path class="archive-zipper" d="M9 6h2M9 9h2M9 12h2"/></svg></span><span class="archive-main"><strong class="archive-name">${E(a.name)}</strong><span class="archive-meta"><span class="archive-extension">${E(extension)}</span><span>Harbor 任务包${sizeLabel}</span></span></span><span class="archive-action" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M10 3v9m-3-3 3 3 3-3M4 13v3h12v-3"/></svg><span>下载</span></span></button>`;
  }
  function submissionPreviewCard(r,h){
    const name=h.form.name||'未命名任务';
    return `<button type="button" class="dd-file-download archive-card version-submission-preview" data-do="history:${E(r.id)}:${h.revision}" aria-label="预览提交：${E(name)} · v${h.revision}"><span class="archive-file-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z"/><path d="M14 3v5h5M8 12h8M8 15h8M8 18h5"/></svg></span><span class="archive-main"><strong class="archive-name">${E(name)}</strong><span class="archive-meta"><span class="archive-extension">ALE</span><span>第 ${h.revision} 次提交 · 任务内容与附件</span></span></span><span class="archive-action" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z"/><circle cx="10" cy="10" r="2"/></svg><span>预览提交</span></span></button>`;
  }
  function preview(f){if(M.format(f)==='question')return questionPreview(f);const attachments=M.harborAttachments(f);return `<section class="preview-section harbor-downloads">${attachments.length?attachments.map(archiveCard).join(''):'<p class="hint">暂无可下载的 Harbor 压缩包。</p>'}</section>`;}

  function list(){const records=store.records.filter(visible);return `<div class="breadcrumb">工作台 <span>/</span> ${recordLabel}</div><div class="page-heading"><div><span class="eyebrow">YOUR CONTRIBUTIONS</span><h1>${recordLabel}<span class="heading-dot">.</span></h1><p>每一个任务，都凝结着一份专业经验。</p></div>${btn('new','＋ 新建任务',true)}</div><div class="stats">${['全部任务','待初审','终检中','已通过'].map((s,i)=>`<div><span>${s}</span><strong>${i===0?records.length:records.filter(r=>S(r)===s).length}</strong></div>`).join('')}</div><div class="list-panel"><div class="list-toolbar"><h2>任务记录 <small>${records.length}</small></h2><label>状态 <select id="status-filter"><option>全部</option><option>草稿</option><option>待初审</option><option>终检中</option><option>需修改</option><option>已通过</option><option>未通过</option></select></label></div><div class="table-scroll"><table><thead><tr><th>任务名称</th><th>所属领域</th><th>更新时间（北京时间）</th><th>状态</th><th>操作</th></tr></thead><tbody id="record-rows"></tbody></table></div><div class="list-foot">提交后先进入人工初审，通过后进入终检；最终以平台确认结果为准。本地 Demo 不代表真实入库或审核。</div></div>`;}
  function rows(filter='全部'){const records=store.records.filter(visible).filter(r=>filter==='全部'||S(r)===filter).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));$('#record-rows').innerHTML=records.length?records.map(r=>`<tr><td><a href="#detail/${E(r.id)}">${E(r.form.name||'未命名草稿')}</a><small>${E(r.number||'草稿 · '+r.id)}${r.revision?' · 第 '+r.revision+' 次提交':''}</small></td><td>${E(r.form.domain||'未填写')}</td><td>${date(r.updatedAt)}</td><td><span class="badge ${r.status==='草稿'?'draft':''}">${S(r)}</span>${r.draftForm?'<small>有修改草稿</small>':''}</td><td><a href="#detail/${E(r.id)}">查看详情 →</a></td></tr>`).join(''):`<tr><td colspan="5"><div class="empty-state"><span>▤</span><h3>${filter==='全部'?'还没有提交记录':'没有该状态的记录'}</h3><p>保存草稿或提交第一个任务，从这里继续。</p>${btn('new','开始填写任务',true)}</div></td></tr>`;}
  function detail(id){const r=store.records.find(r=>r.id===id&&visible(r));if(!r)return `<div class="empty-state"><h1>未找到本地记录</h1><a href="#list">返回我的提交</a></div>`;return `<div class="breadcrumb"><a href="#list">${recordLabel}</a><span>/</span> 任务详情</div><div class="page-heading"><div><span class="eyebrow">TASK DETAILS</span><h1>${E(r.form.name||'未命名草稿')}</h1><p>${E(r.number||'草稿 · '+r.id)} · 更新于 ${date(r.updatedAt)}</p></div>${!issue(false,r.id)&&editable(r)?btn('edit:'+r.id,S(r)==='草稿'?'继续编辑':r.draftForm?'继续修改草稿':'修改并重提'):''}</div><div class="detail-meta"><span class="badge ${r.status==='草稿'?'draft':''}">${dashboard?DataItems.label(r):r.status}</span><span>${dashboard&&!r.competitionId?'尚未向比赛提交':r.revision?'第 '+r.revision+' 次提交':'尚未提交'}</span><span>本地 Demo · 初审通过后进入终检</span></div>${M.unavailable(r.form,files).length?'<div class="warning">附件仅保留文件名等元信息，实际文件在当前会话不可用。修改重提时请重新选择或删除。</div>':''}${dashboard&&!r.competitionId?'<div class="warning">此记录尚未关联比赛，当前按草稿管理。旧版演示的编号和历史记录仅作留档，不代表已向比赛提交。请继续编辑，选择比赛后提交审核。</div>':''}${DataItems.locked(r)?'<div class="info">当前数据为只读状态，可查看详情、下载附件和查看历史记录；只有草稿或退回补正的数据可编辑。</div>':''}${r.status==='草稿'||r.draftForm&&!DataItems.locked(r)?`<section class="history draft-package"><h3>${r.revision?'未提交的修改草稿':'草稿文件'}</h3>${preview(DataItems.form(r))}</section>`:''}${submissionHistory(r)}`;}
  function submissionHistory(record){
    return TaskDetailView.renderHistory(record,{
      collapsible:true,
      status:S,
      date,
      renderForm:(form,version)=>M.format(form)==='question'?submissionPreviewCard(record,version):preview(form),
      previewButton:(r,version)=>M.format(version.form)==='question'?'':`<button type="button" class="btn version-preview" data-do="history:${E(r.id)}:${version.revision}">查看此版本</button>`,
      renderScore:review=>['已审核','已通过','已录用'].includes(review.to)
        ?'<div class="review-final-score"><span>最终得分</span><strong>'+(DataItems.validScore(review.score)?review.score.toFixed(2)+'<small>分</small>':'历史记录缺少得分')+'</strong></div>'
        :''
    });
  }
  let stepFrame=0;
  function updateActiveStep(){
    const links=[...document.querySelectorAll('.step-sidebar [data-section]')];
    if(!links.length)return;
    const sections=links.map(a=>document.getElementById('section-'+a.dataset.section));
    const threshold=Math.min(160,innerHeight*.25);
    let index=0;sections.forEach((el,i)=>{if(el&&el.getBoundingClientRect().top<=threshold)index=i;});
    if(scrollY>0&&Math.ceil(scrollY+innerHeight)>=document.documentElement.scrollHeight-2)index=links.length-1;
    links.forEach((a,i)=>{a.classList.toggle('active',i===index);if(i===index)a.setAttribute('aria-current','step');else a.removeAttribute('aria-current');});
    if(matchMedia('(max-width:700px)').matches){const a=links[index],sidebar=a.parentElement;sidebar.scrollTo({left:Math.max(0,a.offsetLeft-sidebar.offsetLeft-(sidebar.clientWidth-a.offsetWidth)/2),behavior:'auto'});}
  }
  function scheduleStep(){if(stepFrame)return;stepFrame=requestAnimationFrame(()=>{stepFrame=0;updateActiveStep();});}
  window.addEventListener('scroll',scheduleStep,{passive:true});window.addEventListener('resize',scheduleStep);
  function render(){if(scoped){const nav=document.querySelector('.header nav');nav.querySelector('a').href=back;nav.querySelector('a').textContent='返回比赛详情';nav.querySelector('[data-nav="list"]').textContent=recordLabel;}busy=false;route=location.hash||'#new';if(dashboard&&embedded&&route==='#list'){parent.postMessage({type:'submission-dashboard-request'},location.origin);return;}document.querySelectorAll('[data-nav]').forEach(a=>{const active=a.dataset.nav===(route.startsWith('#new')?'new':'list');a.classList.toggle('active',active);active?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');});$('#app').innerHTML=(embedded&&!dashboard?'<nav class="embedded-tabs" aria-label="数据提交"><a href="#new" class="'+(route==='#new'?'active':'')+'">提交数据</a><a href="#list" class="'+(route!=='#new'?'active':'')+'">我的提交与草稿</a></nav>':'')+contextPanel()+(!dashboard&&scoped&&(!context().team||!context().registered||context().user!==actor)?'<div class="empty-state"><h2>无权访问该团队工作区</h2><a href="index.html#mine">返回我的比赛</a></div>':route==='#list'?list():route.startsWith('#detail/')?detail(route.slice(8)):editor());if(dashboard&&embedded)document.querySelectorAll('#app a[href="#list"]').forEach(a=>{const breadcrumb=a.closest('.breadcrumb');if(breadcrumb){breadcrumb.remove();return;}a.href='index.html#data-dashboard';a.textContent='返回个人数据看板';a.dataset.dashboardReturn='';});if($('#record-rows'))rows();if($('#task-form')){updateProgress();showErrors();scheduleStep();}document.title=(route==='#list'?recordLabel:route.startsWith('#detail/')?'任务详情':'新建草稿')+' · Benchsquare';}
  function showErrors(){for(const k of ['name','domain','software','os','license','description','verification','cloudLink','consent','terms','attachments']){const el=$('#err-'+k);if(el)el.textContent=errors[k]||'';const control=$('#f-'+k);if(control)control.setAttribute('aria-invalid',errors[k]?'true':'false');}}
  async function guard(){
    if(!($('#task-form')&&dirty()))return true;
    const host=embedded?parent:window;
    const result=await host.UnsavedChanges.confirm(async()=>{const saved=await save();if(!saved)throw Error($('#notice')?.textContent||'保存失败，请稍后重试。');return true;});
    if(result==='discard'){
      if(!persist({...store,work:null}))return false;
      form=JSON.parse(baseline);return true;
    }
    return result==='saved';
  }
  function go(hash){skipGuard=true;location.hash=hash;if(location.hash===route){skipGuard=false;render();}window.scrollTo(0,0);}
  async function save(submit=false){if(busy)return;const denied=issue(submit);if(denied){deniedSubmission(denied,submit);return;}if(editingId&&!store.records.some(r=>r.id===editingId&&visible(r)&&editable(r))){notice('该任务不属于当前参赛者，请返回工作台重新进入。');return;}if(submit){
      const otherTasks=store.records.filter(r=>r.id!==editingId&&visible(r)&&(r.competitionId||'')===cid&&M.format(r.form)==='question');
      errors=M.validate(form,files,otherTasks);showErrors();if(Object.keys(errors).length){$('#f-'+Object.keys(errors)[0])?.focus();notice(M.format(form)==='question'?'请检查必填字段并完成提交确认。':'请检查压缩包并勾选诚信承诺。');return;}}busy=true;document.querySelectorAll('[data-do="submit"],[data-do="save"]').forEach(b=>b.disabled=true);
    if(dashboard){try{await DataFiles.put(actor,[...files.entries()].filter(([id])=>(submit?M.activeAttachments(form):form.attachments).some(a=>a.id===id&&a.source==='file')));}catch{busy=false;document.querySelectorAll('[data-do="save"]').forEach(b=>b.disabled=false);syncSubmit();notice('附件保存失败：浏览器空间不足或存储不可用。请保留页面并重新选择较小的压缩包。');return;}}
    if(submit){
      const freshDenied=issue(true);
      if(freshDenied){
        busy=false;
        document.querySelectorAll('[data-do="save"]').forEach(b=>b.disabled=false);
        syncSubmit();
        deniedSubmission(freshDenied,true);
        return;
      }
    }
    const submittedForm=submit?M.forSubmission(form):clone(form);
    const previous=store.records.find(r=>r.id===editingId&&visible(r)),now=new Date().toISOString(),id=editingId||crypto.randomUUID(),rev=(previous?.revision||0)+(submit?1:0),number=submit?'BS-'+new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'}).replaceAll('-','')+'-'+crypto.randomUUID().slice(0,8).toUpperCase():previous?.number;
    const record={id,createdAt:previous?.createdAt||now,...(previous?.mock?{mock:true,mockVersion:previous.mockVersion||DataMocks.version}:{}),form:submittedForm,updatedAt:now,status:submit?'待初审':'草稿',revision:rev,number,reviews:previous?.reviews||[],reviewNote:submit?'':previous?.reviewNote||'',history:[...(previous?.history||[]),...(submit?[{revision:rev,number,at:now,name:submittedForm.name,form:clone(submittedForm),by:actor||'独立演示用户'}]:[])]};if(scoped||dashboard)Object.assign(record,{...(cid?{competitionId:cid,teamId:tid}:{}),ownerId:dashboard?actor:previous?W.ownerOf(previous,context().team):actor,updatedBy:actor});if(!submit&&previous&&previous.status!=='草稿'){record.form=previous.form;record.status=previous.status;if(previous.reviewOutcome)record.reviewOutcome=previous.reviewOutcome;record.draftForm=clone(form);}const next={...store,records:[...store.records.filter(r=>r.id!==id),record],work:submit?null:{id,form:clone(form),baseline:JSON.stringify(form),...(dashboard?{competitionId:cid}:{})}};
    if(persist(next)){editingId=id;baseline=JSON.stringify(form);errors={};if(submit){notice('模拟提交成功，已生成本地编号并进入待初审；尚未写入真实数据库。');go('#detail/'+id);return;}else{notice('草稿已保存，无需填写全部必填项。');updateProgress();busy=false;document.querySelectorAll('[data-do="save"]').forEach(b=>b.disabled=false);syncSubmit();return true;}}busy=false;document.querySelectorAll('[data-do="save"]').forEach(b=>b.disabled=false);syncSubmit();
  }
  function markdownMode(mode){tab=mode;$('#f-verification').hidden=mode==='preview';$('#markdown-preview').hidden=mode!=='preview';$('#markdown-preview').innerHTML=M.markdown(form.verification)||'<p class="hint">尚未填写评分标准</p>';document.querySelectorAll('[data-do^="md-"]').forEach(b=>b.classList.toggle('active',b.dataset.do==='md-'+mode));}
  function addQuestionFiles(category,selected){if(!Object.hasOwn(M.categories,category))return;let rejected=[];for(const file of selected){if(dashboard&&file.size>1024**3){rejected.push(file.name+' 超过本地 Demo 的 1 GB 保存上限，请使用网盘链接');continue;}if(file.size>M.config.maxFileBytes){rejected.push(file.name+' 超过 '+M.config.maxFileBytes/1024/1024/1024+' GB');continue;}const existing=form.attachments.find(a=>a.source==='file'&&a.category===category&&a.name===file.name&&a.size===file.size);if(!existing&&form.attachments.length>=M.config.maxFiles){rejected.push('附件总数超过 '+M.config.maxFiles);continue;}const id=(!dashboard&&existing?.id)||crypto.randomUUID();const meta={id,name:file.name,size:file.size,type:file.type,category,source:'file',lastModified:file.lastModified};files.set(id,file);form.attachments=form.attachments.filter(a=>a.id!==id&&(!dashboard||a.id!==existing?.id));form.attachments.push(meta);}delete errors.attachments;stash();render();if(rejected.length)notice(rejected.join('；'));}
  function addFiles(category,selected){
    if(M.format(form)==='question'){if(['input','reference'].includes(category))addQuestionFiles(category,selected);return;}
    if(category!=='harbor'||!selected.length)return;
    if(selected.length!==1){errors.attachments='每次只能提交一个 Harbor 压缩包';showErrors();notice(errors.attachments);return;}
    const file=selected[0],error=M.archiveError(file)||(dashboard&&file.size>1024**3?'超过本地演示的 1 GB 保存上限，请选择较小的 Harbor 压缩包':'');
    if(error){errors.attachments=error;showErrors();notice(error);return;}
    const id=crypto.randomUUID(),meta={id,name:file.name,size:file.size,type:file.type,category:'harbor',source:'file',lastModified:file.lastModified};
    files.set(id,file);form={...form,name:M.archiveName(file.name),attachments:[...form.attachments.filter(a=>a.category!=='harbor'),meta]};delete errors.attachments;stash();render();
  }
  document.addEventListener('input',e=>{const t=e.target;if(!t.closest('#task-form')||!t.name||t.type==='file')return;if(t.name==='os')form.os=[t.value];else if(['consent','terms'].includes(t.name))form[t.name]=t.checked;else form[t.name]=t.value;delete errors[t.name];showErrors();stash();});
  document.addEventListener('change',e=>{if(e.target.id==='data-target-competition'){cid=e.target.value;tid=W.context(W.read(),cid,null,DEMO_COMPETITIONS).team?.id||'';scoped=!!cid;stash();return;}if(e.target.dataset.upload)addFiles(e.target.dataset.upload,Array.from(e.target.files));if(e.target.id==='status-filter')rows(e.target.value);});
  document.addEventListener('submit',e=>{if(e.target.id==='task-form'){e.preventDefault();save(true);}});
  document.addEventListener('click',async e=>{const formatButton=e.target.closest('[data-format]');if(formatButton){if(form.submissionFormat!==formatButton.dataset.format){if(formatButton.dataset.format==='harbor')form.questionName=form.name;else form.name=form.questionName??form.name;form.submissionFormat=formatButton.dataset.format;errors={};stash();render();}return;}const download=e.target.closest('[data-download]');if(download){const a=[...form.attachments,...store.records.filter(visible).flatMap(r=>[...r.form.attachments,...(r.draftForm?.attachments||[]),...(r.history||[]).flatMap(h=>h.form?.attachments||[])])].find(a=>a.id===download.dataset.download);if(a){DataFiles.restore(actor,[a],files).then(()=>{const blob=files.get(a.id);if(blob)DataFiles.download(blob,a.name);else notice('附件内容不可用，请重新选择。');}).catch(()=>notice('压缩包暂时无法下载，请稍后重试。'));}return;}const remove=e.target.closest('[data-remove]');if(remove){files.delete(remove.dataset.remove);form.attachments=form.attachments.filter(a=>a.id!==remove.dataset.remove);stash();render();return;}const jump=e.target.closest('[data-section]');if(jump){e.preventDefault();$('#section-'+jump.dataset.section).scrollIntoView({behavior:'smooth'});return;}const a=e.target.closest('a');if(a){if(a.hasAttribute('download'))return;e.preventDefault();if(!await guard())return;if(a.hasAttribute('data-dashboard-return')){e.preventDefault();parent.postMessage({type:'submission-dashboard-request'},location.origin);return;}if(a.getAttribute('href')?.startsWith('#')&&a.hash!==location.hash)skipGuard=true;if(a.target==='_blank')window.open(a.href,'_blank','noopener');else location.href=a.href;return;}const action=e.target.closest('[data-do]')?.dataset.do;if(!action)return;
    if(action==='save')save();else if(action==='submit')save(true);
    else if(action==='preview'){$('#preview-content').innerHTML=preview(form);$('#preview').showModal();$('#preview').scrollTop=0;}
    else if(action.startsWith('md-'))markdownMode(action.slice(3));
    else if(action==='new'){if(!await guard())return;form=M.empty();editingId=null;baseline=JSON.stringify(form);errors={};stash();go('#new');}
    else if(action.startsWith('edit:')){if(!await guard())return;if(issue(false,action.slice(5)))return notice(issue(false,action.slice(5)));const r=store.records.find(r=>r.id===action.slice(5)&&visible(r));if(!r||!editable(r))return;form=clone(r.draftForm||r.form);if(dashboard&&r.competitionId){cid=r.competitionId;tid=W.context(W.read(),cid,null,DEMO_COMPETITIONS).team?.id||'';scoped=true;}editingId=r.id;baseline=JSON.stringify(form);errors={};stash();go('#new');}
    else if(action.startsWith('history:')){const [,id,rev]=action.split(':');const record=store.records.find(r=>r.id===id&&visible(r));const h=record&&DataItems.timeline(record).find(h=>h.revision===Number(rev));if(!h?.form)return;$('#preview-content').innerHTML='<h3>第 '+E(rev)+' 次提交快照</h3>'+preview(h.form);$('#preview').showModal();}

  });
  document.addEventListener('dragover',e=>{const z=e.target.closest('.dropzone');if(z){e.preventDefault();z.classList.add('dragging');}});document.addEventListener('dragleave',e=>e.target.closest('.dropzone')?.classList.remove('dragging'));
  document.addEventListener('drop',e=>{e.preventDefault();const z=e.target.closest('.dropzone');if(z)addFiles(z.dataset.category,Array.from(e.dataTransfer.files));});document.addEventListener('dragover',e=>e.preventDefault());
  $('#close-preview').addEventListener('click',()=>$('#preview').close());
  if(embedded){
    window.addEventListener('message',async e=>{if(e.origin!==location.origin||e.source!==parent||e.data?.type!=='submission-close-request')return;parent.postMessage({type:await guard()?'submission-close-approved':'submission-close-cancelled'},location.origin);});
    document.addEventListener('keydown',async e=>{if(e.key==='Escape'&&!$('#preview').open){e.preventDefault();if(await guard())parent.postMessage({type:'submission-close-approved'},location.origin);}});
  }
  window.addEventListener('beforeunload',e=>{if($('#task-form')&&dirty()){e.preventDefault();e.returnValue='';}});
  window.addEventListener('hashchange',async()=>{const target=location.hash;if(!skipGuard&&$('#task-form')&&dirty()){history.replaceState(null,'',route);if(!await guard())return;go(target);return;}skipGuard=false;render();window.scrollTo(0,0);});window.addEventListener('storage',e=>{if(e.key===W.stateKey){render();notice('比赛或身份信息已变化，操作权限已刷新。');}else if(e.key===M.config.storageKey){if($('#task-form')&&dirty()){busy=true;notice('另一个页面更新了任务，请保留当前内容并刷新后继续。');document.querySelectorAll('[data-do="save"],[data-do="submit"]').forEach(b=>b.disabled=true);}else {try{const latest=JSON.parse(e.newValue);if(latest?.records){store.records=DataMocks.upgrade(latest).records;render();}}catch{}}}});if(dashboard){DataFiles.restore(actor,[...form.attachments,...store.records.filter(visible).flatMap(r=>[...r.form.attachments,...(r.draftForm?.attachments||[]),...(r.history||[]).flatMap(h=>h.form?.attachments||[])])].filter(a=>Object.hasOwn(M.categories,a.category)),files).then(render).catch(()=>{render();notice('部分附件未能从浏览器恢复，请重新选择。');});}else render();
})();
