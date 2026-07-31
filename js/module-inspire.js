/* =====================================================================
 * module-inspire.js - 灵感记录模块
 * 特性：[星河模式] Canvas + AI 力导向 + 光晕；[AI 日记模式] 聊天
 *       外部接口：syncFromReading / syncFromAISummary（其他模块调用）
 * 依赖：core, galaxy, ai
 * ===================================================================*/
(function(){
  'use strict';

  let viewMode='galaxy';      // 'galaxy' | 'diary'
  let galaxy=null;             // Galaxy 实例
  let currentCanvas=null;      // 当前 canvas 元素
  let resizeObserver=null;

  function render(c){
    // 顶部模式切换
    c.insertAdjacentHTML('beforeend',
      '<div class="view-toggle" id="inspireToggle">'+
        '<button class="vt-btn'+(viewMode==='galaxy'?' active':'')+'" data-mode="galaxy">🌌 星河模式</button>'+
        '<button class="vt-btn'+(viewMode==='diary'?' active':'')+'" data-mode="diary">🤖 AI 日记</button>'+
      '</div>');

    if(viewMode==='galaxy'){
      renderGalaxy(c);
    }else{
      renderDiary(c);
    }

    // 切换按钮事件
    document.getElementById('inspireToggle').querySelectorAll('button').forEach(b=>{
      b.onclick=()=>switchView(b.getAttribute('data-mode'));
    });
  }

  function init(c){}

  function switchView(mode){
    if(mode===viewMode)return;
    // 停掉旧模式资源
    if(galaxy){galaxy.stop();galaxy=null;}
    if(resizeObserver){resizeObserver.disconnect();resizeObserver=null;}
    viewMode=mode;
    if(mode==='galaxy')document.body.classList.add('galaxy-active');
    else document.body.classList.remove('galaxy-active');
    App.renderModule();
  }

  function deactivateGalaxy(){
    if(galaxy){galaxy.stop();galaxy=null;}
    if(resizeObserver){resizeObserver.disconnect();resizeObserver=null;}
  }

  function onVisible(){
    if(viewMode==='galaxy' && galaxy){galaxy.start();}
  }

  /* ========== 星河模式 ========== */
  function renderGalaxy(c){
    // 容器
    c.insertAdjacentHTML('beforeend',
      '<div class="galaxy-card" id="galaxyCard">'+
        '<canvas id="galaxyCanvas"></canvas>'+
        '<div class="galaxy-toolbar">'+
          '<div class="legend">'+
            '<span><span class="dot" style="background:#22d3ee"></span>日常</span>'+
            '<span><span class="dot" style="background:#f59e0b"></span>阅读</span>'+
            '<span><span class="dot" style="background:#a855f7"></span>AI 总结</span>'+
          '</div>'+
        '</div>'+
        '<div class="galaxy-empty" id="galaxyEmpty" style="display:none">'+
          '<div><div class="big">🌌</div><div>还没有灵感星点</div><div style="font-size:12px;margin-top:6px">在下方写下你的第一个灵感</div></div>'+
        '</div>'+
        '<div class="galaxy-input-area">'+
          '<textarea id="inspireText" rows="2" placeholder="写下此刻的奇思妙想…按 Ctrl+Enter 快速保存"></textarea>'+
          '<div class="si-row">'+
            '<span class="si-date">🌟 '+Utils.formatDateCN(Utils.today())+'</span>'+
            '<button class="btn" id="btnSaveInspire">💫 保存为星点</button>'+
            '<button class="btn btn-outline" id="btnClearInspire">清空</button>'+
          '</div>'+
        '</div>'+
      '</div>');

    currentCanvas=document.getElementById('galaxyCanvas');
    const card=document.getElementById('galaxyCard');
    const empty=document.getElementById('galaxyEmpty');
    const list=getInspirations();

    if(list.length===0){
      empty.style.display='flex';
    }

    // 初始化 Galaxy
    galaxy=new Galaxy(currentCanvas, list, {
      onClick:node=>showNodePopover(node),
      onHover:node=>{/* 可扩展 */ }
    });
    galaxy.setNodes(list);
    galaxy.start();

    // 监听容器尺寸
    if(typeof ResizeObserver!=='undefined'){
      resizeObserver=new ResizeObserver(()=>galaxy && galaxy.resize());
      resizeObserver.observe(card);
    }else{
      window.addEventListener('resize',()=>galaxy && galaxy.resize());
    }

    document.getElementById('btnSaveInspire').onclick=saveStar;
    document.getElementById('btnClearInspire').onclick=()=>{
      const ta=document.getElementById('inspireText');
      if(ta)ta.value='';
    };
    document.getElementById('inspireText').addEventListener('keydown',e=>{
      if(e.key==='Enter' && (e.ctrlKey||e.metaKey)){e.preventDefault();saveStar();}
    });
  }

  function getInspirations(){
    const list=Store.get('inspirations',[]).slice();
    // 旧数据迁移：type 默认 daily
    list.forEach(n=>{if(!n.type)n.type='daily';});
    // 倒序展示
    list.sort((a,b)=>(b.time||'').localeCompare(a.time||''));
    return list;
  }

  function saveStar(){
    const ta=document.getElementById('inspireText');
    if(!ta)return;
    const v=ta.value.trim();
    if(!v){App.showToast('内容为空','请先写点什么','💡');return;}
    if(v.length>2000){App.showToast('内容过长','单条最多 2000 字','💡');return;}
    const list=Store.get('inspirations',[]);
    const item={
      id:Utils.uid(),
      time:Utils.nowTime(),
      content:v,
      type:'daily'
    };
    list.push(item);
    Store.set('inspirations',list);
    ta.value='';
    if(galaxy){
      galaxy.addNode(item);
      const empty=document.getElementById('galaxyEmpty');
      if(empty)empty.style.display='none';
    }
    App.showToast('✨ 灵感已入星河','第 '+(list.length)+' 颗星');
  }

  function showNodePopover(node){
    if(!galaxy)return;
    galaxy.clearPopover();
    const card=document.getElementById('galaxyCard');
    if(!card)return;
    const typeLabel={daily:'日常灵感',reading:'阅读感悟',ai:'AI 总结'}[node.type]||'灵感';
    const typeClass=node.type||'daily';
    const cardRect=card.getBoundingClientRect();
    const pop=document.createElement('div');
    pop.className='galaxy-popover';
    let x=node.x+20, y=node.y-20;
    if(x+300>cardRect.width)x=node.x-310;
    if(y+150>cardRect.height)y=node.y-150;
    if(x<8)x=8; if(y<8)y=8;
    pop.style.left=x+'px';
    pop.style.top=y+'px';
    pop.innerHTML=
      '<div class="gp-meta">'+
        '<span class="gp-type '+typeClass+'">'+typeLabel+'</span>'+
        '<span>'+Utils.escapeHtml(node.time||'')+'</span>'+
      '</div>'+
      '<div class="gp-content">'+Utils.escapeHtml(node.content||'')+'</div>'+
      (node.source && node.source.book?
        '<div style="margin-top:8px;font-size:11px;color:rgba(255,255,255,.5)">📖 '+Utils.escapeHtml(node.source.book)+'</div>'
        :'')+
      '<div class="gp-actions">'+
        '<button class="btn btn-sm" style="background:rgba(239,68,68,.2);color:#fca5a5;border:1px solid rgba(239,68,68,.3)" data-del="'+node.id+'">删除</button>'+
        '<button class="btn btn-outline btn-sm" data-close>关闭</button>'+
      '</div>';
    card.appendChild(pop);
    galaxy.popoverEl=pop;
    pop.querySelector('[data-close]').onclick=()=>galaxy && galaxy.clearPopover();
    pop.querySelector('[data-del]').onclick=()=>{
      if(!confirm('确认删除这条灵感？'))return;
      let list=Store.get('inspirations',[]);
      list=list.filter(x=>x.id!==node.id);
      Store.set('inspirations',list);
      if(galaxy){galaxy.removeNode(node.id);galaxy.clearPopover();}
      const list2=getInspirations();
      if(list2.length===0){
        const empty=document.getElementById('galaxyEmpty');
        if(empty)empty.style.display='flex';
      }
    };
  }

  /* ========== AI 日记模式 ========== */
  function renderDiary(c){
    const today=Utils.today();
    const entries=Store.get('diary:'+today,[]);
    const summary=Store.get('diarySummary:'+today,null);

    c.insertAdjacentHTML('beforeend',
      '<div class="diary-mode">'+
        '<div class="dm-header">'+
          '<h3>📖 智能日记助手</h3>'+
          '<p>随时告诉我今天发生的事 · 结束时点击「AI 总结」整理完整日记</p>'+
        '</div>'+
        '<div class="dm-summary'+(summary?' show':'')+'" id="dmSummary">'+
          (summary?renderSummary(summary):'')+
        '</div>'+
        '<div class="dm-chat" id="dmChat">'+
          (entries.length===0?
            '<div class="dm-msg ai"><div>你好！今天是 '+Utils.formatDateCN(today)+'，新的一天开始了 ✨<br><br>随时告诉我你今天发生了什么、心情如何、有哪些灵感想法。我会用一句话简短回应，帮你记住每个瞬间。<br><br>在一天结束时，点击下方「AI 总结今日」，我会帮你整理成结构化日记 🌙</div></div>'
            : renderEntries(entries)
          )+
        '</div>'+
        '<div class="dm-input-area">'+
          '<textarea id="dmInput" placeholder="说点什么…" rows="1"></textarea>'+
          '<button class="dm-send" id="dmSend" title="发送">↑</button>'+
        '</div>'+
        '<div class="dm-toolbar">'+
          '<button class="btn btn-sm" id="btnDiarySummary">🌙 AI 总结今日</button>'+
          '<button class="btn btn-outline btn-sm" id="btnSyncDiaryToGalaxy">💫 一键入星河</button>'+
          '<button class="btn btn-outline btn-sm" id="btnDiarySettings">⚙️ API 设置</button>'+
          '<span style="flex:1"></span>'+
          '<span style="font-size:11px;color:var(--text3)">已记录 '+entries.filter(e=>e.role==='user').length+' 条碎片</span>'+
        '</div>'+
      '</div>');

    const ta=document.getElementById('dmInput');
    const send=document.getElementById('dmSend');
    function doSend(){sendDiary();}
    send.onclick=doSend;
    ta.addEventListener('keydown',e=>{
      if(e.key==='Enter' && !e.shiftKey){e.preventDefault();doSend();}
    });
    // 自动伸缩
    ta.addEventListener('input',()=>{
      ta.style.height='auto';
      ta.style.height=Math.min(110,ta.scrollHeight)+'px';
    });
    document.getElementById('btnDiarySummary').onclick=doDiarySummary;
    document.getElementById('btnSyncDiaryToGalaxy').onclick=syncDiaryToGalaxy;
    document.getElementById('btnDiarySettings').onclick=()=>AI.openSettings();

    // 滚动到底
    setTimeout(()=>{
      const chat=document.getElementById('dmChat');
      if(chat)chat.scrollTop=chat.scrollHeight;
    },50);
  }

  function renderEntries(entries){
    return entries.map(e=>
      '<div class="dm-msg '+(e.role==='user'?'user':'ai')+'">'+
        '<div>'+Utils.escapeHtml(e.content||'').replace(/\n/g,'<br>')+'</div>'+
        '<div class="dm-time">'+(e.time||'')+(e.role==='ai'?' · 灵感伴侣':'')+'</div>'+
      '</div>'
    ).join('');
  }
  function renderSummary(s){
    return '<h4>🌙 '+Utils.formatDateCN(Utils.today())+' 的日记</h4>'+
      '<div class="ds-block"><div class="ds-label">① 发生了什么</div><div class="ds-content">'+(s.happened||'—').replace(/\n/g,'<br>')+'</div></div>'+
      '<div class="ds-block"><div class="ds-label">② 心情如何</div><div class="ds-content">'+(s.mood||'—').replace(/\n/g,'<br>')+'</div></div>'+
      '<div class="ds-block"><div class="ds-label">③ 灵感想法</div><div class="ds-content">'+(s.inspiration||'—').replace(/\n/g,'<br>')+'</div></div>'+
      '<div class="ds-block"><div class="ds-label">④ 跟进事项</div><div class="ds-content">'+(s.followup||'—').replace(/\n/g,'<br>')+'</div></div>'+
      (s.poem?'<div class="ds-poem">"'+Utils.escapeHtml(s.poem)+'"</div>':'');
  }

  async function sendDiary(){
    const ta=document.getElementById('dmInput');
    if(!ta)return;
    const msg=ta.value.trim();
    if(!msg)return;
    const today=Utils.today();
    const entries=Store.get('diary:'+today,[]);
    const userEntry={id:Utils.uid(),time:Utils.timeOnly(),role:'user',content:msg};
    entries.push(userEntry);
    Store.set('diary:'+today,entries);
    ta.value='';
    ta.style.height='auto';
    appendMsg(userEntry);

    // 同步到 inspirations（type=daily）
    const inspir=Store.get('inspirations',[]);
    inspir.push({id:Utils.uid(),time:Utils.nowTime(),content:'[日记] '+msg,type:'daily'});
    Store.set('inspirations',inspir);

    // AI 一句温暖回应
    const sendBtn=document.getElementById('dmSend');
    if(sendBtn){sendBtn.disabled=true;sendBtn.innerHTML='<span class="dm-send-thinking">↻</span>';}
    try{
      if(AI.isConfigured()){
        const reply=await AI.diaryReply(msg);
        const aiEntry={id:Utils.uid(),time:Utils.timeOnly(),role:'ai',content:reply};
        const es=Store.get('diary:'+today,[]);
        es.push(aiEntry);
        Store.set('diary:'+today,es);
        appendMsg(aiEntry);
      }else{
        const reply='[未配置 API Key，无法获得 AI 回应] — 点击「API 设置」配置 ✨';
        const aiEntry={id:Utils.uid(),time:Utils.timeOnly(),role:'ai',content:reply};
        const es=Store.get('diary:'+today,[]);
        es.push(aiEntry);
        Store.set('diary:'+today,es);
        appendMsg(aiEntry);
      }
    }catch(e){
      const aiEntry={id:Utils.uid(),time:Utils.timeOnly(),role:'ai',content:'⚠️ '+e.message};
      const es=Store.get('diary:'+today,[]);
      es.push(aiEntry);
      Store.set('diary:'+today,es);
      appendMsg(aiEntry);
    }finally{
      if(sendBtn){sendBtn.disabled=false;sendBtn.innerHTML='↑';}
    }
  }

  function appendMsg(entry){
    const chat=document.getElementById('dmChat');
    if(!chat)return;
    const html='<div class="dm-msg '+(entry.role==='user'?'user':'ai')+'">'+
      '<div>'+Utils.escapeHtml(entry.content||'').replace(/\n/g,'<br>')+'</div>'+
      '<div class="dm-time">'+(entry.time||'')+(entry.role==='ai'?' · 灵感伴侣':'')+'</div>'+
    '</div>';
    chat.insertAdjacentHTML('beforeend',html);
    chat.scrollTop=chat.scrollHeight;
  }

  async function doDiarySummary(){
    if(!AI.isConfigured()){
      App.showToast('未配置 API Key','请先点击「API 设置」','⚠️');
      return;
    }
    const today=Utils.today();
    const entries=Store.get('diary:'+today,[]).filter(e=>e.role==='user');
    if(entries.length===0){
      App.showToast('今天还没有内容','先聊点什么都行','💡');
      return;
    }
    const btn=document.getElementById('btnDiarySummary');
    if(btn){btn.disabled=true;btn.textContent='生成中...';}
    try{
      const summary=await AI.diarySummary(entries.map(e=>({time:e.time,content:e.content})));
      Store.set('diarySummary:'+today,summary);
      const box=document.getElementById('dmSummary');
      if(box){
        box.innerHTML=renderSummary(summary);
        box.classList.add('show');
        box.scrollIntoView({behavior:'smooth',block:'start'});
      }
      // 自动同步到星河
      syncFromAISummary(summary);
      App.showToast('日记已生成','已自动入星河 🌙');
    }catch(e){
      App.showToast('总结失败',e.message,'⚠️');
    }finally{
      if(btn){btn.disabled=false;btn.textContent='🌙 AI 总结今日';}
    }
  }

  function syncDiaryToGalaxy(){
    const today=Utils.today();
    const entries=Store.get('diary:'+today,[]).filter(e=>e.role==='user');
    if(entries.length===0){App.showToast('今天还没有内容','先聊点什么都行','💡');return;}
    const summary=Store.get('diarySummary:'+today,null);
    if(summary){
      syncFromAISummary(summary);
    }else{
      // 仅同步碎片
      let inspir=Store.get('inspirations',[]);
      entries.forEach(e=>{
        if(!inspir.some(x=>x.content==='[日记] '+e.content)){
          inspir.push({id:Utils.uid(),time:Utils.nowTime(),content:'[日记] '+e.content,type:'daily'});
        }
      });
      Store.set('inspirations',inspir);
    }
    App.showToast('已同步','日记内容入星河 💫');
  }

  /* ===== 外部 API ===== */

  // 来自「每日阅读」打卡成功 → 入星河（幂等）
  function syncFromReading(book, notes, minutes){
    if(!notes)return;
    const today=Utils.today();
    // 幂等：当日已同步则不重复
    const rd=Store.get('reading:'+today,{});
    if(rd.syncedToInspire){
      // 但更新一下内容（用户可能改过感想）
      let list=Store.get('inspirations',[]);
      const idx=list.findIndex(x=>x.type==='reading' && x.source && x.source.book===book && x.time && x.time.startsWith(today));
      if(idx>=0){
        list[idx].content='【阅读心得】\n📖 书目：'+(book||'未命名')+(minutes?'（'+minutes+' 分钟）':'')+'\n\n'+notes;
        list[idx].source={book,notes,minutes};
        Store.set('inspirations',list);
      }
      return;
    }
    const content='【阅读心得】\n📖 书目：'+(book||'未命名')+(minutes?'（'+minutes+' 分钟）':'')+'\n\n'+notes;
    const list=Store.get('inspirations',[]);
    list.push({
      id:Utils.uid(),
      time:Utils.nowTime(),
      content,
      type:'reading',
      source:{book,notes,minutes}
    });
    Store.set('inspirations',list);
    rd.syncedToInspire=true;
    Store.set('reading:'+today,rd);
  }

  // AI 总结同步到星河
  function syncFromAISummary(summary){
    if(!summary)return;
    const today=Utils.today();
    const content='【AI 总结 · '+today+'】\n\n'+
      '① 发生了什么\n'+summary.happened+'\n\n'+
      '② 心情\n'+summary.mood+'\n\n'+
      '③ 灵感\n'+summary.inspiration+'\n\n'+
      '④ 待跟进\n'+summary.followup+
      (summary.poem?'\n\n"'+summary.poem+'"':'');
    const list=Store.get('inspirations',[]);
    // 幂等：当日已有 ai 类型则替换
    const idx=list.findIndex(x=>x.type==='ai' && x.time && x.time.startsWith(today));
    const node={
      id: idx>=0?list[idx].id:Utils.uid(),
      time:Utils.nowTime(),
      content,
      type:'ai',
      source:{summary}
    };
    if(idx>=0)list[idx]=node;
    else list.push(node);
    Store.set('inspirations',list);
  }

  Modules.inspire={
    render,init,switchView,deactivateGalaxy,onVisible,
    saveStar,showNodePopover,
    sendDiary,doDiarySummary,syncDiaryToGalaxy,
    syncFromReading,syncFromAISummary,
    get viewMode(){return viewMode;}
  };
})();
