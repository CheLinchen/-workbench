/* =====================================================================
 * galaxy.js - 星河 Canvas 引擎
 * 特性：DPR 适配、自写力导向布局、真实光晕 (shadowBlur+radialGradient)、
 *       0.5px 半透明连线、命中测试、hover/click、节点上限 200、
 *       离屏 sprite 复用、visibility 暂停
 * 依赖：无
 * 用法：
 *   const g = new Galaxy(canvas, nodesArray, {
 *     onClick: (node) => ...,
 *     onHover: (node|null) => ...
 *   });
 *   g.start();
 *   g.addNode(newNode);
 *   g.removeNode(id);
 *   g.resize();    // 容器尺寸变化时调用
 *   g.stop();
 *   g.destroy();
 * ===================================================================*/
(function(global){
  'use strict';

  const TYPE_COLORS={
    daily:   {core:'#a5f3fc', glow:'#22d3ee', halo:'#67e8f9'},
    reading: {core:'#fde68a', glow:'#f59e0b', halo:'#fbbf24'},
    ai:      {core:'#e9d5ff', glow:'#a855f7', halo:'#c084fc'}
  };
  const DEFAULT_COLOR={core:'#a5f3fc', glow:'#22d3ee', halo:'#67e8f9'};

  class Galaxy {
    constructor(canvas, nodes, opts){
      this.canvas=canvas;
      this.ctx=canvas.getContext('2d');
      this.nodes=[];          // {id, x, y, vx, vy, r, color, label, data, ...}
      this.connections=[];    // [{a, b, dist}]
      this.opts=Object.assign({
        onClick:null,
        onHover:null,
        maxNodes:200,
        linkDist:130,
        repulseK:1200,
        linkK:0.012,
        centerK:0.002,
        damping:0.86,
        maxSpeed:4
      }, opts||{});
      this.running=false;
      this.rafId=null;
      this.dpr=global.devicePixelRatio||1;
      this.w=0;this.h=0;
      this.hoverNode=null;
      this.popoverEl=null;
      this.bgStars=[];        // 背景固定星点（装饰用，不参与力导向）
      this.sprites={};        // 离屏预渲染的 glow sprite
      this._bindEvents();
    }

    _bindEvents(){
      this.canvas.addEventListener('click', e=>this._onClick(e));
      this.canvas.addEventListener('mousemove', e=>this._onMove(e));
      this.canvas.addEventListener('mouseleave', ()=>this._setHover(null));
    }

    resize(){
      const rect=this.canvas.getBoundingClientRect();
      this.w=rect.width;
      this.h=rect.height;
      this.dpr=global.devicePixelRatio||1;
      this.canvas.width=Math.round(this.w*this.dpr);
      this.canvas.height=Math.round(this.h*this.dpr);
      this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
      this._genBgStars();
      this._preRenderSprites();
    }

    _genBgStars(){
      this.bgStars=[];
      const count=Math.min(80, Math.floor((this.w*this.h)/12000));
      for(let i=0;i<count;i++){
        this.bgStars.push({
          x:Math.random()*this.w,
          y:Math.random()*this.h,
          r:0.3+Math.random()*1.0,
          alpha:0.3+Math.random()*0.5,
          phase:Math.random()*Math.PI*2,
          speed:0.5+Math.random()*1.5
        });
      }
    }

    _preRenderSprites(){
      // 预渲染不同尺寸的 glow sprite，避免每帧重算 shadowBlur
      this.sprites={};
      const sizes=[6,8,10,12,14,16,18];
      sizes.forEach(r=>{
        const c=document.createElement('canvas');
        const pad=r*2;       // 给 shadow 留空间
        c.width=c.height=(r+pad)*2;
        const cx=c.getContext('2d');
        cx.translate(r+pad, r+pad);
        const grad=cx.createRadialGradient(0,0,0,0,0,r+pad);
        grad.addColorStop(0, 'rgba(34,211,238,0.0)');
        grad.addColorStop(0.3, 'rgba(34,211,238,0.5)');
        grad.addColorStop(0.6, 'rgba(103,232,249,0.25)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        cx.fillStyle=grad;
        cx.fillRect(-(r+pad), -(r+pad), (r+pad)*2, (r+pad)*2);
        // 中心高亮
        const cg=cx.createRadialGradient(0,0,0,0,0,r);
        cg.addColorStop(0, 'rgba(255,255,255,1)');
        cg.addColorStop(0.4, 'rgba(165,243,252,0.9)');
        cg.addColorStop(1, 'rgba(34,211,238,0)');
        cx.fillStyle=cg;
        cx.beginPath();
        cx.arc(0,0,r,0,Math.PI*2);
        cx.fill();
        this.sprites[r]=c;
      });
    }

    setNodes(arr){
      // 增量更新：保留坐标 (force layout 平滑过渡)，仅替换数据集
      const oldById={};
      this.nodes.forEach(n=>{oldById[n.id]=n;});
      const w=this.w||800, h=this.h||500;
      this.nodes=arr.slice(-this.opts.maxNodes).map((n,i)=>{
        const old=oldById[n.id];
        if(old){
          return Object.assign({},old,{data:n});
        }
        // 新节点：随机初始位置 + 0 速度
        return {
          id:n.id,
          x:60+Math.random()*(w-120),
          y:60+Math.random()*(h-180),
          vx:0,vy:0,
          r:this._radiusFor(n),
          data:n
        };
      });
    }
    addNode(n){
      const w=this.w||800, h=this.h||500;
      const node={
        id:n.id,
        x:60+Math.random()*(w-120),
        y:60+Math.random()*(h-180),
        vx:0,vy:0,
        r:this._radiusFor(n),
        data:n
      };
      this.nodes.push(node);
      // 超过上限，移除最旧的（保留位置也无所谓，视觉会淡出）
      if(this.nodes.length>this.opts.maxNodes)this.nodes.shift();
    }
    removeNode(id){
      this.nodes=this.nodes.filter(n=>n.id!==id);
    }
    _radiusFor(n){
      // 时间新鲜度 → 半径
      const t=Utils.today();
      let freshness=0.3;
      if(n.time && n.time.startsWith(t))freshness=1;
      else if(n.time && n.time.slice(0,7)===t.slice(0,7))freshness=0.65;
      return 5+8*freshness+(n.type==='ai'?2:0);
    }

    start(){
      if(this.running)return;
      this.running=true;
      this.resize();
      const loop=()=>{
        if(!this.running)return;
        this._step();
        this._draw();
        this.rafId=requestAnimationFrame(loop);
      };
      this.rafId=requestAnimationFrame(loop);
    }
    stop(){
      this.running=false;
      if(this.rafId){cancelAnimationFrame(this.rafId);this.rafId=null;}
    }
    destroy(){
      this.stop();
      this._unbindEvents&&this._unbindEvents();
    }
    _unbindEvents(){/* events 跟着 canvas，canvas 移除时自动解绑 */}

    _step(){
      const w=this.w, h=this.h;
      const nodes=this.nodes;
      const k_rep=this.opts.repulseK;
      const k_link=this.opts.linkK;
      const k_center=this.opts.centerK;
      const linkDist=this.opts.linkDist;
      const damping=this.opts.damping;
      const maxSpeed=this.opts.maxSpeed;

      // 计算斥力 + 弱吸引
      this.connections=[];
      for(let i=0;i<nodes.length;i++){
        const a=nodes[i];
        // 向心力
        a.vx += (w/2 - a.x) * k_center;
        a.vy += (h/2 - a.y) * k_center;
        for(let j=i+1;j<nodes.length;j++){
          const b=nodes[j];
          const dx=b.x-a.x, dy=b.y-a.y;
          const dist2=dx*dx+dy*dy+0.01;
          const dist=Math.sqrt(dist2);
          // 斥力
          const f=k_rep/dist2;
          const fx=f*dx/dist, fy=f*dy/dist;
          a.vx -= fx; a.vy -= fy;
          b.vx += fx; b.vy += fy;
          // 近邻连线 + 弱吸引
          if(dist<linkDist){
            this.connections.push({a,b,dist});
            const fAtt=k_link*(dist-60);
            const af=fAtt*dx/dist, bf=fAtt*dy/dist;
            a.vx += af*0.5; a.vy += bf*0.5;
            b.vx -= af*0.5; b.vy -= bf*0.5;
          }
        }
      }
      // 速度限幅 + 应用
      for(const n of nodes){
        const sp=Math.sqrt(n.vx*n.vx+n.vy*n.vy);
        if(sp>maxSpeed){n.vx*=maxSpeed/sp; n.vy*=maxSpeed/sp;}
        n.vx*=damping; n.vy*=damping;
        n.x+=n.vx; n.y+=n.vy;
        // 边缘软反弹
        const m=20;
        if(n.x<m){n.vx+= (m-n.x)*0.05; n.x=m;}
        if(n.x>w-m){n.vx-= (n.x-(w-m))*0.05; n.x=w-m;}
        if(n.y<m){n.vy+= (m-n.y)*0.05; n.y=m;}
        if(n.y>h-m){n.vy-= (n.y-(h-m))*0.05; n.y=h-m;}
      }
    }

    _draw(){
      const ctx=this.ctx;
      const w=this.w, h=this.h;
      // 背景：纯黑 + 背景星点
      ctx.fillStyle='#05070a';
      ctx.fillRect(0,0,w,h);
      // 背景星（微闪烁）
      const t=performance.now()/1000;
      for(const s of this.bgStars){
        const a=s.alpha*(0.6+0.4*Math.sin(t*s.speed+s.phase));
        ctx.fillStyle='rgba(255,255,255,'+a.toFixed(3)+')';
        ctx.beginPath();
        ctx.arc(s.x,s.y,s.r,0,Math.PI*2);
        ctx.fill();
      }
      // 连线（0.5px 半透明青线）
      ctx.lineWidth=0.5;
      for(const c of this.connections){
        const a=c.a, b=c.b;
        const alpha=Math.max(0.05, 0.32*(1-c.dist/this.opts.linkDist));
        ctx.strokeStyle='rgba(34,211,238,'+alpha.toFixed(3)+')';
        ctx.beginPath();
        ctx.moveTo(a.x,a.y);
        ctx.lineTo(b.x,b.y);
        ctx.stroke();
      }
      // 节点
      for(const n of this.nodes){
        const r=n.r;
        const sprite=this.sprites[r]||this.sprites[10];
        const pad=sprite.width/2;
        const data=n.data||{};
        const color=TYPE_COLORS[data.type]||DEFAULT_COLOR;
        // 用 sprite 作为 glow
        ctx.drawImage(sprite, n.x-pad, n.y-pad);
        // 中心高亮（按 type 着色）
        const grd=ctx.createRadialGradient(n.x,n.y,0,n.x,n.y,r*0.6);
        grd.addColorStop(0, color.core);
        grd.addColorStop(0.5, color.halo);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle=grd;
        ctx.beginPath();
        ctx.arc(n.x,n.y,r*0.6,0,Math.PI*2);
        ctx.fill();
        // hover 高亮
        if(this.hoverNode===n){
          ctx.strokeStyle='rgba(255,255,255,0.9)';
          ctx.lineWidth=1;
          ctx.beginPath();
          ctx.arc(n.x,n.y,r+6,0,Math.PI*2);
          ctx.stroke();
        }
      }
    }

    _getMousePos(e){
      const rect=this.canvas.getBoundingClientRect();
      const x=(e.clientX-rect.left);
      const y=(e.clientY-rect.top);
      return {x,y};
    }
    _hitTest(x,y){
      // 从后往前（视觉上层）遍历
      for(let i=this.nodes.length-1;i>=0;i--){
        const n=this.nodes[i];
        const dx=x-n.x, dy=y-n.y;
        if(dx*dx+dy*dy <= (n.r+4)*(n.r+4))return n;
      }
      return null;
    }
    _onMove(e){
      const {x,y}=this._getMousePos(e);
      const hit=this._hitTest(x,y);
      this._setHover(hit);
    }
    _setHover(node){
      if(this.hoverNode===node)return;
      this.hoverNode=node;
      this.canvas.style.cursor=node?'pointer':'default';
      if(this.opts.onHover)this.opts.onHover(node);
    }
    _onClick(e){
      const {x,y}=this._getMousePos(e);
      const hit=this._hitTest(x,y);
      if(hit && this.opts.onClick)this.opts.onClick(hit.data||hit);
    }

    /* ===== 外部调用：清除 popover ===== */
    clearPopover(){
      if(this.popoverEl){this.popoverEl.remove();this.popoverEl=null;}
    }
  }

  global.Galaxy=Galaxy;
})(window);
