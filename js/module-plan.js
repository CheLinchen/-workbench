/* =====================================================================
 * module-plan.js - 每日计划模块
 * 特性：5 个预设任务、每任务 resetDaily 开关、勾选/新增/删除/进度
 * 依赖：core (Store / Toast / renderModule)
 * ===================================================================*/
(function(){
  'use strict';

  const PRESETS=[
    {text:'BIBLE',deco:'🙏',resetDaily:true,preset:true},
    {text:'米诺地尔',deco:'💊',resetDaily:true,preset:true},
    {text:'运动',deco:'🏃',resetDaily:true,preset:true},
    {text:'阅读',deco:'📚',resetDaily:true,preset:true},
    {text:'英语学习',deco:'🔤',resetDaily:true,preset:true}
  ];

  function getData(){
    return App.ensureTodayPlan();
  }
  function saveData(d){Store.set('plan:'+Utils.today(),d);}

  function render(c){
    const data=getData();
    const tasks=data.tasks;
    const done=tasks.filter(t=>t.done).length;
    const total=tasks.length;
    const pct=total?Math.round(done/total*100):0;

    // 进度条
    c.insertAdjacentHTML('beforeend',
      '<div class="plan-progress">'+
        '<div><div class="pg-num">'+done+'</div><div class="pg-slash">/'+total+'</div></div>'+
        '<div class="pg-bar">'+
          '<div class="pg-track"><div class="pg-fill" style="width:'+pct+'%"></div></div>'+
          '<div class="pg-pct">已完成 '+pct+'%</div>'+
        '</div>'+
        '<div class="pg-label">今日待办</div>'+
      '</div>');

    // 任务列表
    c.insertAdjacentHTML('beforeend','<div id="planTaskList"></div>');
    const listEl=document.getElementById('planTaskList');
    tasks.forEach(t=>{
      const deco=t.deco||(PRESETS.find(p=>p.text===t.text)||{}).deco||'⭐';
      const isPreset=!!t.preset;
      listEl.insertAdjacentHTML('beforeend',
        '<div class="task-card'+(t.done?' done':'')+'" data-id="'+t.id+'">'+
          (!isPreset?'<button class="tc-del" data-del="'+t.id+'" title="删除">✕</button>':'')+
          '<div class="tc-deco">'+deco+'</div>'+
          '<div class="tc-left">'+
            '<div class="tc-name">'+Utils.escapeHtml(t.text)+'</div>'+
            '<div class="tc-sub">'+
              (isPreset?'<span class="preset-tag">预设</span>':'<span class="preset-tag" style="background:var(--blue-bg);color:var(--blue)">自定义</span>')+
              '<span class="reset-switch'+(t.resetDaily?' on':'')+'" data-reset="'+t.id+'" title="每日重置">'+
                '<span class="dot"></span>'+(t.resetDaily?'每日重置':'永久保留')+
              '</span>'+
              (t.done?'<span style="color:var(--green)">✓ 已完成</span>':'<span>待完成</span>')+
            '</div>'+
          '</div>'+
          '<div class="tc-check'+(t.done?' checked':'')+'" data-check="'+t.id+'" title="点击切换完成"></div>'+
        '</div>');
    });

    // 添加自定义任务
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div style="font-size:13px;color:var(--text2);margin-bottom:8px">＋ 添加新任务（默认每日重置，可点击任务上的"每日重置"切换为"永久保留"）</div>'+
        '<div class="add-task-row">'+
          '<input type="text" id="newTaskInput" placeholder="输入新任务名称…" maxlength="40">'+
          '<button class="btn" id="btnAddTask">添加</button>'+
        '</div>'+
      '</div>');

    // 事件
    listEl.querySelectorAll('[data-check]').forEach(el=>{
      el.addEventListener('click',e=>{e.stopPropagation();toggle(el.getAttribute('data-check'));});
    });
    listEl.querySelectorAll('[data-del]').forEach(el=>{
      el.addEventListener('click',e=>{e.stopPropagation();del(el.getAttribute('data-del'));});
    });
    listEl.querySelectorAll('[data-reset]').forEach(el=>{
      el.addEventListener('click',e=>{e.stopPropagation();toggleReset(el.getAttribute('data-reset'));});
    });
    document.getElementById('btnAddTask').onclick=add;
    document.getElementById('newTaskInput').addEventListener('keydown',e=>{
      if(e.key==='Enter')add();
    });
  }

  function init(){}

  function toggle(id){
    const data=getData();
    const t=data.tasks.find(x=>x.id===id);
    if(!t)return;
    t.done=!t.done;
    t.checkedAt=t.done?Utils.nowTime():'';
    saveData(data);
    // 联动：勾选「运动/阅读/英语学习」时给出提示，但不强写其他模块
    App.renderModule();
  }
  function del(id){
    const data=getData();
    const t=data.tasks.find(x=>x.id===id);
    if(!t)return;
    if(t.preset){App.showToast('预设任务不可删除','如不需要可取消勾选','💡');return;}
    if(!confirm('确认删除「'+t.text+'」？'))return;
    data.tasks=data.tasks.filter(x=>x.id!==id);
    saveData(data);
    App.renderModule();
  }
  function add(){
    const inp=document.getElementById('newTaskInput');
    if(!inp)return;
    const v=inp.value.trim();
    if(!v){App.showToast('请输入任务名','内容不能为空','💡');return;}
    if(v.length>40){App.showToast('任务名过长','最多 40 字','💡');return;}
    const data=getData();
    // 重名检测
    if(data.tasks.some(t=>t.text===v)){App.showToast('任务已存在','换个名字试试','💡');return;}
    data.tasks.push({
      id:Utils.uid(),
      text:v,
      deco:'⭐',
      done:false,
      resetDaily:true,
      preset:false,
      createdAt:Utils.nowTime()
    });
    saveData(data);
    inp.value='';
    App.renderModule();
  }
  function toggleReset(id){
    const data=getData();
    const t=data.tasks.find(x=>x.id===id);
    if(!t)return;
    t.resetDaily=!t.resetDaily;
    saveData(data);
    App.renderModule();
  }

  Modules.plan={render,init,toggle,del,add,toggleReset,PRESETS};
})();
