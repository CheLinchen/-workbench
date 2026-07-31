/* =====================================================================
 * ai.js - AI 集成层（OpenAI 兼容）
 * 职责：共享配置管理、3 类调用（日记回应 / 日记总结 / 英语助手）、
 *       错误处理（统一 Toast）
 * 依赖：core (Store / Toast)
 * ===================================================================*/
(function(global){
  'use strict';

  const DEFAULTS={
    apiBaseUrl:'https://api.openai.com/v1',
    apiKey:'',
    apiModel:'gpt-4o-mini'
  };

  const SYSTEM_DIARY_REPLY='你是我的日记伴侣。我会随时告诉你今天发生的事、心情、灵感碎片。请用一句简短温暖的话回应（不超过 20 字），不要总结、不要分析，只是陪伴。';
  const SYSTEM_DIARY_SUMMARY='你是我的日记整理助手。读取我一天中发给你的所有内容碎片（生活片段、心情、灵感想法），按以下 JSON 结构整理输出（只返回合法 JSON，不加 markdown 围栏）：\n{\n  "happened": "今天发生了什么（2-3 段流畅叙述，保留我原始用「」引用的文字不得改动）",\n  "mood": "今天心情如何（1-2 句描述）",\n  "inspiration": "今天有哪些灵感/想法/要点（分点列出，没有就写「无」）",\n  "followup": "接下来要去跟进的事（分点列出，没有就写「无」）",\n  "poem": "用一句诗词或歌词作为今天的总结（中文）"\n}\n要求：行文清晰流畅，保留原始事实，不要捏造。';
  const SYSTEM_ENGLISH_TUTOR='你是我的英语学习助手。基于我正在学习的英语教材（用户会告诉你教材名和当前课次），回答我的英语学习问题。默认用中文回答；当涉及语法、词汇解释时给出英文例句。回答简洁清晰。';

  function getSettings(){
    return Object.assign({}, DEFAULTS, Store.get('aiSettings',{}));
  }
  function saveSettings(s){
    Store.set('aiSettings',{
      apiBaseUrl:(s.apiBaseUrl||DEFAULTS.apiBaseUrl).trim(),
      apiKey:(s.apiKey||'').trim(),
      apiModel:(s.apiModel||DEFAULTS.apiModel).trim()
    });
  }
  function isConfigured(){
    const s=getSettings();
    return !!(s.apiKey && s.apiBaseUrl && s.apiModel);
  }

  /** 通用 chat：messages 数组，可选 system 覆盖 */
  async function chat(messages, system, opts){
    opts=opts||{};
    const s=getSettings();
    if(!s.apiKey){App.showToast('请先配置 API Key','点击「AI 设置」填写 API Key','⚠️');throw new Error('no_api_key');}
    if(!s.apiBaseUrl){App.showToast('API 地址为空','请在 AI 设置中填写完整','⚠️');throw new Error('no_api_url');}
    const ctrl=new AbortController();
    const tmo=setTimeout(()=>ctrl.abort(), opts.timeout||30000);
    const finalMessages=[];
    if(system)finalMessages.push({role:'system',content:system});
    finalMessages.push(...messages);
    try{
      const resp=await fetch(s.apiBaseUrl.replace(/\/$/,'')+'/chat/completions',{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'Authorization':'Bearer '+s.apiKey
        },
        body:JSON.stringify({
          model:s.apiModel,
          messages:finalMessages,
          temperature:opts.temperature!=null?opts.temperature:0.7,
          ...(opts.json?{response_format:{type:'json_object'}}:{})
        }),
        signal:ctrl.signal
      });
      clearTimeout(tmo);
      if(!resp.ok){
        const txt=await resp.text().catch(()=>resp.statusText);
        if(resp.status===401)throw new Error('401: API Key 无效或已过期');
        if(resp.status===429)throw new Error('429: 请求过快或配额超限，稍后再试');
        if(resp.status===403)throw new Error('403: 拒绝访问 - '+txt.slice(0,80));
        if(resp.status>=500)throw new Error(resp.status+': 服务端错误 - '+txt.slice(0,80));
        throw new Error(resp.status+': '+txt.slice(0,120));
      }
      const data=await resp.json();
      const content=data.choices&&data.choices[0]?data.choices[0].message.content:'';
      if(!content)throw new Error('返回内容为空');
      return content;
    }catch(e){
      clearTimeout(tmo);
      if(e.name==='AbortError')throw new Error('请求超时（30s）');
      if(e.message.indexOf('Failed to fetch')>=0||e.message.indexOf('NetworkError')>=0){
        throw new Error('网络错误 - 请检查 API 地址与跨域（CORS）设置');
      }
      throw e;
    }
  }

  /** 1. 日记伴侣：一句温暖回应 */
  async function diaryReply(fragment){
    const content=await chat(
      [{role:'user',content:fragment}],
      SYSTEM_DIARY_REPLY,
      {temperature:0.9, timeout:20000}
    );
    return content.trim();
  }

  /** 2. 日记总结：返回 JSON */
  async function diarySummary(entries){
    // entries: [{time, content}, ...] 当日所有用户碎片
    const userContent='以下是我今天发给你的所有内容（按时间顺序）：\n\n'+
      entries.map(e=>'【'+e.time+'】'+e.content).join('\n\n')+
      '\n\n请按要求返回严格 JSON。';
    let content=await chat(
      [{role:'user',content:userContent}],
      SYSTEM_DIARY_SUMMARY,
      {temperature:0.5, timeout:60000, json:true}
    );
    // 尝试解析
    return _parseDiarySummary(content);
  }

  function _parseDiarySummary(content){
    // 1) 严格 JSON
    try{return JSON.parse(content);}catch(e){}
    // 2) 围栏 JSON
    const m=content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if(m){
      try{return JSON.parse(m[1].trim());}catch(e){}
    }
    // 3) 容错：截取首个 { 到最后一个 }
    const first=content.indexOf('{');
    const last=content.lastIndexOf('}');
    if(first>=0 && last>first){
      try{return JSON.parse(content.slice(first,last+1));}catch(e){}
    }
    // 4) 降级：原样显示
    return {happened:content, mood:'',inspiration:'',followup:'',poem:'',_raw:true};
  }

  /** 3. 英语学习助手：基于历史消息 */
  async function englishTutor(history, lesson){
    const sys=SYSTEM_ENGLISH_TUTOR+' 当前学习进度：第 '+lesson+' 课。';
    return await chat(history, sys, {temperature:0.6, timeout:45000});
  }

  /** AI 设置弹窗 */
  function openSettings(){
    const s=getSettings();
    App.showModal('🤖 AI 助手设置',
      '<div style="font-size:12px;color:var(--text2);margin-bottom:10px">支持 OpenAI 兼容格式 API（OpenAI / DeepSeek / 月之暗面 等）。Key 仅保存在本地浏览器，不会上传。</div>'+
      '<div class="settings-row"><label>API 地址</label><input type="text" id="aiApiUrl" value="'+Utils.escapeHtml(s.apiBaseUrl)+'" placeholder="https://api.openai.com/v1"></div>'+
      '<div class="settings-row"><label>API Key</label><input type="text" id="aiApiKey" value="'+Utils.escapeHtml(s.apiKey)+'" placeholder="sk-..."></div>'+
      '<div class="settings-row"><label>模型</label><input type="text" id="aiApiModel" value="'+Utils.escapeHtml(s.apiModel)+'" placeholder="gpt-4o-mini / deepseek-chat 等"></div>'+
      '<div style="display:flex;gap:10px;margin-top:14px">'+
        '<button class="btn" onclick="AI._saveSettings()">保存</button>'+
        '<button class="btn btn-outline" onclick="AI.testConnection()">测试连接</button>'+
        '<button class="btn btn-outline" onclick="App.closeModal()">取消</button>'+
      '</div>'+
      '<div id="aiTestResult" style="margin-top:10px;font-size:12px"></div>'
    );
  }
  function _saveSettings(){
    const url=document.getElementById('aiApiUrl').value.trim();
    const key=document.getElementById('aiApiKey').value.trim();
    const model=document.getElementById('aiApiModel').value.trim();
    if(!url||!key){App.showToast('请填写完整','API 地址和 Key 必填','⚠️');return;}
    saveSettings({apiBaseUrl:url,apiKey:key,apiModel:model||DEFAULTS.apiModel});
    App.closeModal();
    App.showToast('已保存','AI 设置已更新 ✨');
  }
  async function testConnection(){
    const out=document.getElementById('aiTestResult');
    out.innerHTML='<span style="color:var(--text2)">测试中...</span>';
    try{
      const reply=await chat(
        [{role:'user',content:'说"OK"即可'}],
        'You are a connection test. Reply with exactly: OK',
        {temperature:0, timeout:15000}
      );
      out.innerHTML='<span style="color:var(--green)">✓ 连接成功！AI 回复：'+Utils.escapeHtml(reply.slice(0,80))+'</span>';
    }catch(e){
      out.innerHTML='<span style="color:var(--red)">✗ '+Utils.escapeHtml(e.message)+'</span>';
    }
  }

  global.AI={
    getSettings, saveSettings, isConfigured,
    chat, diaryReply, diarySummary, englishTutor,
    openSettings, _saveSettings, testConnection
  };
})(window);
