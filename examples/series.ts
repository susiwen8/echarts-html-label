// series.html loads the ECharts and extension browser bundles.
(() => {
  const {htmlLabel, install, whenHtmlLabelsReady, supportsHtmlLabels} = EChartsHtmlLabel;
  type Params = import('echarts-html-label').LabelParams;
  const el = (id:string)=>document.getElementById(id)!;
  const save = el('save') as HTMLButtonElement;
  const colors = ['#6255d9','#0da388','#e88243','#3287d5','#ba68b0','#537393'];
  const entries = [
    ['graph','关系图','产品协作网络','人员与职责'],
    ['calendar','日历图','四周跑步记录','每日里程 · 目标 10 km'],
    ['sankey','桑基图','家庭月度收支','金额 · 元'],
    ['tree','树图','研发组织架构','团队人数'],
    ['treemap','矩形树图','业务收入构成','金额 · 万元'],
    ['map','地图','园区客流','虚构分区 · 人次'],
    ['heatmap','热力图','每周访问分布','日均访问量 · 千次'],
    ['radar','雷达图','产品体验评分','各指标满分 100'],
    ['gauge','仪表盘','月度目标','已完成比例'],
    ['funnel','漏斗图','购买转化','独立访客数'],
    ['sunburst','旭日图','家庭支出','金额 · 元'],
    ['chord','和弦图','跨团队协作','团队间的需求流转'],
    ['lines','路径图','配送线路','路线 · 分钟'],
    ['effectScatter','涟漪散点','实时监测','各站点负载率'],
    ['pictorialBar','象形柱图','工位使用情况','已占用工位数']
  ];
  echarts.use(install);
  const chart = echarts.init(el('chart'));
  const supported = supportsHtmlLabels();
  let html = true;
  let revision = 0;
  function node(tag:string,text='',cls='') {
    const e=document.createElement(tag);
    e.className=cls;
    e.textContent=text;
    return e;
  }
  function tag(name:string,value:unknown='',cls='') {
    const card=node('div',name,'ehl-tag '+cls);
    if (value!=='') card.append(node('strong',String(value)));
    return card;
  }
  function person(p:Params) {
    const card=node('div','','ehl-person');
    const initial=node('i',p.name[0]);
    initial.style.background=colors[p.dataIndex%colors.length];
    const name=node('span',p.name);
    name.append(node('em',['产品负责人','交互设计','客户端','服务端','数据分析','质量保障'][p.dataIndex]));
    card.append(initial,name);
    return card;
  }
  function day(p:Params) {
    const [date,km]=p.value as [string,number];
    const card=node('div','','ehl-day');
    const ring=node('i');
    ring.style.background='conic-gradient(#098b76 '+Math.min(km*10,100)+'%, #d6e5e5 0)';
    ring.append(node('b',date.slice(-2)));
    card.append(ring,km?km+' km':'休息');
    return card;
  }
  function render(p:Params) {
    const v=p.value;
    switch(p.seriesType){
      case 'radar': return tag(p.indicatorName ?? '',p.dimensionValue);
      case 'gauge': return p.labelRole==='title' ? tag(p.name) : tag('',v+'%','reading');
      case 'treemap':
        if ((p.availableWidth??0)<55 || (p.availableHeight??0)<22) return null;
        return tag(p.name,(p.availableWidth??0)>105?v:'','compact');
      case 'heatmap': return tag('',(v as number[])[2],'compact');
      case 'effectScatter': return tag(p.name,(v as number[])[1]+'%');
      case 'chord': return tag(p.name);
      case 'lines': return tag(p.name,v+' min');
      case 'sankey': return tag(p.name,Number(v).toLocaleString('zh-CN'));
      default: return tag(p.name,v);
    }
  }
  const defaults = htmlLabel({htmlFormatter:render,htmlCache:'auto'});
  const group = (name:string,children:[string,number][])=>({
    name,value:children.reduce((sum,[,v])=>sum+v,0),
    children:children.map(([name,value])=>({name,value}))
  });
  const districts=['湖滨','科创','文体','商街'];
  echarts.registerMap('campus',{type:'FeatureCollection',features:districts.map((name,i)=>{
    const x=i%2, y=Math.floor(i/2);
    return {type:'Feature' as const,properties:{name},geometry:{type:'Polygon' as const,
      coordinates:[[[x,y],[x,y+1],[x+1,y+1],[x+1,y],[x,y]]]}};
  })});
  function option(id:string) {
    const label={...defaults,renderMode:html?'html' as const:'native' as const};
    const narrow=chart.getWidth()<620;
    const space={left:65,right:65,top:48,bottom:48};
    switch(id){
      // 关系图配置
      case 'graph': return {series:[{
        type:'graph',layout:'none',...space,roam:true,symbolSize:10,
        data:['沈岚','林夏','许洋','方旭','陈言','于慧'].map((name,i)=>{
          const [x,y]=[[1,0],[0,1],[2,1],[1,2],[0,3],[2,3]][i];
          return {name,x,y};
        }),
        links:[[0,1],[0,2],[0,3],[1,3],[2,3],[3,4],[3,5],[1,4],[2,5]]
          .map(([source,target])=>({source,target})),
        lineStyle:{color:'#afbad9',width:2,opacity:0.85},
        emphasis:{focus:'adjacency'},
        label:{...label,position:html && supported?'inside':'bottom',color:'#202444',htmlFormatter:person}
      }]};
      // 日历图配置
      case 'calendar': return {
        calendar:{left:14,right:14,top:44,bottom:20,orient:'vertical',
          range:['2026-06-01','2026-06-28'],cellSize:['auto','auto'],
          monthLabel:{show:false},yearLabel:{show:false},splitLine:{show:false},
          itemStyle:{borderWidth:2,borderColor:'#fff'},
          dayLabel:{firstDay:1,nameMap:'cn',margin:16}},
        visualMap:{show:false,min:0,max:12,inRange:{color:['#f4f6fa','#bfeede']}},
        series:[{type:'heatmap',coordinateSystem:'calendar',
          data:[6,8,0,4,7,0,12,3,5,0,9,4,6,10,0,6,3,7,0,8,11,5,4,0,6,3,8,10]
            .map((km,i)=>['2026-06-'+String(i+1).padStart(2,'0'),km]),
          label:{...label,formatter:'{@[1]}',htmlFormatter:day}}]};
      // 桑基图配置
      case 'sankey': return {series:[{type:'sankey',left:14,right:14,top:35,bottom:35,
        nodeWidth:12,nodeGap:28,layoutIterations:0,
        data:['薪资','其他','收入','住房','消费','储蓄'].map((name,i)=>({name,
          value:[18000,2000,20000,6500,5500,8000][i],label:{position:i>2?'left':'right'}})),
        links:[{source:'薪资',target:'收入',value:18000},{source:'其他',target:'收入',value:2000},
          {source:'收入',target:'住房',value:6500},{source:'收入',target:'消费',value:5500},
          {source:'收入',target:'储蓄',value:8000}],
        lineStyle:{color:'gradient',opacity:0.28},label,emphasis:{focus:'adjacency'}}]};
      // 树图配置
      case 'tree': return {series:[{type:'tree',...space,orient:'TB',symbolSize:10,
        data:[{name:'研发',value:24,children:[group('应用',[['移动',6],['前端',4]]),
          group('平台',[['后端',9],['测试',5]])]}],label:{...label,position:'top'}}]};
      // 矩形树图配置
      case 'treemap': return {series:[{type:'treemap',top:12,left:14,right:14,bottom:40,
        data:[group('软件',[['订阅',72],['授权',40]]),group('服务',[['实施',34],['支持',24]])],
        levels:[{upperLabel:{show:false}},{itemStyle:{borderWidth:4,gapWidth:4}}],
        upperLabel:{...label,height:32},label:{...label,position:'inside'}}]};
      // 地图配置
      case 'map': return {series:[{type:'map',map:'campus',roam:true,
        data:districts.map((name,i)=>({name,value:[1320,862,905,1105][i],
          itemStyle:{areaColor:['#ccdfff','#dcd5ff','#b0e6de','#faddac'][i]}})),
        label,itemStyle:{borderColor:'white',borderWidth:3}}]};
      // 热力图配置
      case 'heatmap': return {grid:{left:52,right:18,top:30,bottom:36},
        xAxis:{type:'category',data:['一','二','三','四','五','六','日']},
        yAxis:{type:'category',data:['上午','下午','晚间','深夜']},
        visualMap:{show:false,min:1,max:20,inRange:{color:['#edf2ff','#4b51b8']}},
        series:[{type:'heatmap',data:Array.from({length:28},(_,i)=>[i%7,Math.floor(i/7),1+(i*7%20)]),
          itemStyle:{borderColor:'#fff',borderWidth:3},label}]};
      // 雷达图配置
      case 'radar': return {radar:{radius:narrow?'50%':'67%',axisName:{show:!html||!supported},
        indicator:['效率','稳定','体验','安全','功能','外观'].map(name=>({name,max:100}))},
        series:[{type:'radar',areaStyle:{opacity:0.18},symbolSize:7,
          data:[{name:'产品评分',value:[96,84,82,92,76,89]}],label:{...label,position:'top'}}]};
      // 仪表盘配置
      case 'gauge': return {series:[{type:'gauge',radius:'79%',progress:{show:true,width:14},
        axisLine:{lineStyle:{width:14}},pointer:{show:false},data:[{name:'项目进度',value:76}],
        title:{...label,offsetCenter:[0,'-16%']},detail:{...label,formatter:'{value}%',offsetCenter:[0,'18%']}}]};
      // 漏斗图配置
      case 'funnel': return {series:[{type:'funnel',max:4000,minSize:'25%',gap:5,
        data:['访问','浏览','加购','结算','支付'].map((name,i)=>({name,value:[4000,3100,1800,1200,950][i]})),
        label:{...label,position:'inside'}}]};
      // 旭日图配置
      case 'sunburst': return {series:[{type:'sunburst',radius:['14%','90%'],
        data:[group('生活',[['餐饮',600],['交通',400]]),group('休闲',[['运动',500],['旅行',500]])],
        label:{...label,rotate:0}}]};
      // 和弦图配置
      case 'chord': return {series:[{type:'chord',radius:['48%','58%'],
        data:['设计','开发','测试','运营'].map(name=>({name})),
        links:[{source:'设计',target:'开发',value:14},{source:'开发',target:'测试',value:11},
          {source:'测试',target:'运营',value:8},{source:'运营',target:'设计',value:12}],
        label:{...label,rotate:0}}]};
      // 路径图配置
      case 'lines': return {grid:space,xAxis:{min:0,max:10,show:false},yAxis:{min:0,max:10,show:false},
        series:[{type:'lines',coordinateSystem:'cartesian2d',symbol:['circle','arrow'],symbolSize:12,
          lineStyle:{width:3,opacity:1},data:[
            {name:'北线',coords:[[0,5],[9,9]],value:28},{name:'中线',coords:[[0,5],[10,5]],value:19},
            {name:'南线',coords:[[0,5],[8,1]],value:23}],label:{...label,position:'middle'}}]};
      // 涟漪散点配置
      case 'effectScatter': return {grid:space,xAxis:{min:0,max:10},yAxis:{min:0,max:100},
        series:[{type:'effectScatter',symbolSize:16,data:[{name:'东站',value:[2,60]},
          {name:'北站',value:[5,29]},{name:'西站',value:[8,77]}],label:{...label,position:'top'}}]};
      // 象形柱图配置
      default: return {grid:{...space,right:100},xAxis:{max:100},yAxis:{type:'category',data:['一楼','二楼','三楼','四楼']},
        series:[{type:'pictorialBar',symbol:'roundRect',symbolSize:[12,26],symbolRepeat:true,
          data:[48,80,57,72],label:{...label,position:'right'}}]};
    }
  }
  for(const [key,title] of entries){
    const link=document.createElement('a');
    link.href='#'+key;
    link.textContent=title;
    el('examples').append(link);
  }
  async function draw(){
    const job=++revision;
    const [id,,title,unit]=entries.find(([key])=>location.hash==='#'+key)??entries[0];
    document.querySelectorAll<HTMLAnchorElement>('#examples a').forEach(a=>{
      if(a.hash==='#'+id) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    el('title').textContent=title;
    el('unit').textContent=unit+' · 模拟数据';
    el('chart').setAttribute('aria-label',title);
    el('stats').textContent='';
    el('status').textContent='正在绘制…';
    el('status').dataset.mode='pending';
    save.disabled=true;
    chart.setOption({...option(id),animation:false,color:colors},{notMerge:true});
    const result=await whenHtmlLabelsReady(chart);
    if(job!==revision) return;
    el('status').dataset.mode=result.mode;
    el('status').textContent=result.mode==='html'?'HTML-in-Canvas':'原生文字';
    el('stats').textContent='新绘制 '+result.rendered+' · 复用 '+result.reused;
    el('notice').textContent=html && !supported ? '此浏览器不支持 HTML-in-Canvas，已保留原生文字。'
      : result.issues?.length ? '有 '+result.issues.length+' 个标签使用原生文字。' : '';
    save.disabled=false;
  }
  for(const mode of ['cssMode','richMode']){
    el(mode).onclick=()=>{
      html=mode==='cssMode';
      el('cssMode').setAttribute('aria-pressed',String(html));
      el('richMode').setAttribute('aria-pressed',String(!html));
      void draw();
    };
  }
  save.onclick=()=>{
    const a=document.createElement('a');
    a.href=chart.getDataURL({pixelRatio:2,backgroundColor:'#fff'});
    a.download=(location.hash.slice(1)||'graph')+'.png';
    a.click();
  };
  el('again').onclick=()=>{void draw()};
  window.addEventListener('resize',()=>{chart.resize();void draw()});
  window.addEventListener('hashchange',draw);
  void draw();
})();
