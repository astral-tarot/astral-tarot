import {topics,zodiac} from './decks.mjs';

const order=['overview','work','love','money'];
const number=(n,precision=2)=>n.toFixed(precision)+'°';
const circle=n=>((n%360)+360)%360;
function point(deg,radius) {
  const a=deg*Math.PI/180;
  return [(200-radius*Math.cos(a)).toFixed(2),(200+radius*Math.sin(a)).toFixed(2)];
}

// A fixed zero of Aries at the left, with longitudes increasing counterclockwise.
// Arcs denote sampled ranges. We do not draw an invented planet in the middle.
function wheel(pair=[]) {
  const line=(angle,inner,outer,props='')=>{
    const [x1,y1]=point(angle,inner),[x2,y2]=point(angle,outer);
    return '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" '+props+'/>';
  };
  const ring=(r,extra='')=>'<circle cx="200" cy="200" r="'+r+'" '+extra+'/>';
  const signs=zodiac.map(([symbol],index)=>{
    const [x,y]=point(15+index*30,157);
    return line(index*30,134,180)+'<text x="'+x+'" y="'+y+'" dy="0.34em">'+symbol+'︎</text>';
  }).join('');
  const ticks=Array.from({length:72},(_,i)=>line(i*5,182,i%6===0?196:i%3===0?191:187)).join('');
  const paths=pair.map((p,i)=>{
    const r=i?77:110,color=i?'#d9b9ff':'#ffdb87';
    const [x,y]=point(p.low,r),[u,v]=point(p.high,r);
    if(p.longitude===null) return '<path d="M'+x+' '+y+' A'+r+' '+r+' 0 0 0 '+u+' '+v+'" stroke="'+color+'" stroke-width="9" stroke-linecap="round"/>';
    return line(p.longitude,26,133,'stroke="'+color+'"')+'<circle cx="'+x+'" cy="'+y+'" r="8" stroke="#161023" stroke-width="2" fill="'+color+'"/>';
  }).join('');
  const star=Array.from({length:16},(_,i)=>point(i*22.5,i%2?7:(i%4?16:29)).join(',')).join(' ');
  return '<svg class="astro-wheel" viewBox="0 0 400 400" aria-hidden="true" fill="none" stroke="#cba575">'
    +ring(196,'opacity=".48"')+ring(180)+ring(134)+ticks+signs
    +'<g opacity=".46">'+ring(110)+ring(77)+ring(36)+Array.from({length:12},(_,i)=>line(i*30,37,134,'stroke-dasharray="2 6"')).join('')+'</g>'
    +(pair.length?paths:'<path stroke="#c7a1ec" opacity=".66" d="M90 200 L255 104.74 L255 295.26 Z M310 200 L145 104.74 L145 295.26 Z"/>')
    +'<polygon points="'+star+'" fill="#ffdb87"/></svg>';
}

export function zodiacIntro() {
  return '<section class="astro-intro panel"><div><p class="astro-kicker">WESTERN TROPICAL</p><h2>ดูดวงจากวันเกิด</h2>'
    +'<p>คุณอยากคุยกับแม่หมอเรื่องไหนคะ ลองดูตำแหน่งดาวในวันที่คุณเกิด แล้วเลือกอ่านเรื่องที่สนใจได้เลยค่ะ</p>'
    +'<button type="button" class="primary" data-action="natal">คำนวณจากวันเกิด</button>'
    +'<p class="fineprint">ไม่ต้องใช้ชื่อจริง • ไม่ทราบเวลาเกิดก็อ่านได้</p></div>'+wheel()+'</section>';
}

function topicControls(name) {
  return '<fieldset class="topic-choices"><legend>'+(name==='result-topic'?'เปลี่ยนหัวข้อจากดวงเดิม':'วันนี้คุณอยากถามเรื่องไหนคะ')
    +'</legend><div>'+order.map((key,i)=>'<label><input type="radio" name="'+name+'" value="'+key+'"'+(!i?' checked':'')+'><span>'+topics[key]+'</span></label>').join('')+'</div></fieldset>';
}
function field(id,label,attrs='') {
  return '<label for="'+id+'">'+label+'<input id="'+id+'" autocomplete="off" spellcheck="false" '+attrs+'></label>';
}
const choose=(id,label,options)=>'<label for="'+id+'">'+label+'<select autocomplete="off" id="'+id+'">'
  +options.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></label>';

export function birthMarkup() {
  return '<div class="natal"><div id="birth-entry"><p class="astro-kicker">WESTERN TROPICAL</p>'
    +'<h1 tabindex="-1" id="page-title">ดวงจากวันเกิด</h1>'
    +'<p>แม่หมอ ASTRAL เป็นตัวละครสมมติค่ะ เลือกหัวข้อแล้วกรอกวันเกิดตามเวลาท้องถิ่นของสถานที่เกิดได้เลย</p>'
    +'<p class="privacy-line">ข้อมูลนี้ใช้ในหน้านี้เท่านั้น ไม่ส่งออก ไม่เก็บในประวัติ และล้างเมื่อออกจากหน้านี้</p>'
    +'<form id="birth-form" autocomplete="off" novalidate>'+topicControls('birth-topic')
    +'<div class="birth-layout"><section class="panel"><h2>วันเกิดของคุณ</h2>'
    +field('nickname','ชื่อเล่น (ข้ามได้)','maxlength="40" placeholder="ใช้เรียกคุณเท่านั้น"')
    +choose('birth-era','ระบบปี',[['BE','พุทธศักราช (พ.ศ.)'],['CE','คริสต์ศักราช (ค.ศ.)']])
    +'<div class="birth-date">'+field('birth-day','วัน','inputmode="numeric" maxlength="2" placeholder="วัน" required')
    +field('birth-month','เดือน','inputmode="numeric" maxlength="2" placeholder="เดือน" required')
    +field('birth-year','ปี พ.ศ.','inputmode="numeric" maxlength="4" placeholder="เช่น 2543" required')+'</div>'
    +'<p class="birth-hint" id="date-help">พ.ศ. 2443–2643 ใช้ปีแบบปัจจุบัน โดยลบ 543 และไม่รับวันเกิดในอนาคต</p>'
    +'<label class="setting"><input type="checkbox" id="time-known">ทราบเวลาเกิด</label>'
    +'<div id="clock-box" hidden>'+field('birth-time','เวลาเกิดตามนาฬิกาท้องถิ่น','type="time" step="60"')+'</div>'
    +'<p class="birth-hint">หากไม่ทราบเวลา แม่หมอจะแสดงช่วงที่เป็นไปได้ตลอดวันค่ะ</p></section>'
    +'<section class="panel"><h2>เวลาและสถานที่</h2>'
    +choose('birth-zone','เขตเวลาในวันเกิด',[['unknown','ไม่ทราบเขตเวลา'],['thailand','ประเทศไทย (UTC+07:00)'],['manual','ระบุส่วนต่างจาก UTC เอง']])
    +'<div id="offset-box" hidden>'+field('birth-offset','ส่วนต่างจาก UTC','placeholder="เช่น +05:30 หรือ -04:00" maxlength="6"')+'</div>'
    +'<p class="birth-hint" id="zone-help"></p>'
    +choose('birth-location','สถานที่เกิด',[['unknown','ไม่ทราบพิกัด / ข้าม'],['coordinates','ระบุพิกัดในหน่วยองศา']])
    +'<div id="coordinates-box" hidden><div class="birth-coords">'
    +field('birth-lat','ละติจูด','placeholder="เช่น 13.75" maxlength="16"')
    +field('birth-lon','ลองจิจูด','placeholder="เช่น 100.50" maxlength="16"')+'</div>'
    +'<p class="birth-hint">ละติจูด −90 ถึง 90 และลองจิจูด −180 ถึง 180 ใช้เครื่องหมายลบทางใต้หรือทางตะวันตก ไม่ต้องระบุที่อยู่ค่ะ</p></div>'
    +'<p class="birth-hint">ต้องรู้เวลา เขตเวลา และพิกัดจึงจะดูลัคนาและเรือนได้ ระบบไม่ค้นหาตำแหน่งอัตโนมัติ</p>'
    +'<details><summary>ข้อจำกัดของเวลาในอดีต</summary><p>ใช้ปฏิทินเกรกอเรียนตลอดช่วงปี ถ้าเอกสารเก่าใช้ปีที่ขึ้นต้นเดือนเมษายน ให้เทียบเป็น ค.ศ. ก่อน ค่าชดเชย UTC ต้องตรงกับวันและเวลานั้น รวมเวลาฤดูร้อน ถ้าวันนั้นมีการปรับนาฬิกาและไม่แน่ใจ ให้เลือกไม่ทราบเขตเวลา ค่าชดเชยแบบวินาทีไม่รองรับ</p></details></section></div>'
    +'<p id="birth-error" class="form-error" role="alert" tabindex="-1" hidden></p>'
    +'<div class="birth-actions"><button class="primary" type="submit">อ่านดวงของคุณ</button>'
    +'<button type="button" data-astro="clear">ล้างข้อมูลเกิด</button>'
    +'<button type="button" data-action="zodiac">กลับไปดู 12 ราศี</button></div></form></div>'
    +'<section id="birth-result" hidden></section></div>';
}

const signNames=p=>p.signs.map(i=>zodiac[i][1]).join(' / ');
function degrees(p) {
  if(p.longitude!==null) return number(p.longitude);
  const wrap=Math.floor(p.low/360)!==Math.floor(p.high/360);
  return number(circle(p.low))+'–'+number(circle(p.high))+(wrap?' (ผ่าน 0°)':'');
}
function factPanel(chart,engine) {
  const {positions,aspects,houses,rising,exact}=chart;
  const text=exact?'คำนวณ ณ นาทีที่กรอก ตัวเลขเป็นค่าประมาณ หากใกล้รอยต่อราศีมากจะแสดงสองราศี'
    :'แสดงช่วงโดยประมาณจาก '+chart.sampleCount+' จุด ห่างกันไม่เกิน 30 นาที เผื่อการเคลื่อนระหว่างจุดและใกล้รอยต่อราศี เวลาเกิดจริงอาจทำให้อ่านได้ต่างกัน';
  const rows=positions.map(p=>'<li><div><strong>'+engine.bodyNames[p.body]+'</strong><small>'+degrees(p)+'</small></div><div>'+signNames(p)
    +(p.house?'<small>เรือนที่ '+p.house+'</small>':'')+'</div></li>').join('');
  const asc=rising?'<p><strong>ลัคนา</strong> '+signNames(rising)+' · '+number(rising.longitude)+'</p>'
    +(houses?'<p>เรือนแบบราศีเต็ม (Whole Sign) เริ่มที่ราศีลัคนา เรือนละหนึ่งราศี</p><ol class="houses">'
      +houses.map((sign,i)=>'<li>'+(i+1)+' · '+zodiac[sign][1]+'</li>').join('')+'</ol>'
      :'<p>ลัคนาใกล้รอยต่อราศี เวลาเพียงหนึ่งนาทีอาจเปลี่ยนผล จึงงดระบุเรือนค่ะ</p>')
    :'<p>ยังไม่แสดงลัคนาหรือเรือน เพราะ'+(!exact?'เวลาเกิดหรือเขตเวลายังไม่แน่ชัด':!chart.placeKnown?'ยังไม่มีพิกัดสถานที่เกิด':'ละติจูดอยู่ตั้งแต่ 66° เหนือหรือใต้ ซึ่งเกินขอบเขตที่รองรับ')+'</p>';
  return '<section class="panel positions"><h2>ตำแหน่งที่คำนวณได้</h2><p>'+text+'</p>'
    +'<p class="birth-hint">ลองจิจูดบนแนวสุริยวิถี 0–360° มองจากศูนย์กลางโลก เริ่มราศีเมษที่ 0° แบ่งช่วงละ 30° ตามระบบตะวันตกแบบทรอปิคัล</p>'
    +'<ul class="position-list">'+rows+'</ul>'+asc
    +'<details><summary>มุมสัมพันธ์ที่เข้าเกณฑ์ ('+aspects.length+')</summary>'
    +'<p>วัดระยะสั้นสุดระหว่างลองจิจูดสองดวง แสดงมุม 0°, 60°, 90°, 120° และ 180° ที่ต่างจากเกณฑ์ไม่เกิน 5° ตลอดช่วงที่ประเมิน นี่เป็นเกณฑ์ทางโหราศาสตร์ค่ะ</p>'
    +(aspects.length?'<ul class="aspect-list">'+aspects.map(a=>'<li>'+engine.bodyNames[a.a]+' กับ'+engine.bodyNames[a.b]+' · '+engine.angleNames[a.angle]+' ('+a.angle+'°)<small>ระยะ '+number(a.low)+(exact?'':'–'+number(a.high))+'</small></li>').join('')+'</ul>':'<p>ไม่มีคู่ที่เข้าเกณฑ์นี้ตลอดช่วงค่ะ</p>')
    +'</details><details><summary>วิธีคำนวณและความหมาย</summary>'
    +'<p>Astronomy Engine 2.1.19 (MIT) คำนวณตำแหน่งปรากฏตามสุริยวิถีและจุดวสันตวิษุวัตของวันเกิด ใช้พิกัดเฉพาะเพื่อหาลัคนาที่ขอบฟ้าด้านตะวันออก ไม่คิดการหักเหของแสง และตรวจช่วงก่อนกับหลังเวลาเกิดหนึ่งนาทีเพื่อดูความไวใกล้รอยต่อ</p>'
    +'<p>เผื่อ 0.02° ใกล้ขอบราศีของดาว การเผื่อช่วงเป็นการประมาณ ไม่ใช่ขอบเขตความผิดพลาดที่รับรอง ตัวเลขปัดทศนิยมสองตำแหน่ง การกำหนดราศี มุม และเรือนเป็นข้อตกลงในการอ่านดวง ตัวเลขนี้ไม่ได้พิสูจน์คำทำนาย</p></details></section>';
}

function uncertainty(chart) {
  const limits=[
    chart.knownTime?'':'ไม่ทราบเวลาเกิด จึงพิจารณาทั้งวันตามเวลาท้องถิ่น',
    chart.zoneKnown?'':'ไม่ทราบเขตเวลา จึงเผื่อ UTC−12 ถึง UTC+14 ค่าท้องถิ่นในอดีตบางแห่งอาจอยู่นอกช่วงนี้',
    chart.clipped?'จำกัดช่วงข้อมูลถึงเวลาปัจจุบันเท่านั้น':''
  ].filter(Boolean);
  return limits.length?'<p class="uncertainty">'+limits.join(' · ')+'</p>':'';
}

function readingPanel(chart,key,voice,engine) {
  const {parts,pair}=voice.interpretChart(chart,key);
  return '<div class="chart-reading"><figure>'+wheel(pair)
    +'<figcaption>'+pair.map((p,i)=>'<span class="planet-key k'+i+'">'+engine.bodyNames[p.body]+' · '+signNames(p)+'</span>').join('')
    +'<small>'+(chart.exact?'จุดแสดงลองจิจูดของดาวสองดวง':'เส้นสีแสดงช่วงของดาวสองดวง')+' วงนอกและวงในใช้แยกสีให้อ่านง่าย</small></figcaption></figure>'
    +'<div class="astro-copy"><p class="astro-kicker">คำอ่านตามความเชื่อ</p><h2>แม่หมออ่าน'+topics[key]+'</h2>'
    +parts.map(part=>'<h3>'+part.label+'</h3><p>'+part.text+'</p>').join('')
    +'<p class="fineprint">ใช้เพื่อความบันเทิงและทบทวนตัวเองนะคะ ตำแหน่งดาวไม่ได้ยืนยันว่าอะไรจะเกิดขึ้นกับคุณ</p></div></div>';
}

export function bindBirth(root) {
  const get=id=>root.querySelector('#'+id);
  const form=get('birth-form'),entry=get('birth-entry'),result=get('birth-result'),error=get('birth-error');
  const topic=()=>form.querySelector('input[name=birth-topic]:checked').value;
  let chart=null,engine,voice,revision=0;
  function updateFields() {
    const be=get('birth-era').value==='BE',zone=get('birth-zone').value;
    get('birth-year').parentElement.firstChild.textContent=be?'ปี พ.ศ.':'ปี ค.ศ.';
    get('birth-year').placeholder=be?'เช่น 2543':'เช่น 2000';
    get('date-help').textContent=be?'พ.ศ. 2443–2643 ใช้ปีแบบปัจจุบัน โดยลบ 543 และไม่รับวันเกิดในอนาคต':'ค.ศ. 1900–2100 ไม่รับวันเกิดในอนาคต';
    get('clock-box').hidden=!get('time-known').checked;
    get('coordinates-box').hidden=get('birth-location').value!=='coordinates';
    get('offset-box').hidden=zone!=='manual';
    get('zone-help').textContent=zone==='thailand'?'ใช้ UTC+07:00 ตั้งแต่ ค.ศ. 1921 หากเกิดก่อนหน้านั้น ระบุส่วนต่างจากหลักฐานในวันเกิดหรือเลือกไม่ทราบ':
      zone==='manual'?'ระบุเวลาชดเชยที่ใช้ในวันเกิด รวมเวลาฤดูร้อน ตั้งแต่ −12:00 ถึง +14:00':
      'ถ้าไม่ทราบ ระบบจะเผื่อเขตเวลาจาก UTC−12 ถึง UTC+14 และงดคำนวณลัคนาค่ะ';
    for(const id of ['clock-box','coordinates-box','offset-box']) {
      const box=get(id);
      for(const input of box.querySelectorAll('input')) input.disabled=box.hidden;
    }
    error.hidden=true;
  }
  function edit(reset) {
    revision++;
    chart=null;
    if(reset) form.reset();
    result.replaceChildren();
    result.hidden=true;
    result.classList.remove('reveal-line');
    entry.hidden=false;
    updateFields();
    get('page-title').focus();
  }
  function paint(key) {
    get('chart-story').innerHTML=readingPanel(chart,key,voice,engine);
    form.querySelector('input[value="'+key+'"]').checked=true;
  }
  form.addEventListener('change',updateFields);
  root.querySelector('.natal').addEventListener('click',e=>{
    const cmd=e.target.closest('[data-astro]')?.dataset.astro;
    if(cmd==='clear' || cmd==='edit')edit(cmd==='clear');
  });
  result.addEventListener('change',e=>{
    if(e.target.name==='result-topic' && order.includes(e.target.value))paint(e.target.value);
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const submit=form.querySelector('[type=submit]');
    if(submit.disabled)return;
    const request=++revision;
    submit.disabled=true;
    submit.setAttribute('aria-busy','true');
    submit.textContent='กำลังคำนวณ…';
    error.hidden=true;
    try {
      [engine,voice]=await Promise.all([import('./chart.mjs'),import('./astro-voice.mjs')]);
      if(!form.isConnected || revision!==request)return;
      const v=id=>get(id).value.trim();
      chart=engine.computeChart({era:v('birth-era'),year:v('birth-year'),month:v('birth-month'),day:v('birth-day'),
        time:get('time-known').checked?v('birth-time'):null,zone:v('birth-zone'),offset:v('birth-offset'),
        location:v('birth-location'),latitude:v('birth-lat'),longitude:v('birth-lon')});
      const key=topic();
      result.innerHTML='<p class="astro-kicker">WESTERN TROPICAL</p><h1 id="chart-heading" tabindex="-1"></h1>'
        +'<div class="birth-actions"><button type="button" data-astro="edit">แก้ข้อมูลเกิด</button>'
        +'<button type="button" data-astro="clear">ล้างข้อมูลเกิด</button></div>'
        +topicControls('result-topic')+uncertainty(chart)
        +'<div id="chart-story" aria-live="polite" aria-atomic="true"></div>'+factPanel(chart,engine);
      get('chart-heading').textContent='ดวงของคุณ'+v('nickname');
      result.querySelector('input[value="'+key+'"]').checked=true;
      paint(key);
      entry.hidden=true;
      result.hidden=false;
      result.classList.add('reveal-line');
      get('chart-heading').focus();
    } catch(err) {
      if(!form.isConnected || revision!==request)return;
      error.hidden=false;
      error.textContent=err instanceof RangeError?err.message:'ยังคำนวณไม่ได้ค่ะ ลองเปิดหน้าใหม่เมื่อดาวน์โหลดไฟล์ออฟไลน์ครบแล้ว';
      error.focus();
    } finally {
      submit.disabled=false;
      submit.removeAttribute('aria-busy');
      submit.textContent='อ่านดวงของคุณ';
    }
  });
  updateFields();
}
