/* =====================================================================
 * core.js - 工作台核心层
 * 职责：存储层、工具函数、hash 路由、Toast/Modal、通知、主题、导入导出、
 *       首次引导、20:00 提醒、每日 rollover、初始化
 * 依赖：无
 * ===================================================================*/
(function(global){
  'use strict';

  /* ====== 工具函数 ====== */
  const Utils = {
    today(){
      const d=new Date();
      return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    },
    nowTime(){
      const d=new Date();
      return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
    },
    timeOnly(){
      const d=new Date();
      return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
    },
    formatDateCN(d){
      const dt=new Date(d);
      const w=['日','一','二','三','四','五','六'][dt.getDay()];
      return dt.getFullYear()+'年'+(dt.getMonth()+1)+'月'+dt.getDate()+'日 星期'+w;
    },
    uid(){
      return Date.now().toString(36)+Math.random().toString(36).slice(2,7);
    },
    escapeHtml(s){
      if(!s)return '';
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    },
    formatYuan(n){
      const v=Number(n||0);
      return '¥'+v.toFixed(2);
    },
    fmtTime(sec){
      const m=Math.floor(sec/60),s=Math.max(0,sec%60);
      return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
    }
  };

  /* ====== 农历/节气 ====== */
  const LUNAR_INFO=[0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,0x06ca0,0x0b550,0x15355,0x04da0,0x0a5d0,0x14573,0x052d0,0x0a9a8,0x0e950,0x06aa0,0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b5a0,0x195a6,0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x05ac0,0x0ab60,0x096d5,0x092e0,0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0];
  const LUNAR_MONTH=['正','二','三','四','五','六','七','八','九','十','冬','腊'];
  const LUNAR_DAY=['初一','初二','初三','初四','初五','初六','初七','初八','初九','初十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十','廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];
  const SOLAR_TERMS={'1-5':'小寒','1-20':'大寒','2-4':'立春','2-19':'雨水','3-5':'惊蛰','3-20':'春分','4-5':'清明','4-20':'谷雨','5-6':'立夏','5-21':'小满','6-6':'芒种','6-21':'夏至','7-7':'小暑','7-23':'大暑','8-8':'立秋','8-23':'处暑','9-8':'白露','9-23':'秋分','10-8':'寒露','10-24':'霜降','11-8':'立冬','11-22':'小雪','12-7':'大雪','12-22':'冬至'};
  const HOLIDAYS={'1-1':'元旦','2-14':'情人节','3-8':'妇女节','4-4':'清明','5-1':'劳动节','5-4':'青年节','6-1':'儿童节','8-1':'建军节','9-10':'教师节','10-1':'国庆节','12-25':'圣诞节'};

  function getLunarInfo(year,month,day){
    if(year<1900||year>2099)return{month:'',day:''};
    try{
      const baseDate=new Date(1900,0,31);
      const objDate=new Date(year,month-1,day);
      let offset=Math.floor((objDate-baseDate)/86400000);
      let lunarYear=1900,temp=0;
      for(let i=1900;i<2100&&offset>0;i++){
        temp=LUNAR_INFO[i-1900]||0;
        let daysInYear=0;
        if(temp&0xffff){
          daysInYear=(temp&0x10000)?30:29;
          for(let m=0;m<12;m++)daysInYear+=((temp>>(16-m))&1)?30:29;
        }
        offset-=daysInYear;lunarYear++;
      }
      if(offset<0){offset+=temp||0;lunarYear--;}
      const lunarData=LUNAR_INFO[lunarYear-1900]||0;
      let leapMonth=(lunarData>>16)&0xf,isLeap=false,lunarMonth=1,lunarDay=offset+1;
      for(let m=0;m<12&&lunarDay>0;m++){
        const dm=((lunarData>>(16-m))&1)?30:29;
        if(leapMonth>0&&m===leapMonth&&!isLeap){
          lunarDay-=dm;isLeap=true;
          if(lunarDay<=0){lunarDay+=dm;break;}
        }else{
          lunarDay-=dm;
          if(lunarDay<=0){lunarDay+=dm;lunarMonth=m+1;break;}
        }
      }
      if(lunarDay>30){lunarMonth++;lunarDay-=30;}
      return {month:LUNAR_MONTH[lunarMonth-1]||'',day:LUNAR_DAY[lunarDay-1]||''};
    }catch(e){return{month:'',day:''};}
  }
  function getSolarTerm(month,day){return SOLAR_TERMS[month+'-'+day]||'';}
  function getHoliday(month,day){return HOLIDAYS[month+'-'+day]||'';}

  /* ====== 存储层 ====== */
  const Store = {
    PREFIX:'wb:',
    get(key,def){
      try{
        const v=localStorage.getItem(this.PREFIX+key);
        return v?JSON.parse(v):def;
      }catch(e){return def;}
    },
    set(key,val){
      try{localStorage.setItem(this.PREFIX+key,JSON.stringify(val));return true;}
      catch(e){console.error('存储失败',e);return false;}
    },
    remove(key){localStorage.removeItem(this.PREFIX+key);},
    getAll(){
      const data={};
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);
        if(k&&k.startsWith(this.PREFIX)){
          try{data[k.slice(this.PREFIX.length)]=JSON.parse(localStorage.getItem(k));}catch(e){}
        }
      }
      return data;
    },
    setAll(data){
      Object.keys(data).forEach(k=>{
        try{localStorage.setItem(this.PREFIX+k,JSON.stringify(data[k]));}catch(e){}
      });
    },
    clearAll(){
      const keys=[];
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);
        if(k&&k.startsWith(this.PREFIX))keys.push(k);
      }
      keys.forEach(k=>localStorage.removeItem(k));
    }
  };

  /* ====== 导出/导入 ====== */
  function exportData(){
    const data=Store.getAll();
    data._exportTime=Utils.nowTime();
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='工作台数据-'+Utils.today().replace(/-/g,'')+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    App.showToast('导出成功','数据已下载到本地 📥');
  }
  function importData(file){
    if(!file)return;
    const r=new FileReader();
    r.onload=function(){
      try{
        const data=JSON.parse(r.result);
        App.showModal('确认导入','即将覆盖现有数据 '+Object.keys(data).length+' 项，无法撤销。继续吗？',
          '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">'+
          '<button class="btn btn-outline" onclick="App.closeModal()">取消</button>'+
          '<button class="btn" onclick="App._doImport(\''+r.result.replace(/'/g,"\\'").slice(0,200000)+'\')">确认覆盖</button></div>'
        );
        // 直接暂存到 sessionStorage 供 doImport 使用
        sessionStorage.setItem('_importPayload',r.result);
      }catch(err){
        App.showToast('导入失败','文件格式错误：'+err.message);
      }
    };
    r.readAsText(file);
  }
  function doImport(payloadStr){
    try{
      const data=JSON.parse(payloadStr);
      Store.clearAll();
      Store.setAll(data);
      App.closeModal();
      App.showToast('导入成功','页面即将刷新 ✨');
      setTimeout(()=>location.reload(),1200);
    }catch(e){
      App.showToast('导入失败',e.message);
    }
  }

  /* ====== Toast / Modal / 通知 ====== */
  function showToast(title,body,duration){
    const t=document.createElement('div');
    t.className='toast';
    t.innerHTML='<button class="toast-close" onclick="this.parentNode.remove()">✕</button>'+
      '<div class="toast-title">'+Utils.escapeHtml(title)+'</div>'+
      '<div class="toast-body">'+Utils.escapeHtml(body||'')+'</div>';
    document.body.appendChild(t);
    setTimeout(()=>{t.style.transition='opacity .4s';t.style.opacity='0';setTimeout(()=>t.remove(),400);},duration||5500);
  }
  function showModal(title,body){
    closeModal();
    const o=document.createElement('div');
    o.className='modal-overlay';
    o.id='modalOverlay';
    o.innerHTML='<div class="modal"><button class="close-btn" onclick="App.closeModal()">✕</button><h3>'+Utils.escapeHtml(title)+'</h3>'+body+'</div>';
    o.addEventListener('click',e=>{if(e.target===o)closeModal();});
    document.body.appendChild(o);
  }
  function closeModal(){
    const o=document.getElementById('modalOverlay');
    if(o)o.remove();
  }
  function notifyBrowser(title,body){
    if('Notification' in window && Notification.permission==='granted'){
      try{new Notification(title,{body,icon:'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj48Y2lyY2xlIGN4PSI1MCIgY3k9IjUwIiByPSI0NSIgZmlsbD0iIzIyZDNlZSIvPjwvc3ZnPg=='});}catch(e){}
    }
  }
  function requestNotifyPerm(){
    if('Notification' in window && Notification.permission==='default'){
      Notification.requestPermission().catch(()=>{});
    }
  }

  /* ====== 主题 ====== */
  function applyTheme(theme){
    document.documentElement.setAttribute('data-theme',theme);
    const btn=document.getElementById('btnTheme');
    if(btn)btn.textContent=theme==='dark'?'☀️ 浅色':'🌓 主题';
  }
  function toggleTheme(){
    const cur=document.documentElement.getAttribute('data-theme')||'light';
    const next=cur==='dark'?'light':'dark';
    Store.set('theme',next);
    applyTheme(next);
  }

  /* ====== 路由 ====== */
  const MODULES=[
    {id:'plan',icon:'📋',name:'每日计划'},
    {id:'inspire',icon:'✨',name:'灵感记录'},
    {id:'reading',icon:'📖',name:'每日阅读'},
    {id:'english',icon:'🔤',name:'英语学习'},
    {id:'finance',icon:'💰',name:'收支记账'}
  ];
  const Modules = {};  // 业务模块注册表（由各 module-*.js 填充）
  let currentModule='plan';

  function renderNav(){
    const el=document.getElementById('navList');
    if(!el)return;
    el.innerHTML=MODULES.map(m=>
      '<div class="nav-item'+(m.id===currentModule?' active':'')+'" data-id="'+m.id+'">'+
      '<span class="icon">'+m.icon+'</span><span>'+m.name+'</span></div>'
    ).join('');
    el.querySelectorAll('.nav-item').forEach(item=>{
      item.addEventListener('click',()=>navigate(item.getAttribute('data-id')));
    });
  }
  function navigate(id){
    if(!MODULES.find(m=>m.id===id))return;
    currentModule=id;
    // 星河页 / 离开星河页时通知相关模块
    const prev=document.body.classList.contains('galaxy-active');
    const nextGalaxy=id==='inspire';
    if(prev && !nextGalaxy){document.body.classList.remove('galaxy-active');if(Modules.inspire&&Modules.inspire.deactivateGalaxy)Modules.inspire.deactivateGalaxy();}
    if(!prev && nextGalaxy){document.body.classList.add('galaxy-active');}
    renderNav();
    renderModule();
    if(window.location.hash!=='#/'+id)history.replaceState(null,'','#/'+id);
    requestNotifyPerm();
  }
  function renderModule(){
    const c=document.getElementById('content');
    if(!c)return;
    const m=MODULES.find(x=>x.id===currentModule);
    if(!m)return;
    c.innerHTML='<div class="page-header"><h2>'+m.icon+' '+m.name+'</h2><div class="sub">'+Utils.formatDateCN(Utils.today())+'</div></div>';
    const mod=Modules[currentModule];
    if(mod){
      try{mod.render(c);mod.init&&mod.init(c);}
      catch(e){console.error('模块渲染失败',e);c.insertAdjacentHTML('beforeend','<div class="card" style="color:var(--red)">⚠️ '+Utils.escapeHtml(e.message)+'</div>');}
    }
  }

  /* ====== 每日 rollover：取最近一日 plan 克隆 ====== */
  function ensureTodayPlan(){
    const today=Utils.today();
    const key='plan:'+today;
    const todayData=Store.get(key,null);
    if(todayData)return todayData;

    // 找最近一日的 plan
    let latestDate=null,latestData=null;
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k && k.startsWith(Store.PREFIX+'plan:') && k!==Store.PREFIX+key){
        const d=k.slice((Store.PREFIX+'plan:').length);
        if(!latestDate || d>latestDate){latestDate=d;}
      }
    }
    const PRESETS=[
      {text:'BIBLE',deco:'🙏',resetDaily:true,preset:true},
      {text:'米诺地尔',deco:'💊',resetDaily:true,preset:true},
      {text:'运动',deco:'🏃',resetDaily:true,preset:true},
      {text:'阅读',deco:'📚',resetDaily:true,preset:true},
      {text:'英语学习',deco:'🔤',resetDaily:true,preset:true}
    ];
    if(latestDate){
      latestData=Store.get('plan:'+latestDate,null);
    }
    let tasks=[];
    if(latestData && Array.isArray(latestData.tasks)){
      tasks=latestData.tasks.map(t=>{
        const copy={...t,id:Utils.uid()};
        if(copy.resetDaily)copy.done=false;       // 每日重置 → 清 done
        return copy;
      });
    }else{
      tasks=PRESETS.map(p=>({id:Utils.uid(),text:p.text,deco:p.deco,done:false,resetDaily:true,preset:true}));
    }
    const data={tasks};
    Store.set(key,data);
    return data;
  }

  /* ====== 20:00 提醒 ====== */
  let lastReminderDate='';
  function checkReminders(){
    const now=new Date();
    const h=now.getHours(),m=now.getMinutes();
    const t=Utils.today();
    if(h===20 && m<5 && lastReminderDate!==t){
      lastReminderDate=t;
      // 灵感
      const inspirations=Store.get('inspirations',[]).filter(i=>i.time && i.time.startsWith(t));
      if(inspirations.length===0){
        showToast('灵感提醒 ✨','今天还没有记录灵感哦，快写下你的奇思妙想吧！');
        notifyBrowser('灵感提醒','今天还没有记录灵感哦！');
      }
      // 阅读
      const reading=Store.get('reading:'+t,{completed:false});
      if(!reading.completed){
        showToast('阅读提醒 📖','今天还没有完成阅读打卡，坚持每天30分钟！');
        notifyBrowser('阅读提醒','今天还没完成阅读打卡！');
      }
    }
  }

  /* ====== 首次引导 ====== */
  const ONBOARDING_STEPS=[
    {emoji:'✨',title:'欢迎来到「我的工作台」',desc:'极简的个人专属空间，五个模块帮你打理每日生活、灵感与成长。',features:['每日计划 · 打卡坚持', '灵感记录 · 星河可视化', 'AI 伴侣 · 温暖日记']},
    {emoji:'📋',title:'每日计划',desc:'每天自动生成 5 个核心任务（BIBLE/米诺地尔/运动/阅读/英语学习），可自定义新增，每任务独立设置"每日重置"开关。',features:['勾选即完成 · 灰划线', '新增/删除自定义任务', '顶部实时进度']},
    {emoji:'🌌',title:'灵感记录 · 星河',desc:'每条灵感化作一颗光晕星辰，鼠标点击即可查看详情。亦可切换至「AI 日记模式」，让 AI 帮你梳理一整天的故事。',features:['Canvas 真实光晕效果', '自动布局 · 节点越大越近', 'AI 总结 4 模块日记+诗词']},
    {emoji:'📖',title:'每日阅读 · 30 分钟',desc:'倒计时器+环形进度，本月阅读日历绿/灰标记，达标后自动同步至灵感星河。专属「阅读心得」区域长期累积。',features:['开始/暂停/重置/提前打卡', '月度日历视图', '心得集自动汇集']},
    {emoji:'🔤',title:'英语学习',desc:'上传 PDF 教材，按课次学习；B 站搜索一键跳转音频；AI 助手随时答疑。',features:['PDF 内嵌浏览', '音频播放 (本地/B站直链)', 'AI 共用一份 Key']},
    {emoji:'💰',title:'收支记账',desc:'月/季/年区间切换，收入/支出双卡片，Chart.js 实时图表分析。',features:['区间总览 · 月/季/年', '柱状/折线图切换', '所有数据本地存储']}
  ];
  let onbStep=0;
  function showOnboarding(){
    if(Store.get('onboarded',false))return;
    const ov=document.createElement('div');
    ov.id='onboardingOverlay';
    ov.className='onboarding-overlay';
    document.body.appendChild(ov);
    renderOnboardingStep();
  }
  function renderOnboardingStep(){
    const ov=document.getElementById('onboardingOverlay');
    if(!ov)return;
    const step=ONBOARDING_STEPS[onbStep];
    ov.innerHTML='<div class="onboarding-card">'+
      '<div class="on-emoji">'+step.emoji+'</div>'+
      '<h2>'+step.title+'</h2>'+
      '<p>'+step.desc+'</p>'+
      '<ul class="on-features">'+step.features.map(f=>'<li>'+f+'</li>').join('')+'</ul>'+
      '<div class="onboarding-dots">'+ONBOARDING_STEPS.map((_,i)=>'<span class="dot'+(i===onbStep?' active':'')+'"></span>').join('')+'</div>'+
      '<div class="onboarding-buttons">'+
        (onbStep>0?'<button class="btn btn-outline" onclick="App.onbPrev()">‹ 上一步</button>':'')+
        (onbStep<ONBOARDING_STEPS.length-1?
          '<button class="btn" onclick="App.onbNext()">下一步 ›</button>':
          '<button class="btn" onclick="App.onbFinish()">🎉 开始使用</button>')+
        '<button class="btn btn-outline" onclick="App.onbSkip()">跳过</button>'+
      '</div></div>';
  }
  function onbNext(){if(onbStep<ONBOARDING_STEPS.length-1){onbStep++;renderOnboardingStep();}}
  function onbPrev(){if(onbStep>0){onbStep--;renderOnboardingStep();}}
  function onbSkip(){Store.set('onboarded',true);closeOnboarding();}
  function onbFinish(){
    Store.set('onboarded',true);
    closeOnboarding();
    requestNotifyPerm();
    showToast('欢迎 🎉','5 大模块已就绪，左侧导航随时切换');
  }
  function closeOnboarding(){
    const ov=document.getElementById('onboardingOverlay');
    if(ov)ov.remove();
  }

  /* ====== App 全局对象 ====== */
  const App = {
    Utils, Store, MODULES, Modules,
    navigate, renderModule, renderNav,
    showToast, showModal, closeModal,
    notifyBrowser, requestNotifyPerm,
    exportData, importData, doImport,
    applyTheme, toggleTheme,
    ensureTodayPlan,
    checkReminders,
    showOnboarding, onbNext, onbPrev, onbSkip, onbFinish,
    currentModule:()=>currentModule,
    getLunarInfo, getSolarTerm, getHoliday
  };

  global.App = App;
  global.Modules = Modules;
  global.Utils = Utils;
  global.Store = Store;

  /* ====== 初始化 ====== */
  function init(){
    // 主题（支持 ?theme=dark 调试）
    const themeParam=new URLSearchParams(location.search).get('theme');
    const theme=themeParam||Store.get('theme','light');
    if(themeParam)Store.set('theme',theme);
    applyTheme(theme);

    // 触发首次 rollover
    ensureTodayPlan();

    // 路由
    renderNav();
    const hash=window.location.hash.slice(2);
    const target=MODULES.find(m=>m.id===hash);
    if(target)currentModule=target.id;
    if(currentModule==='inspire')document.body.classList.add('galaxy-active');
    renderModule();

    // 全局按钮
    const btnTheme=document.getElementById('btnTheme');
    const btnExport=document.getElementById('btnExport');
    const btnImport=document.getElementById('btnImport');
    const importFile=document.getElementById('importFile');
    if(btnTheme)btnTheme.onclick=toggleTheme;
    if(btnExport)btnExport.onclick=exportData;
    if(btnImport)btnImport.onclick=()=>importFile&&importFile.click();
    if(importFile)importFile.onchange=e=>{if(e.target.files[0])importData(e.target.files[0]);e.target.value='';};

    // 首次引导（可被 ?skipOnboard=1 跳过，方便测试/截图）
    const skipOnboard=new URLSearchParams(location.search).get('skipOnboard')==='1';
    if(skipOnboard)Store.set('onboarded',true);
    setTimeout(()=>showOnboarding(),300);

    // 20:00 提醒
    checkReminders();
    setInterval(checkReminders,60000);

    // 路由 hash 变化
    window.addEventListener('hashchange',()=>{
      const h=window.location.hash.slice(2);
      if(h && h!==currentModule)navigate(h);
    });

    // 页面可见性
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible' && Modules.inspire && Modules.inspire.onVisible)Modules.inspire.onVisible();
    });
  }

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',init);
  }else{
    init();
  }
})(window);
