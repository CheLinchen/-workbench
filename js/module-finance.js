/* =====================================================================
 * module-finance.js - 收支记账模块
 * 特性：月/季/年区间切换 + 总览 + 收入/支出卡片 + 明细 + Chart.js 柱/折线
 * 依赖：core, Chart.js (global)
 * ===================================================================*/
(function(){
  'use strict';

  let currentType='expense';
  let chartInstance=null;

  function getData(){
    return Store.get('finance:'+Utils.today(),{income:[],expense:[]});
  }
  function saveData(d){Store.set('finance:'+Utils.today(),d);}

  function render(c){
    const period=Store.get('financePeriod','month');
    const offset=Store.get('financeOffset',0);
    const chartType=Store.get('financeChartType','bar');
    const now=new Date();
    let year,month,quarter,label,startDate,endDate,bucketKey;
    if(period==='month'){
      const d=new Date(now.getFullYear(),now.getMonth()+offset,1);
      year=d.getFullYear();month=d.getMonth();
      label=year+'年'+(month+1)+'月';
      startDate=new Date(year,month,1);endDate=new Date(year,month+1,0);
      bucketKey=d=>d.slice(0,7);
    }else if(period==='quarter'){
      const cm=now.getMonth(),cq=Math.floor(cm/3);
      const d=new Date(now.getFullYear(),(cq+offset)*3,1);
      year=d.getFullYear();quarter=Math.floor(d.getMonth()/3)+1;
      label=year+'年第'+quarter+'季度';
      const sm=quarter*3-3;
      startDate=new Date(year,sm,1);endDate=new Date(year,sm+3,0);
      bucketKey=d=>d.slice(0,4)+'-Q'+quarter;
    }else{
      year=now.getFullYear()+offset;label=year+'年';
      startDate=new Date(year,0,1);endDate=new Date(year,11,31);
      bucketKey=d=>d.slice(0,4);
    }

    // 汇总交易
    const txns=[];
    const cur=new Date(startDate);
    while(cur<=endDate){
      const dk=cur.toISOString().slice(0,10);
      const data=Store.get('finance:'+dk,{income:[],expense:[]});
      (data.income||[]).forEach(x=>txns.push({date:dk,type:'income',...x}));
      (data.expense||[]).forEach(x=>txns.push({date:dk,type:'expense',...x}));
      cur.setDate(cur.getDate()+1);
    }
    const incTotal=txns.filter(t=>t.type==='income').reduce((s,t)=>s+Number(t.amount),0);
    const expTotal=txns.filter(t=>t.type==='expense').reduce((s,t)=>s+Number(t.amount),0);

    // 按日分组（明细用）
    const byDate={};
    txns.forEach(t=>{if(!byDate[t.date])byDate[t.date]=[];byDate[t.date].push(t);});
    const dates=Object.keys(byDate).sort((a,b)=>b.localeCompare(a));
    const fmtDay=d=>{const dt=new Date(d);return (dt.getMonth()+1)+'/'+dt.getDate();};
    const fmtWeek=d=>'星期'+['日','一','二','三','四','五','六'][new Date(d).getDay()];

    // 顶部周期 + 总览
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="period-tabs" id="finPeriodTabs">'+
          [{k:'month',l:'月'},{k:'quarter',l:'季'},{k:'year',l:'年'}].map(p=>
            '<span class="period-tab'+(period===p.k?' active':'')+'" data-period="'+p.k+'">'+p.l+'</span>'
          ).join('')+'</div>'+
        '<div style="display:flex;justify-content:space-between;align-items:center;margin:14px 0 4px">'+
          '<button class="cc-arrow" id="finPrev" style="width:30px;height:30px;font-size:14px">‹</button>'+
          '<span style="font-size:16px;font-weight:700">'+label+'</span>'+
          '<button class="cc-arrow" id="finNext" style="width:30px;height:30px;font-size:14px">›</button></div>'+
        '<div class="finance-summary">'+
          '<div class="sum-item inc-sum"><div class="sum-label">收入</div><div class="sum-value inc">'+Utils.formatYuan(incTotal)+'</div></div>'+
          '<div class="sum-item exp-sum"><div class="sum-label">支出</div><div class="sum-value exp">'+Utils.formatYuan(expTotal)+'</div></div>'+
          '<div class="sum-item bal-sum"><div class="sum-label">结余</div><div class="sum-value bal">'+Utils.formatYuan(incTotal-expTotal)+'</div></div>'+
        '</div></div>');

    // 图表区
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title" style="justify-content:space-between"><span>📊 '+label+' 趋势</span>'+
        '<div class="tab-toggle" style="margin:0">'+
          '<button class="tab-btn'+(chartType==='bar'?' active':'')+'" data-chart="bar" style="padding:4px 12px;font-size:11px">柱状</button>'+
          '<button class="tab-btn'+(chartType==='line'?' active':'')+'" data-chart="line" style="padding:4px 12px;font-size:11px">折线</button>'+
        '</div></div>'+
        '<div class="chart-wrap"><canvas id="financeChart"></canvas></div>'+
      '</div>');

    // 记一笔
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">✏️ 记一笔</div>'+
        '<div class="tab-toggle">'+
          '<button class="tab-btn exp '+(currentType==='expense'?'active':'')+'" data-type="expense">支出</button>'+
          '<button class="tab-btn inc '+(currentType==='income'?'active':'')+'" data-type="income">收入</button>'+
        '</div>'+
        '<div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap">'+
          '<input type="text" id="finItem" placeholder="事项（如 午餐 / 工资）" style="flex:1;min-width:160px">'+
          '<input type="number" id="finAmount" placeholder="金额" step="0.01" min="0" style="width:120px">'+
          '<button class="btn" id="btnAddFinance">＋ 添加</button>'+
        '</div></div>');

    // 明细
    c.insertAdjacentHTML('beforeend',
      '<div class="card">'+
        '<div class="card-title">📋 账单明细 ('+txns.length+' 笔)</div>'+
        (dates.length===0?'<div style="text-align:center;color:var(--text3);padding:36px">本周期暂无记录</div>':
          dates.map(d=>{
            const list=byDate[d].sort((a,b)=>(b.time||'').localeCompare(a.time||''));
            const di=list.filter(t=>t.type==='income').reduce((s,t)=>s+Number(t.amount),0);
            const de=list.filter(t=>t.type==='expense').reduce((s,t)=>s+Number(t.amount),0);
            return '<div class="day-group">'+
              '<div class="day-header"><span>'+fmtDay(d)+'  '+fmtWeek(d)+'</span>'+
              '<span class="day-exp">'+
              (di?'<span style="color:var(--green)">+'+Utils.formatYuan(di)+'</span> ':'')+
              (de?'<span style="color:var(--red);margin-left:8px">-'+Utils.formatYuan(de)+'</span>':'')+'</span></div>'+
              list.map(t=>{
                const icon=t.type==='income'?'+':'-';
                return '<div class="tx-item">'+
                  '<div class="tx-left"><div class="tx-icon '+t.type+'">'+icon+'</div>'+
                  '<div class="tx-info"><div class="tx-name">'+Utils.escapeHtml(t.item)+'</div>'+
                  '<div class="tx-time">'+(t.time?t.time.slice(11):'')+'</div></div></div>'+
                  '<div class="tx-amount '+t.type+'">'+(t.type==='income'?'+':'-')+Utils.formatYuan(t.amount)+
                  '<button class="btn-ghost" data-del="'+d+'|'+t.type+'|'+t.id+'" style="margin-left:8px;font-size:12px">✕</button></div></div>';
              }).join('')+'</div>';
          }).join(''))+'</div>');

    // 事件
    document.querySelectorAll('#finPeriodTabs .period-tab').forEach(el=>{
      el.onclick=()=>setPeriod(el.getAttribute('data-period'));
    });
    document.getElementById('finPrev').onclick=()=>shift(-1);
    document.getElementById('finNext').onclick=()=>shift(1);
    document.querySelectorAll('[data-chart]').forEach(el=>{
      el.onclick=()=>{Store.set('financeChartType',el.getAttribute('data-chart'));App.renderModule();};
    });
    document.querySelectorAll('[data-type]').forEach(el=>{
      el.onclick=()=>{currentType=el.getAttribute('data-type');App.renderModule();setTimeout(()=>{const i=document.getElementById('finItem');if(i)i.focus();},50);};
    });
    document.getElementById('btnAddFinance').onclick=add;
    document.getElementById('finItem').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('finAmount').focus();});
    document.getElementById('finAmount').addEventListener('keydown',e=>{if(e.key==='Enter')add();});
    document.querySelectorAll('[data-del]').forEach(el=>{
      el.onclick=()=>{
        const [d,type,id]=el.getAttribute('data-del').split('|');
        if(!confirm('确认删除？'))return;
        del(d,type,id);
      };
    });

    // 渲染图表
    setTimeout(()=>renderChart(txns,period,label,chartType),50);
  }

  function init(){}

  function setPeriod(p){Store.set('financePeriod',p);Store.set('financeOffset',0);App.renderModule();}
  function shift(d){Store.set('financeOffset',(Store.get('financeOffset',0))+d);App.renderModule();}
  function add(){
    const item=document.getElementById('finItem').value.trim();
    const amount=parseFloat(document.getElementById('finAmount').value);
    if(!item||!amount||amount<=0){App.showToast('信息不完整','请填写事项和金额','💡');return;}
    const data=getData();
    if(!data[currentType])data[currentType]=[];
    data[currentType].push({id:Utils.uid(),item,amount,time:Utils.nowTime()});
    saveData(data);
    document.getElementById('finItem').value='';
    document.getElementById('finAmount').value='';
    App.showToast('记账成功',item+' '+Utils.formatYuan(amount));
    App.renderModule();
  }
  function del(date,type,id){
    const data=Store.get('finance:'+date,{income:[],expense:[]});
    data[type]=(data[type]||[]).filter(x=>x.id!==id);
    Store.set('finance:'+date,data);
    App.renderModule();
  }

  /* ===== 图表 ===== */
  function renderChart(txns,period,label,chartType){
    const canvas=document.getElementById('financeChart');
    if(!canvas)return;
    if(typeof Chart==='undefined'){
      canvas.parentElement.innerHTML='<div style="padding:30px;text-align:center;color:var(--text3)">Chart.js 未加载，无法显示图表</div>';
      return;
    }
    // 销毁旧实例
    if(chartInstance){chartInstance.destroy();chartInstance=null;}

    // 按时间桶聚合
    const buckets={};
    txns.forEach(t=>{
      let k=t.date;
      if(period==='month')k=t.date.slice(8,10);  // 日
      else if(period==='quarter')k=t.date.slice(5,7);  // 月
      else k=t.date.slice(5,7);  // 月
      if(!buckets[k])buckets[k]={income:0,expense:0};
      buckets[k][t.type]+=Number(t.amount);
    });
    const labels=Object.keys(buckets).sort();
    const incomeData=labels.map(l=>buckets[l].income);
    const expenseData=labels.map(l=>buckets[l].expense);

    const isDark=document.documentElement.getAttribute('data-theme')==='dark';
    const textColor=isDark?'#e2e8f0':'#1e293b';
    const gridColor=isDark?'rgba(255,255,255,0.08)':'rgba(0,0,0,0.06)';

    chartInstance=new Chart(canvas,{
      type:chartType,
      data:{
        labels,
        datasets:[
          {label:'收入',data:incomeData,backgroundColor:chartType==='line'?'rgba(16,185,129,0.15)':'#10b981',borderColor:'#10b981',borderWidth:chartType==='line'?2:0,tension:0.35,fill:chartType==='line',pointRadius:chartType==='line'?3:0,pointBackgroundColor:'#10b981'},
          {label:'支出',data:expenseData,backgroundColor:chartType==='line'?'rgba(239,68,68,0.15)':'#ef4444',borderColor:'#ef4444',borderWidth:chartType==='line'?2:0,tension:0.35,fill:chartType==='line',pointRadius:chartType==='line'?3:0,pointBackgroundColor:'#ef4444'}
        ]
      },
      options:{
        responsive:true,
        maintainAspectRatio:false,
        plugins:{
          legend:{position:'top',labels:{color:textColor,font:{size:11},boxWidth:12,padding:8}},
          tooltip:{callbacks:{
            label:c=>c.dataset.label+': '+Utils.formatYuan(c.parsed.y)
          }}
        },
        scales:{
          x:{ticks:{color:textColor,font:{size:10}},grid:{color:gridColor}},
          y:{ticks:{color:textColor,font:{size:10},callback:v=>'¥'+v},grid:{color:gridColor},beginAtZero:true}
        }
      }
    });
  }

  Modules.finance={render,init,add,del,setPeriod,shift};
})();
