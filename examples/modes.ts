// Live controls, a static readout and a mix of both on the same chart.
(() => {
  type Mode = import('echarts-html-label').HtmlMode;
  type Params = import('echarts-html-label').LabelParams;
  const lib = (window as unknown as {echarts:typeof import('echarts')}).echarts;
  lib.use(EChartsHtmlLabel.install);
  const get = (id:string) => document.getElementById(id)!;
  const host = get('chart');
  const plot = lib.init(host, null, {renderer:'canvas', devicePixelRatio:2});
  const names = ['North','East','South','West'];
  const modes = ['auto','live','snapshot'] as const;
  const data = [70,55,84,62];
  let revision = 0;
  let changes = 0;

  function control(p:Params, previous?:HTMLElement) {
    const i = p.dataIndex;
    const editable = i % 2 === 0;
    const item = previous ?? document.createElement(editable ? 'button' : 'span');
    item.className = 'counter';
    item.textContent = String(p.value) + (editable ? '  +' : '');
    if (editable) {
      item.setAttribute('aria-label', names[i]+' +1');
      item.onclick = () => {
        data[i] = data[i] === 100 ? 1 : data[i]+1;
        get('events').textContent = 'DOM click × '+(++changes);
        void render(true);
      };
    }
    return item;
  }

  async function render(edit = false) {
    const job = ++revision;
    const mode:Mode = modes.find(v=>'#'+v===location.hash) ?? 'auto';
    for (const m of modes) get(m).setAttribute('aria-pressed', String(mode===m));
    const save = get('save') as HTMLButtonElement;
    save.disabled = true;
    plot.setOption({
      animation:edit && !matchMedia('(prefers-reduced-motion: reduce)').matches,
      animationDuration:0,animationDurationUpdate:280,animationEasingUpdate:'cubicInOut',
      aria:{enabled:true,label:{description:'Regional scores'}},
      grid:{top:64,left:45,right:18,bottom:42},
      xAxis:{type:'category',data:names,axisTick:{show:false}},
      yAxis:{type:'value',max:100},
      series:[{
        id:'regions',type:'bar',barMaxWidth:70,data:data.slice(),
        itemStyle:{color:'#6157d9',borderRadius:[8,8,0,0]},
        label:EChartsHtmlLabel.htmlLabel({
          position:'top',distance:10,formatter:'{c}',
          htmlMode:mode,htmlFormatter:control
        })
      }]
    });
    const result = await EChartsHtmlLabel.whenHtmlLabelsReady(plot);
    while (edit && job===revision && !plot.getZr().animation.isFinished()) {
      await new Promise(requestAnimationFrame);
    }
    if (job!==revision) return;
    const live=result.live ?? 0;
    get('stats').textContent='Live DOM '+live+'  ·  Snapshot '+(result.rendered+result.reused-live);
    get('notice').textContent=result.mode!=='html' ? '当前浏览器不支持 HTML-in-Canvas，已使用原生标签。'
      : mode==='snapshot' ? '快照仅显示图像，按钮无法点击。'
      : mode==='auto' ? '只有按钮保留 DOM，其余标签使用快照。' : '全部标签保留 DOM，试试点击按钮或使用 Tab 和 Enter。';
    save.disabled=false;
  }
  for (const mode of modes) get(mode).onclick=()=>{location.hash=mode;};
  get('save').onclick=async()=>{
    await EChartsHtmlLabel.whenHtmlLabelsReady(plot);
    const a=document.createElement('a');
    a.href=plot.getDataURL({pixelRatio:3,backgroundColor:'#fff'});
    a.download='label-modes.png';
    a.click();
  };
  window.addEventListener('hashchange',()=>void render());
  window.addEventListener('resize',()=>plot.resize());
  void render();
})();
