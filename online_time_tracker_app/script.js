(() => {
  const SK = { TASKS:'ott_tasks_v1', SESS:'ott_sessions_v1', THEME:'ott_theme_v1', STATE:'ott_state_v1' };
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2);
  const pad = n => String(n).padStart(2,'0');
  const fmt = ms => { const t=Math.floor(ms/1000),h=Math.floor(t/3600),m=Math.floor((t%3600)/60),s=t%60; return `${pad(h)}:${pad(m)}:${pad(s)}`; };
  const todayStr = (d=new Date()) => d.toISOString().slice(0,10);
  const dateDisp = iso => new Date(iso).toLocaleString();
  const store = { get:(k,f)=>JSON.parse(localStorage.getItem(k)??JSON.stringify(f)), set:(k,v)=>localStorage.setItem(k,JSON.stringify(v)), remove:k=>localStorage.removeItem(k) };

  let tasks = store.get(SK.TASKS, []);
  let sessions = store.get(SK.SESS, []);
  let state = store.get(SK.STATE, {activeId:null,startAt:null,paused:false,pausedAt:null,elapsed:0});
  let lastActivity = Date.now(), rafId=null;

  function initTheme(){ const t=store.get(SK.THEME,'dark'); document.body.dataset.theme=t; $('#themeToggle').onclick=()=>{ const nxt=(document.body.dataset.theme||'dark')==='dark'?'light':'dark'; document.body.dataset.theme=nxt; store.set(SK.THEME,nxt); }; }

  function renderTagFilter(){ const el=$('#tagFilter'); el.innerHTML='<option value="all">All tags</option>'; Array.from(new Set(tasks.map(t=>(t.tag||'').trim()).filter(Boolean))).sort().forEach(tag=>{ const o=document.createElement('option'); o.value=tag;o.textContent=tag;el.appendChild(o); }); }
  function renderTasks(){ const list=$('#taskList'); list.innerHTML=''; const q=$('#search').value.toLowerCase(); const tag=$('#tagFilter').value; tasks.filter(t=>(!q||t.name.toLowerCase().includes(q))&&(tag==='all'||(t.tag||'')===tag)).sort((a,b)=>a.name.localeCompare(b.name)).forEach(t=>list.appendChild(taskRow(t))); }
  function taskRow(t){ const tpl=$('#taskRowTpl').content.firstElementChild.cloneNode(true); tpl.querySelector('.title').textContent=t.name; tpl.querySelector('.tag').textContent=t.tag?`#${t.tag}`:''; tpl.querySelector('.start').onclick=()=>startTask(t.id); tpl.querySelector('.rename').onclick=()=>{ const name=prompt('Rename task:',t.name)||t.name; const tag=prompt('Tag (optional):',t.tag||'')??t.tag; t.name=name.trim()||t.name; t.tag=(tag||'').trim(); saveTasks(); renderTagFilter(); renderTasks(); renderTodaySummary(); }; tpl.querySelector('.delete').onclick=()=>{ if(!confirm('Delete this task?')) return; tasks=tasks.filter(x=>x.id!==t.id); saveTasks(); renderTagFilter(); renderTasks(); }; return tpl; }
  function addTask(){ const name=$('#taskName').value.trim(); const tag=$('#taskTag').value.trim(); if(!name){ alert('Task name required'); return; } tasks.push({id:uid(),name,tag}); saveTasks(); $('#taskName').value=''; $('#taskTag').value=''; renderTagFilter(); renderTasks(); }
  function saveTasks(){ store.set(SK.TASKS,tasks); }

  function startTask(id){ if(state.activeId && state.activeId!==id) stopTask(); state={activeId:id,startAt:Date.now(),paused:false,pausedAt:null,elapsed:0}; store.set(SK.STATE,state); const t=tasks.find(x=>x.id===id); $('#activeWrap .active-title').textContent=t?.name||'—'; $('#activeTag').textContent='Tag: '+(t?.tag||'—'); tick(); }
  function pauseTask(){ if(!state.activeId || state.paused) return; state.paused=true; state.pausedAt=Date.now(); store.set(SK.STATE,state); }
  function resumeTask(){ if(!state.activeId || !state.paused) return; const pausedDur=Date.now()-state.pausedAt; state.startAt+=pausedDur; state.paused=false; state.pausedAt=null; store.set(SK.STATE,state); }
  function stopTask(){ if(!state.activeId) return; const dur=currentElapsed(); if(dur>1000){ const t=tasks.find(x=>x.id===state.activeId); sessions.push({id:uid(),taskId:state.activeId,taskName:t?.name||'Unknown',tag:t?.tag||'',start:new Date(state.startAt).toISOString(),end:new Date().toISOString(),duration:dur}); saveSessions(); renderSessions(); renderTodaySummary(); } state={activeId:null,startAt:null,paused:false,pausedAt:null,elapsed:0}; store.set(SK.STATE,state); $('#activeTimer').textContent='00:00:00'; $('#activeWrap .active-title').textContent='—'; $('#activeTag').textContent='Tag: —'; }
  function currentElapsed(){ if(!state.activeId || !state.startAt) return 0; if(state.paused) return state.pausedAt-state.startAt; return Date.now()-state.startAt; }
  function tick(){ cancelAnimationFrame(rafId); const loop=()=>{ $('#activeTimer').textContent=fmt(currentElapsed()); rafId=requestAnimationFrame(loop); }; rafId=requestAnimationFrame(loop); }

  function bindIdle(){ const mark=()=>lastActivity=Date.now(); ['mousemove','keydown','mousedown','touchstart','scroll','visibilitychange'].forEach(evt=>window.addEventListener(evt,mark,{passive:true})); setInterval(()=>{ if(!state.activeId) return; if(!state.paused && Date.now()-lastActivity>60000){ pauseTask(); $('#idleStatus').textContent='Idle Watch: PAUSED'; } else if(state.paused && Date.now()-lastActivity<2000){ resumeTask(); $('#idleStatus').textContent='Idle Watch: ON'; } },1000); }

  function saveSessions(){ store.set(SK.SESS,sessions); }
  function renderSessions(){ const wrap=$('#sessions'); wrap.innerHTML=''; sessions.slice().sort((a,b)=>new Date(b.start)-new Date(a.start)).forEach(s=>{ const row=$('#sessionRowTpl').content.firstElementChild.cloneNode(true); row.querySelector('.date').textContent=dateDisp(s.start); row.querySelector('.task').textContent=s.taskName; row.querySelector('.tag').textContent=s.tag||'—'; row.querySelector('.dur').textContent=fmt(s.duration); wrap.appendChild(row); }); }
  function renderTodaySummary(){ const wrap=$('#todaySummary'); wrap.innerHTML=''; const today=sessions.filter(s=>s.start.startsWith(todayStr())); const byTask={}; today.forEach(s=>{ byTask[s.taskName]=(byTask[s.taskName]||0)+s.duration; }); const total=today.reduce((a,b)=>a+b.duration,0); Object.entries(byTask).sort((a,b)=>b[1]-a[1]).forEach(([name,ms])=>{ const row=document.createElement('div'); row.className='row'; row.innerHTML=`<span>${name}</span><span>${fmt(ms)}</span>`; wrap.appendChild(row); }); const totalRow=document.createElement('div'); totalRow.className='row'; totalRow.style.fontWeight='800'; totalRow.innerHTML=`<span>Total</span><span>${fmt(total)}</span>`; wrap.appendChild(totalRow); }

  function exportCSV(){ const headers=['Date Start','Date End','Task','Tag','Duration (hh:mm:ss)','Duration ms']; const lines=[headers.join(',')]; sessions.forEach(s=>{ lines.push([dateDisp(s.start),dateDisp(s.end),`"${(s.taskName||'').replace(/"/g,'""')}"`,`"${(s.tag||'').replace(/"/g,'""')}"`,fmt(s.duration),s.duration].join(',')); }); const blob=new Blob([lines.join('\n')],{type:'text/csv'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='time-tracker-sessions.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); }

  function bindUI(){ $('#addTask').onclick=addTask; $('#startBtn').onclick=()=>{ if(!tasks.length){ alert('Add a task first'); return; } startTask(tasks[0].id); }; $('#pauseBtn').onclick=()=> state.paused ? resumeTask() : pauseTask(); $('#stopBtn').onclick=stopTask; $('#search').addEventListener('input',renderTasks); $('#tagFilter').addEventListener('change',renderTasks); $('#exportCsv').onclick=exportCSV; $('#clearAll').onclick=()=>{ if(!confirm('This will erase all tasks and sessions. Continue?')) return; store.remove(SK.TASKS); store.remove(SK.SESS); store.remove(SK.STATE); tasks=[]; sessions=[]; state={activeId:null,startAt:null,paused:false,pausedAt:null,elapsed:0}; renderTasks(); renderSessions(); renderTodaySummary(); $('#activeTimer').textContent='00:00:00'; $('#activeWrap .active-title').textContent='—'; $('#activeTag').textContent='Tag: —'; }; }

  function seedIfEmpty(){ if(tasks.length===0){ tasks=[{id:uid(),name:'Study JavaScript',tag:'Study'},{id:uid(),name:'UI Design Practice',tag:'Work'},{id:uid(),name:'Reading',tag:'Personal'}]; store.set(SK.TASKS,tasks); } }

  function init(){ initTheme(); seedIfEmpty(); renderTagFilter(); renderTasks(); renderSessions(); renderTodaySummary(); bindUI(); bindIdle(); if(state.activeId){ const t=tasks.find(x=>x.id===state.activeId); if(t){ $('#activeWrap .active-title').textContent=t.name; $('#activeTag').textContent='Tag: '+(t.tag||'—'); tick(); } else { store.remove(SK.STATE); } } }
  document.addEventListener('DOMContentLoaded', init);
})();