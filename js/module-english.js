/* =====================================================================
 * module-english.js - 英语学习模块
 * 特性：PDF 教材(FileReader→Blob URL→iframe) + 课次切换 + B站搜索跳转 +
 *       audio 播放(BV/直链/本地) + AI 助手(共用 AI 配置)
 * 依赖：core, ai
 * ===================================================================*/
(function(){
  'use strict';

  function getSettings(){
    return Store.get('englishSettings',{textbook:'',currentLesson:1,pdfName:''});
  }
  function getChatHistory(){
    return Store.get('chat:english',[]);
  }
  function saveChatHistory(arr){
    // 仅保留最近 20 条
    Store.set('chat:english',arr.slice(-20));
  }

  function render(c){
    const s=getSettings();
    const chat=getChatHistory();

    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">📖 英语教材</div>'+
        '<div class="lesson-nav" style="margin-bottom:14px">'+
          '<input type="text" id="textbookName" value="'+Utils.escapeHtml(s.textbook||'')+'" placeholder="教材名称（如 新概念英语2）" style="flex:1;min-width:200px">'+
          '<span style="color:var(--text2)">第</span>'+
          '<input type="number" id="currentLesson" value="'+(s.currentLesson||1)+'" min="1" max="999" style="width:70px">'+
          '<span style="color:var(--text2)">课</span>'+
          '<button class="btn btn-sm" id="btnLessonDown">‹ 上一课</button>'+
          '<button class="btn btn-sm" id="btnLessonUp">下一课 ›</button>'+
          '<button class="btn btn-outline btn-sm" id="btnSaveLesson">保存</button>'+
        '</div>'+
        '<div id="pdfArea" style="min-height:100px"><p style="color:var(--text2)">加载中…</p></div>'+
        '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'+
          '<button class="btn btn-outline btn-sm" id="btnUploadPdf">📤 上传/更换 PDF</button>'+
          '<input type="file" id="pdfUpload" accept=".pdf,application/pdf" style="display:none">'+
          (s.pdfName?'<span style="font-size:12px;color:var(--text2)">当前教材：'+Utils.escapeHtml(s.pdfName)+'</span>':'')+
        '</div>'+
      '</div>');

    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">🎵 课文音频</div>'+
        '<div style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap">'+
          '<button class="btn btn-sm" id="btnSearchBili">🔍 在B站搜索课文音频</button>'+
          '<span style="font-size:12px;color:var(--text3);align-self:center">支持粘贴 B站直链 / 任意 mp3 URL / 本地音频文件</span>'+
        '</div>'+
        '<input type="text" id="audioUrl" placeholder="粘贴音频直链（如 https://...mp3）" style="margin-bottom:8px">'+
        '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
          '<button class="btn btn-sm" id="btnPlayAudio">▶ 播放</button>'+
          '<button class="btn btn-outline btn-sm" id="btnUploadAudio">📁 选择音频文件</button>'+
          '<input type="file" id="audioUpload" accept="audio/*" style="display:none">'+
        '</div>'+
        '<audio id="audioPlayer" controls preload="none" style="width:100%;margin-top:12px;display:none"></audio>'+
      '</div>');

    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">🤖 AI 学习助手</div>'+
        '<div id="aiStatus"></div>'+
        '<div class="chat-box" id="chatBox">'+
          (chat.length===0?
            '<div class="chat-msg ai"><span class="bubble">你好！我是你的英语学习助手 ✨<br><br>你正在学习 <strong>'+Utils.escapeHtml(s.textbook||'英语教材')+'</strong> 第 <strong>'+s.currentLesson+'</strong> 课。<br>有任何语法、词汇、句型问题都可以问我～<br><br>提示：先在「⚙️ API 设置」里填入 API Key 即可使用。</span></div>'
            : renderChatHistory(chat)
          )+
        '</div>'+
        '<div class="chat-input-row">'+
          '<textarea id="chatInput" placeholder="问点什么…" rows="1"></textarea>'+
          '<button class="btn btn-sm" id="btnSendChat">发送</button>'+
        '</div>'+
        '<div style="margin-top:8px;display:flex;gap:8px">'+
          '<button class="btn btn-outline btn-sm" id="btnApiSettings">⚙️ API 设置</button>'+
          '<button class="btn btn-outline btn-sm" id="btnClearChat">🗑 清空对话</button>'+
        '</div>'+
      '</div>');

    // 事件
    document.getElementById('btnLessonUp').onclick=()=>changeLesson(1);
    document.getElementById('btnLessonDown').onclick=()=>changeLesson(-1);
    document.getElementById('btnSaveLesson').onclick=saveSettings;
    document.getElementById('btnUploadPdf').onclick=()=>document.getElementById('pdfUpload').click();
    document.getElementById('pdfUpload').onchange=uploadPDF;
    document.getElementById('btnSearchBili').onclick=searchBilibili;
    document.getElementById('btnPlayAudio').onclick=playAudio;
    document.getElementById('btnUploadAudio').onclick=()=>document.getElementById('audioUpload').click();
    document.getElementById('audioUpload').onchange=uploadAudio;
    document.getElementById('btnSendChat').onclick=sendChat;
    document.getElementById('btnApiSettings').onclick=()=>AI.openSettings();
    document.getElementById('btnClearChat').onclick=()=>{
      if(confirm('确认清空对话历史？')){Store.set('chat:english',[]);App.renderModule();}
    };
    const ci=document.getElementById('chatInput');
    ci.addEventListener('keydown',e=>{if(e.key==='Enter' && !e.shiftKey){e.preventDefault();sendChat();}});
    ci.addEventListener('input',()=>{ci.style.height='auto';ci.style.height=Math.min(100,ci.scrollHeight)+'px';});

    // 加载 PDF
    loadPDFView();
    // AI 状态
    checkAISettings();
    // 滚动到底
    setTimeout(()=>{const cb=document.getElementById('chatBox');if(cb)cb.scrollTop=cb.scrollHeight;},50);
  }

  function init(){}

  function renderChatHistory(arr){
    return arr.map(m=>
      '<div class="chat-msg '+(m.role==='user'?'user':'ai')+'">'+
        '<span class="bubble">'+Utils.escapeHtml(m.content).replace(/\n/g,'<br>')+'</span>'+
      '</div>'
    ).join('');
  }

  function changeLesson(delta){
    const s=getSettings();
    s.currentLesson=Math.max(1,(s.currentLesson||1)+delta);
    Store.set('englishSettings',s);
    App.showToast('已切到第 '+s.currentLesson+' 课',s.textbook?'《'+s.textbook+'》':'继续学习吧 ✨');
    App.renderModule();
  }
  function saveSettings(){
    const s=getSettings();
    s.textbook=document.getElementById('textbookName').value.trim();
    s.currentLesson=parseInt(document.getElementById('currentLesson').value)||1;
    Store.set('englishSettings',s);
    App.showToast('已保存','教材信息已更新');
  }

  /* ===== PDF ===== */
  // PDF 通过 FileReader→ArrayBuffer→Blob URL 渲染，不用 IndexedDB（v2 简化为 sessionStorage 也行）
  let currentPdfBlobUrl=null;
  function loadPDFView(){
    const area=document.getElementById('pdfArea');
    if(!area)return;
    area.innerHTML='<p style="color:var(--text2)">加载中…</p>';
    const s=getSettings();
    // 优先使用上次保存的 PDF（sessionStorage）
    try{
      const dataUrl=sessionStorage.getItem('engPdf');
      if(dataUrl){
        area.innerHTML='<iframe class="pdf-viewer" src="'+dataUrl+'#toolbar=1"></iframe>';
        return;
      }
    }catch(e){}
    // 尝试加载默认 data/教材.pdf
    fetch('data/教材.pdf',{method:'HEAD'}).then(resp=>{
      if(resp.ok){
        area.innerHTML='<iframe class="pdf-viewer" src="data/教材.pdf#toolbar=1"></iframe>';
      }else{
        area.innerHTML=uploadZone();
      }
    }).catch(()=>{
      area.innerHTML=uploadZone();
    });
  }
  function uploadZone(){
    return '<div class="upload-zone" id="uploadZone" style="cursor:pointer">'+
      '<div style="font-size:42px;margin-bottom:8px">📄</div>'+
      '<p>点击上传 PDF 教材</p>'+
      '<p style="font-size:12px;margin-top:4px">或将 PDF 放入 <code>E:\\WorkBuddy File\\data\\教材.pdf</code> 浏览器自动加载</p>'+
    '</div>';
  }
  function uploadPDF(e){
    const file=e.target.files[0];
    if(!file)return;
    if(file.size>50*1024*1024){App.showToast('文件过大','PDF 不超过 50MB','⚠️');return;}
    App.showToast('上传中','正在处理 PDF…');
    const r=new FileReader();
    r.onload=function(){
      try{
        sessionStorage.setItem('engPdf',r.result);
        const s=getSettings();
        s.pdfName=file.name;
        Store.set('englishSettings',s);
        const area=document.getElementById('pdfArea');
        if(area)area.innerHTML='<iframe class="pdf-viewer" src="'+r.result+'#toolbar=1"></iframe>';
        App.showToast('上传成功','教材已保存 ✨');
      }catch(err){
        App.showToast('上传失败','文件过大或浏览器存储受限','⚠️');
      }
    };
    r.readAsDataURL(file);
    e.target.value='';
  }

  /* ===== 音频 ===== */
  function searchBilibili(){
    const s=getSettings();
    const q=encodeURIComponent((s.textbook||'英语教材')+' 第'+s.currentLesson+'课 音频');
    window.open('https://search.bilibili.com/all?keyword='+q,'_blank');
    App.showToast('已跳转 B 站','搜索：'+(s.textbook||'英语')+' 第'+s.currentLesson+'课');
  }
  function playAudio(){
    const url=document.getElementById('audioUrl').value.trim();
    if(!url){App.showToast('请输入链接','或选择本地音频文件','💡');return;}
    const p=document.getElementById('audioPlayer');
    p.src=url;
    p.style.display='block';
    p.play().catch(err=>{
      App.showToast('播放失败','可能是跨域限制或链接无效：'+err.message,'⚠️');
    });
  }
  function uploadAudio(e){
    const file=e.target.files[0];
    if(!file)return;
    if(currentPdfBlobUrl){URL.revokeObjectURL(currentPdfBlobUrl);currentPdfBlobUrl=null;}
    currentPdfBlobUrl=URL.createObjectURL(file);
    const p=document.getElementById('audioPlayer');
    p.src=currentPdfBlobUrl;
    p.style.display='block';
    p.play().catch(()=>{});
    e.target.value='';
  }

  /* ===== AI 助手 ===== */
  function checkAISettings(){
    const el=document.getElementById('aiStatus');
    if(!el)return;
    if(!AI.isConfigured()){
      el.innerHTML='<div style="padding:10px 14px;background:var(--amber-bg);color:var(--amber);border-radius:10px;font-size:12px;margin-bottom:10px">⚠️ 尚未配置 API Key，AI 助手暂不可用。点击「API 设置」配置（支持 OpenAI / DeepSeek / 月之暗面 等）。</div>';
    }else{
      const s=AI.getSettings();
      el.innerHTML='<div style="padding:8px 14px;background:var(--green-bg);color:var(--green);border-radius:10px;font-size:12px;margin-bottom:10px">✓ 已配置：'+Utils.escapeHtml(s.apiModel)+' @ '+Utils.escapeHtml(s.apiBaseUrl.replace(/^https?:\/\//,'').slice(0,40))+'</div>';
    }
  }
  async function sendChat(){
    const inp=document.getElementById('chatInput');
    const msg=inp.value.trim();
    if(!msg)return;
    const box=document.getElementById('chatBox');
    inp.value='';inp.style.height='auto';
    box.insertAdjacentHTML('beforeend','<div class="chat-msg user"><span class="bubble">'+Utils.escapeHtml(msg)+'</span></div>');
    box.scrollTop=box.scrollHeight;

    if(!AI.isConfigured()){
      box.insertAdjacentHTML('beforeend','<div class="chat-msg ai"><span class="bubble">请先配置 API Key（点击「API 设置」）</span></div>');
      box.scrollTop=box.scrollHeight;
      return;
    }
    const s=getSettings();
    const history=getChatHistory();
    history.push({role:'user',content:msg});
    box.insertAdjacentHTML('beforeend','<div class="chat-msg ai" id="aiThinking"><span class="bubble">思考中...</span></div>');
    box.scrollTop=box.scrollHeight;
    try{
      const reply=await AI.englishTutor(history, s.currentLesson||1);
      document.getElementById('aiThinking').remove();
      box.insertAdjacentHTML('beforeend','<div class="chat-msg ai"><span class="bubble">'+Utils.escapeHtml(reply).replace(/\n/g,'<br>')+'</span></div>');
      box.scrollTop=box.scrollHeight;
      history.push({role:'assistant',content:reply});
      saveChatHistory(history);
    }catch(err){
      const t=document.getElementById('aiThinking');
      if(t)t.remove();
      box.insertAdjacentHTML('beforeend','<div class="chat-msg ai"><span class="bubble">⚠️ '+Utils.escapeHtml(err.message)+'</span></div>');
      box.scrollTop=box.scrollHeight;
    }
  }

  Modules.english={render,init,changeLesson,saveSettings,searchBilibili,playAudio,sendChat,checkAISettings};
})();
