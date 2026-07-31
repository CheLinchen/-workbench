/* =====================================================================
 * module-reading.js - 每日阅读模块
 * 特性：30分钟倒计时 + 环形进度 + 提前打卡 + 书目/感想输入 +
 *       月历 + 点击日期查看详情 + 阅读心得集 + 自动同步星河
 * 依赖：core, module-inspire
 * ===================================================================*/
(function(){
  'use strict';

  // 计时器状态（持久化剩余秒数在 sessionStorage 以防刷新）
  const Timer = {
    total: 30*60,
    remaining: 30*60,
    running: false,
    interval: null,
    elapsedBeforePause: 0  // 已累计的分钟（用于刷新恢复）
  };

  function ringSVG(progress){
    const r=54, c=2*Math.PI*r;
    const offset=c*(1-Math.max(0,Math.min(1,progress)));
    return '<svg width="140" height="140">'+
      '<defs><linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">'+
        '<stop offset="0%" stop-color="var(--primary)"/>'+
        '<stop offset="100%" stop-color="var(--primary-light)"/>'+
      '</linearGradient></defs>'+
      '<circle cx="70" cy="70" r="'+r+'" fill="none" stroke="var(--border-solid)" stroke-width="8"/>'+
      '<circle cx="70" cy="70" r="'+r+'" fill="none" stroke="url(#ringGrad)" stroke-width="8" stroke-linecap="round" '+
        'stroke-dasharray="'+c.toFixed(1)+'" stroke-dashoffset="'+offset.toFixed(1)+'" style="transition:stroke-dashoffset .5s"/>'+
      '</svg>';
  }

  function restoreTimerState(){
    try{
      const saved=sessionStorage.getItem('readingTimer');
      if(saved){
        const o=JSON.parse(saved);
        Timer.total=o.total||30*60;
        Timer.remaining=typeof o.remaining==='number'?o.remaining:Timer.total;
        Timer.elapsedBeforePause=o.elapsedBeforePause||0;
        // 刷新后不自动恢复 running 状态（避免后台跑 1s 误差）
      }
    }catch(e){}
  }
  function persistTimerState(){
    sessionStorage.setItem('readingTimer',JSON.stringify({
      total:Timer.total,
      remaining:Timer.remaining,
      elapsedBeforePause:Timer.elapsedBeforePause
    }));
  }

  function getData(){
    return Store.get('reading:'+Utils.today(),{minutes:0,book:'',notes:'',completed:false});
  }
  function saveData(d){Store.set('reading:'+Utils.today(),d);}

  function render(c){
    restoreTimerState();
    const data=getData();
    const minutes=computeMinutes(data,Timer);
    const progress=Math.min(minutes/30,1);

    // 目标卡片
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">📖 今日阅读目标 · 30 分钟</div>'+
        '<div class="ring-wrap">'+
          '<div class="ring-container" id="readingRing">'+ringSVG(progress)+
            '<div class="ring-text"><div class="num" id="readingRingNum">'+minutes+'/30</div><div class="label">分钟</div></div>'+
          '</div>'+
          '<div style="text-align:center;min-width:140px">'+
            '<div style="font-size:14px;color:var(--text2);margin-bottom:6px">今日阅读 '+minutes+'/30 分钟</div>'+
            (data.completed?
              '<span class="badge" style="background:var(--green-bg);color:var(--green)">✓ 已达标</span>':
              '<span class="badge" style="background:var(--amber-bg);color:var(--amber)">⏳ 进行中</span>')+
            '<div style="font-size:11px;color:var(--text3);margin-top:8px">'+Utils.formatDateCN(Utils.today())+'</div>'+
          '</div>'+
        '</div>'+
      '</div>');

    // 倒计时
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">⏱️ 专注计时器（30:00）</div>'+
        '<div class="timer-display" id="readingTimerDisplay">'+Utils.fmtTime(Timer.remaining)+'</div>'+
        '<div class="timer-controls">'+
          '<button class="btn" id="readingStartBtn">'+(Timer.running?'⏸ 暂停':'▶ 开始')+'</button>'+
          '<button class="btn btn-outline" id="readingResetBtn">↺ 重置</button>'+
          (data.completed?'':'<button class="btn btn-outline" id="readingEarlyBtn">提前完成打卡</button>')+
        '</div>'+
      '</div>');

    // 书目和感悟
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">📚 今日阅读</div>'+
        '<div style="margin-bottom:10px"><label style="font-size:12px;color:var(--text2)">书名</label>'+
          '<input type="text" id="readingBook" value="'+Utils.escapeHtml(data.book||'')+'" placeholder="正在读的书名…"></div>'+
        '<div style="margin-bottom:10px"><label style="font-size:12px;color:var(--text2)">所思所感</label>'+
          '<textarea id="readingNotes" rows="4" placeholder="今天读了什么？有什么感想？">'+Utils.escapeHtml(data.notes||'')+'</textarea></div>'+
        '<div style="display:flex;gap:10px;flex-wrap:wrap">'+
          '<button class="btn" id="btnSaveReading">💾 保存记录</button>'+
          '<button class="btn btn-outline" id="btnSyncToInspire">💫 同步至星河</button>'+
        '</div>'+
      '</div>');

    // 月历
    try{
      c.insertAdjacentHTML('beforeend',
        '<div class="card"><div class="card-title">🗓️ 阅读日历</div>'+
          renderCuteCalendar()+'</div>');
    }catch(e){
      console.error('日历渲染失败',e);
      c.insertAdjacentHTML('beforeend','<div class="card"><div class="card-title">🗓️ 阅读日历</div><div style="color:var(--text3);padding:20px;text-align:center">日历暂时无法显示</div></div>');
    }

    // 阅读心得集
    c.insertAdjacentHTML('beforeend', renderNotesSection());

    // 事件绑定
    document.getElementById('readingStartBtn').onclick=toggle;
    document.getElementById('readingResetBtn').onclick=reset;
    const early=document.getElementById('readingEarlyBtn');
    if(early)early.onclick=earlyCheckin;
    document.getElementById('btnSaveReading').onclick=saveNotes;
    document.getElementById('btnSyncToInspire').onclick=manualSyncToInspire;
    document.getElementById('readingBook').addEventListener('blur',saveNotes);
    document.getElementById('readingNotes').addEventListener('blur',saveNotes);
  }

  function init(){
    // 启动定时器更新（即使离开页面也可继续，但 UI 不刷新时不用更新）
    if(!Timer.interval){
      Timer.interval=setInterval(()=>{
        if(Timer.running){
          Timer.remaining--;
          if(Timer.remaining<=0){
            Timer.remaining=0;
            stopTimer();
            onTimerComplete();
          }
          persistTimerState();
          updateUI();
        }
      },1000);
    }
  }

  function computeMinutes(data, timer){
    let minutes=Math.max(data.minutes||0, timer.elapsedBeforePause||0);
    if(timer.remaining<timer.total){
      minutes=Math.max(minutes, Math.floor((timer.total-timer.remaining)/60));
    }
    return Math.min(minutes,30);
  }

  function startTimer(){
    if(Timer.running)return;
    Timer.running=true;
    updateUI();
  }
  function stopTimer(){
    Timer.running=false;
    // 累计
    const elapsed=Math.floor((Timer.total-Timer.remaining)/60);
    Timer.elapsedBeforePause=Math.max(Timer.elapsedBeforePause,elapsed);
    persistTimerState();
    updateUI();
  }
  function toggle(){
    if(Timer.running)stopTimer();
    else startTimer();
  }
  function reset(){
    if(!confirm('确认重置计时器？已计分钟数将清空。'))return;
    Timer.remaining=Timer.total;
    Timer.elapsedBeforePause=0;
    Timer.running=false;
    persistTimerState();
    App.renderModule();
  }

  function updateUI(){
    const data=getData();
    const minutes=computeMinutes(data,Timer);
    const progress=Math.min(minutes/30,1);
    const ring=document.getElementById('readingRing');
    if(ring)ring.innerHTML=ringSVG(progress);
    const num=document.getElementById('readingRingNum');
    if(num)num.textContent=minutes+'/30';
    const disp=document.getElementById('readingTimerDisplay');
    if(disp)disp.textContent=Utils.fmtTime(Timer.remaining);
    const btn=document.getElementById('readingStartBtn');
    if(btn)btn.innerHTML=Timer.running?'⏸ 暂停':'▶ 开始';
  }

  function saveElapsed(){
    if(Timer.remaining<Timer.total){
      const elapsed=Math.floor((Timer.total-Timer.remaining)/60);
      const data=getData();
      data.minutes=Math.max(data.minutes||0, elapsed);
      saveData(data);
    }
  }

  function onTimerComplete(){
    saveElapsed();
    const data=getData();
    data.minutes=30;
    data.completed=true;
    data.checkedInAt=Utils.nowTime();
    saveData(data);
    App.showToast('打卡成功 🎉','今日阅读 30 分钟目标已完成！');
    App.notifyBrowser('阅读打卡成功','今日 30 分钟阅读目标已完成！');
    // 同步到灵感
    if(data.notes){
      Modules.inspire.syncFromReading(data.book, data.notes, 30);
    }
    App.renderModule();
  }

  function earlyCheckin(){
    const data=getData();
    data.completed=true;
    data.checkedInAt=Utils.nowTime();
    if(data.minutes<30)data.minutes=30;
    saveData(data);
    App.showToast('打卡成功','已记录今日阅读达标 ✓');
    App.notifyBrowser('阅读打卡成功','今日阅读已达标！');
    if(data.notes){
      Modules.inspire.syncFromReading(data.book, data.notes, data.minutes);
    }
    App.renderModule();
  }

  function saveNotes(){
    const book=document.getElementById('readingBook');
    const notes=document.getElementById('readingNotes');
    if(!book||!notes)return;
    const data=getData();
    const newBook=book.value;
    const newNotes=notes.value;
    if(data.book===newBook && data.notes===newNotes)return; // 未变
    data.book=newBook;
    data.notes=newNotes;
    data.savedAt=Utils.nowTime();
    saveData(data);
    // 静默保存，不弹 toast（避免和打字冲突）
  }

  function manualSyncToInspire(){
    saveNotes();
    const data=getData();
    if(!data.notes){App.showToast('没有内容','先写点阅读感受再同步吧','💡');return;}
    Modules.inspire.syncFromReading(data.book,data.notes,data.minutes||0);
    App.showToast('已同步','阅读心得已存入灵感记录 ✨');
  }

  /* ===== 日历 ===== */
  function getCalState(){
    return Store.get('_cal_reading',{y:new Date().getFullYear(),m:new Date().getMonth()});
  }
  function shiftMonth(delta){
    const s=getCalState();
    s.m+=delta;if(s.m<0){s.m=11;s.y--;}if(s.m>11){s.m=0;s.y++;}
    Store.set('_cal_reading',s);
    App.renderModule();
  }
  function goToday(){
    Store.set('_cal_reading',{y:new Date().getFullYear(),m:new Date().getMonth()});
    App.renderModule();
  }
  function renderCuteCalendar(){
    const todayStr=Utils.today();
    const {y,m}=getCalState();
    const firstDay=new Date(y,m,1).getDay();
    const daysInMonth=new Date(y,m+1,0).getDate();
    const prevDays=new Date(y,m,0).getDate();

    let html='<div class="cute-cal">'+
      '<div class="cute-cal-nav">'+
        '<button class="cc-arrow" data-prev>‹</button>'+
        '<span class="cc-month">'+y+'年'+(m+1)+'月</span>'+
        '<button class="cc-arrow" data-next>›</button>'+
        '<button class="cc-today-btn" data-today>今</button></div>'+
      '<div class="cc-week">';
    ['一','二','三','四','五','六','日'].forEach((d,i)=>{
      html+='<div'+(i>=5?' class="wkend"':'')+'>'+d+'</div>';
    });
    html+='</div><div class="cc-grid">';

    const startPad=(firstDay===0?6:firstDay-1);
    for(let i=startPad-1;i>=0;i--){
      const d=prevDays-i;
      const pm=m===0?11:m-1;const py=m===0?y-1:y;
      const lunar=getLunarInfo(py,pm+1,d);
      html+='<div class="cc-cell other-month"><div class="cc-day-num">'+d+'</div><div class="cc-lunar">'+lunar.day+'</div></div>';
    }
    for(let d=1;d<=daysInMonth;d++){
      const dateStr=y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
      const data=Store.get('reading:'+dateStr,{minutes:0,completed:false});
      const isDone=data.completed||(data.minutes||0)>=30;
      const isToday=dateStr===todayStr;
      const lunar=getLunarInfo(y,m+1,d);
      const term=getSolarTerm(m+1,d);
      const holiday=getHoliday(m+1,d);
      let cls='cc-cell';if(isToday)cls+=' is-today';if(isDone)cls+=' is-done';
      html+='<div class="'+cls+'" data-date="'+dateStr+'">'+
        '<div class="cc-day-num">'+d+'</div>'+
        '<div class="cc-lunar">'+(holiday||term||lunar.day)+'</div>'+
        (term?'<div class="cc-term">'+term+'</div>':'')+
        '</div>';
    }
    const totalCells=Math.ceil((startPad+daysInMonth)/7)*7;
    const nextCount=totalCells-startPad-daysInMonth;
    for(let i=1;i<=nextCount;i++){
      const nm=m===11?0:m+1;const ny=m===11?y+1:y;
      const lunar=getLunarInfo(ny,nm+1,i);
      html+='<div class="cc-cell other-month"><div class="cc-day-num">'+i+'</div><div class="cc-lunar">'+lunar.day+'</div></div>';
    }
    html+='</div></div>';
    html+='<div class="cc-cal-legend"><span class="lg-done">🟢 达标</span>　<span style="opacity:.6">⬜ 未达标</span>　<span class="lg-today">● 今天</span></div>';
    // 事件
    setTimeout(()=>{
      const prevBtn=document.querySelector('[data-prev]');
      const nextBtn=document.querySelector('[data-next]');
      const todayBtn=document.querySelector('[data-today]');
      if(prevBtn)prevBtn.onclick=()=>shiftMonth(-1);
      if(nextBtn)nextBtn.onclick=()=>shiftMonth(1);
      if(todayBtn)todayBtn.onclick=goToday;
      document.querySelectorAll('[data-date]').forEach(el=>{
        el.onclick=()=>showDay(el.getAttribute('data-date'));
      });
    },0);
    return html;
  }
  function showDay(dateStr){
    const data=Store.get('reading:'+dateStr,{minutes:0,book:'',notes:'',completed:false});
    App.showModal(dateStr+' · 阅读详情',
      '<div style="line-height:1.8">'+
        '<div style="margin-bottom:10px"><strong style="color:var(--primary)">📖 书目：</strong>'+Utils.escapeHtml(data.book||'未记录')+'</div>'+
        '<div style="margin-bottom:10px"><strong>⏱ 时长：</strong>'+(data.minutes||0)+' 分钟 '+(data.completed?'<span style="color:var(--green)">✓ 达标</span>':'')+'</div>'+
        '<div style="margin-bottom:10px"><strong>💭 所思所感：</strong></div>'+
        '<div style="white-space:pre-wrap;padding:14px;background:var(--bg-soft);border-radius:12px;line-height:1.8;border:1px solid var(--border-solid)">'+Utils.escapeHtml(data.notes||'当天暂无阅读记录')+'</div>'+
        (data.syncedToInspire?'<div style="margin-top:10px;font-size:11px;color:var(--text3)">💫 已同步至灵感星河</div>':'')+
      '</div>'
    );
  }

  /* ===== 阅读心得集 ===== */
  function renderNotesSection(){
    const allNotes=[];
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k && k.startsWith(Store.PREFIX+'reading:') && k!==Store.PREFIX+'reading:_cal_reading'){
        try{
          const d=JSON.parse(localStorage.getItem(k));
          if(d.notes)allNotes.push({date:k.slice((Store.PREFIX+'reading:').length),book:d.book||'',notes:d.notes,minutes:d.minutes||0,time:d.savedAt||''});
        }catch(e){}
      }
    }
    allNotes.sort((a,b)=>b.date.localeCompare(a.date));
    return '<div class="reading-notes-section">'+
      '<div class="rn-header">'+
        '<div class="card-title" style="margin:0">💭 阅读心得集</div>'+
        '<span class="rn-book-tag">共 '+allNotes.length+' 条</span>'+
      '</div>'+
      (allNotes.length?allNotes.slice(0,20).map(n=>
        '<div class="rn-entry">'+
          '<div class="rn-date">'+n.date+(n.time?' '+n.time:'')+(n.minutes?' · '+n.minutes+'分钟':'')+'</div>'+
          (n.book?'<div class="rn-book">📖 '+Utils.escapeHtml(n.book)+'</div>':'')+
          '<div class="rn-thoughts">'+Utils.escapeHtml(n.notes)+'</div>'+
        '</div>'
      ).join(''):'<div style="text-align:center;color:var(--text3);padding:30px">还没有阅读心得记录<br>读完书记下感想，这里会自动汇集 ✨</div>')+
    '</div>';
  }

  Modules.reading={render,init,toggle,reset,earlyCheckin,saveNotes,manualSyncToInspire,showDay,shiftMonth,goToday};
})();
