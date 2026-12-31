import {zodiacIntro,birthMarkup,bindBirth} from './astro-ui.mjs';
import {optionsMarkup,questionOptions,optionStatus,roleLine,periodPortal,periodMarkup,periodResult} from './reading-ui.mjs';
import {cardName,labelFor,layouts,setFaces,setLayout,setIntent} from './choices.mjs';
import {reversedGuide} from './reversed.mjs';
import {windowFor} from './periods.mjs';
import {guide} from './guide.mjs';
import {oracle, tarot, topics, zodiac} from './decks.mjs';
import {browserStore, changeCount, counts, dailyKey, historyKey, localDay, newRound, publicUrl, reading, synthesis,
  revealNext, roundKey, settingsKey, togglePick, validRound, version, freshRound, randomBelow} from './reading.mjs';
import {makePng} from './share.mjs';
import {dealDeck,moveDeck,settleDeckMotion} from './deck-motion.mjs';

const main = document.querySelector('#main');
const notice = document.querySelector('#notice');
const nav = document.querySelector('#nav');
const local = browserStore();
// The suspended round belongs to this tab. Only localStorage is shared across tabs.
const session = browserStore(() => window.sessionStorage);
const back = 'assets/cards/back.svg';
const defaults = {reduce:false,sound:false,large:false,motion:'full'};
const motionLabels = {off:'ปิด',light:'เบา',full:'เต็ม'};
function validMotion(value) {
  return value==='off' || value==='light' || value==='full';
}
const motionLevel = () => validMotion(settings.motion) ? settings.motion : defaults.motion;
const systemMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const effectiveMotion = () => settings.reduce || systemMotion?.matches ? 'reduce' : motionLevel();
let settings = {...defaults,...local.read(settingsKey)};
let round = session.read(roundKey);
if (!validRound(round) || round.mode === 'daily') round = null;
let dailyRound = null;
let suspendedRound = round;
let view = round ? 'round' : 'home';
let libraryGroup = 'ทั้งหมด';
let selectedSign = null;
let shareObjectUrl;
let shareBlob;
let audioContext;
let shownHistory;
let periodKind='day',periodTopic='overview',periodTimer;
// This transient text has no form name. Only DOM value/textContent see it.
let privateQuestion='';
function clearNote(){
  privateQuestion='';
  const input=main.querySelector('#private-question'),echo=main.querySelector('#private-echo');
  if(input)input.value='';
  if(echo){echo.replaceChildren();echo.hidden=true;}
}
function syncOptions(){
  const field=main.querySelector('#private-question');
  if(field){
    field.value=privateQuestion;
    syncQuestion();
    if(privateQuestion)field.closest('details').open=true;
  }
  const echo=main.querySelector('#private-echo');
  if(echo&&privateQuestion){
    echo.textContent='คำถามส่วนตัวของคุณ · '+privateQuestion;
    echo.hidden=false;
  }

}
function refreshOptions(){
  const status=main.querySelector('#round-options');
  if(!status)return;
  status.innerHTML=optionStatus(round);
  main.querySelector('#layout').value=round.layout||'';
  main.querySelector('#layout-guide').innerHTML=roleLine(round);
  main.querySelector('.pick-size [value="'+round.count+'"]').checked=true;
  const turn=main.querySelector('#turn');
  if(turn){
    turn.disabled=!!round.picks.length;
    turn.checked=!!round.useReversals;
    main.querySelector('#turn-hint').textContent=turn.disabled
      ?'หากต้องการเปลี่ยนวิธีอ่าน ให้ยกเลิกไพ่ที่เลือกไว้ทุกใบก่อน'
      :'เปิดเพื่อสุ่มตั้งตรงหรือกลับหัวเท่า ๆ กันทุกใบ เปลี่ยนได้ก่อนเลือกไพ่';
  }
}
function updatePeriod(force=false){
  clearTimeout(periodTimer);
  if(view!=='period'||document.hidden)return;
  const now=new Date(),span=windowFor(periodKind,now);
  const output=main.querySelector('.period-result');
  if(force||output.querySelector('[data-period-key]')?.dataset.periodKey!==span.key){
    output.innerHTML=periodResult(periodKind,periodTopic,now);
  }
  for(const b of main.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===periodKind));
  periodTimer=setTimeout(()=>updatePeriod(),Math.max(20,Math.min(span.end-now.getTime()+10,30000)));
}
function syncVisibility() {
  document.documentElement.toggleAttribute('data-page-hidden',document.hidden);
}
syncVisibility();
document.addEventListener('visibilitychange',()=>{
  syncVisibility();
  if(document.hidden)settleDeckMotion();
  updatePeriod();
});
window.addEventListener('pageshow',()=>updatePeriod());
window.addEventListener('focus',()=>updatePeriod());
main.addEventListener('input',e=>{
  if(e.target.id==='private-question')privateQuestion=e.target.value.slice(0,120);
});
function syncQuestion(){
  const select=main.querySelector('#intent'),full=main.querySelector('#full-intent');
  if(!select||!full)return;
  full.hidden=!select.value;
  full.textContent=select.value?select.options[select.selectedIndex].textContent:'';
}
function chooseOption(control){
  const setup=view==='tarot';
  if(!setup&&(view!=='round'||round.mode==='daily'||round.revealed))return false;
  if(control.name==='topic'){
    main.querySelector('#intent').innerHTML=questionOptions(control.value);syncQuestion();
    if(!setup){
      updateRound(setIntent({...round,topic:control.value},''));
      refreshOptions();
      main.querySelector('.picker-head .gold').textContent=roundLabel()+' · สำรับ '+round.order.length+' ใบ';
      announce('หัวข้อ'+topics[round.topic]+' อ่านตามหัวข้อใหม่ ยังคงไพ่ที่เลือกไว้ '+round.picks.length+' ใบ');
    }
    return true;
  }
  if(control.id==='intent')syncQuestion();
  const form=main.querySelector('#tarot-form');
  if(setup){
    const count=form.elements.count,layout=form.elements.layout;
    if(control===layout&&layout.value)count.value=String(layouts.find(l=>l.id===layout.value).roles.length);
    if(control===count)layout.value='';
    main.querySelector('#layout-guide').innerHTML=roleLine({count:Number(count.value),layout:layout.value});
    return true;
  }
  let next;
  if(control.id==='turn')next=setFaces(round,control.checked,randomBelow);
  else if(control.id==='intent')next=setIntent(round,control.value);
  else if(control.id==='layout')next=setLayout(round,control.value);
  else return false;
  if(next.count<round.picks.length&&!window.confirm('ผังนี้ใช้ '+next.count+' ใบ เก็บไพ่ที่เลือกไว้ตามลำดับ '+next.count+' ใบแรกหรือไม่?')){
    refreshOptions();return true;
  }
  updateRound(next);
  refreshPicks();
  announce((labelFor(round)||'อ่านตามหัวข้อทั่วไป')+' · เลือก '+round.count+' ใบ');
  return true;
}
let readOnly = !lockManager();

function applySettings() {
  const mode = effectiveMotion();
  if(mode==='reduce' || mode==='off')settleDeckMotion();
  document.documentElement.dataset.motion = mode;
  const state = main.querySelector('#motion-state');
  if(state) {
    state.textContent = 'กำลังใช้โหมด '+(mode==='reduce'
      ? ('ลดการเคลื่อนไหว · '+(settings.reduce?'ตามค่าที่เลือกในแอป':'ตามการตั้งค่าของเครื่อง'))
      : motionLabels[mode])+' · เวอร์ชัน '+version;
  }
  document.documentElement.dataset.text = settings.large ? 'large' : 'normal';
}
applySettings();
if(systemMotion?.addEventListener) systemMotion.addEventListener('change',applySettings);
else systemMotion?.addListener?.(applySettings);
window.addEventListener('resize',settleDeckMotion);

function focus(selector) {
  main.querySelector(selector)?.focus();
}

function announce(message, visible=true) {
  notice.textContent = message;
  const feedback = main.querySelector('#feedback');
  if (feedback && visible) {
    const line = document.createElement('span');
    line.textContent = message;
    feedback.replaceChildren(line);
  }
}

function disposeShare() {
  if (shareObjectUrl) URL.revokeObjectURL(shareObjectUrl);
  shareObjectUrl = undefined;
  shareBlob = undefined;
}

function button(label,action,extra='') {
  return '<button type="button" data-action="'+action+'" '+extra+'>'+label+'</button>';
}

function title(text) {
  return '<h1 id="page-title" tabindex="-1">'+text+'</h1>';
}

function home() {
  const portals = [
    ['♢','ไพ่ทาโรต์ / ยิปซี','เลือกหัวข้อแล้วเปิด 1–5 ใบ','tarot'],
    ['✧','ไพ่ออราเคิล','เลือกหัวข้อและเปิด 1–5 ใบจาก 12 ใบ','oracle'],
    ['☾','ไพ่ประจำวัน','เลือกเอง 1 ใบ · ตั้งตรง','daily'],
    ['☉','โหราศาสตร์ / ราศี','คำนวณดวงจากวันเกิด หรือเลือก 12 ราศี','zodiac']
  ];
  return '<section class="hero"><div class="hero-copy"><div aria-hidden="true" class="phases">☾ ◐ ● ◑ ☽</div>'
    + '<h1 id="page-title" tabindex="-1"><span class="wordmark" lang="en">ASTRAL TAROT</span></h1>'
    + '<p>สวัสดีค่ะ แม่หมอ ASTRAL เป็นตัวละครสมมติที่ชวนคุณอ่านไพ่เพื่อทบทวนตัวเอง เลือกเรื่องที่อยากถาม แล้วหยิบไพ่เองได้เลยนะคะ</p>'
    + button('✦ เปิดไพ่ 1 ใบ','quick','class="primary"') + '</div>'
    + '<div class="hero-art" aria-hidden="true">'+Array.from({length:5},()=>'<img src="'+back+'" alt="" width="160" height="240">').join('')+'</div></section>'
    + '<div class="portal-grid">'+portals.map(([icon,label,detail,action])=>button(
      '<span aria-hidden="true">'+icon+'</span><strong>'+label+'</strong><small>'+detail+'</small>',action,'class="portal"'
    )).join('')+'</div>'
    + periodPortal()
    + (suspendedRound ? button('กลับไปยังรอบที่เปิดค้าง','resume') : '');
}

const topicOrder = ['overview','work','love','money'];
function topicChoices(current) {
  return '<fieldset class="topic-choices"><legend>วันนี้คุณอยากถามเรื่องไหนคะ</legend>'
    + '<div>'+topicOrder.map(key=>'<label><input type="radio" name="topic" value="'+key+'"'+(current===key?' checked':'')+'>'
      + '<span>'+topics[key]+'</span></label>').join('')+'</div></fieldset>';
}

function tarotSetup() {
  return title('ไพ่ทาโรต์ / ยิปซี')+'<p class="compact">นึกถึงเรื่องที่อยากคุยกับแม่หมอ แล้วเลือกไพ่ 1–5 ใบจากทั้ง 78 ใบได้เลยค่ะ</p>'
    + '<form class="controls panel" id="tarot-form" autocomplete="off">'+topicChoices('overview')
    + optionsMarkup({mode:'tarot',topic:'overview',count:1},true)
    + '<label>จำนวนไพ่<select name="count"><option value="1">1 ใบ · มุมมองหลัก</option>'
    + '<option value="2">2 ใบ · สถานการณ์และก้าวถัดไป</option>'
    + '<option value="3">3 ใบ · สถานการณ์ / พิจารณา / เดินต่อ</option>'
    + '<option value="4">4 ใบ · สำรวจสิ่งที่ช่วยได้</option>'
    + '<option value="5">5 ใบ · มองทางเลือกหลายมุม</option></select></label>'
    + '<button type="submit" class="primary">สับไพ่และเลือก</button></form>'
    + (suspendedRound?.mode === 'tarot' ? button('กลับไปยังรอบที่เปิดค้าง','resume') : '');
}

function deckMarkup() {
  const size = round.order.length;
  const active = round.picks[round.picks.length-1] ?? 0;
  const sizes = round.mode==='daily' ? '' : '<fieldset class="pick-size"><legend class="sr-only">จำนวนไพ่</legend>'
    + counts.map(n=>'<label><input type="radio" name="pick-size" value="'+n+'"'+(n===round.count?' checked':'')+'><span>'+n+' ใบ</span></label>').join('')
    + '</fieldset>';
  const picks = round.order.map((_,slot)=>button(
    '<img src="'+back+'" alt="" width="160" height="240" draggable="false"><span class="card-number" aria-hidden="true">'+(slot+1)+'</span>',
    'pick','class="card-pick" data-slot="'+slot+'" aria-label="ไพ่ตำแหน่ง '+(slot+1)+'" tabindex="'+(slot===active?0:-1)+'"'));
  return '<section class="picker'+(round.mode==='oracle'?' picker-oracle':'')+'" aria-labelledby="page-title">'
    + optionsMarkup(round)
    + '<div class="picker-head"><div><p class="gold">'+roundLabel()+' · สำรับ '+size+' ใบ</p>'+title('เลือกไพ่ '+round.count+' ใบ')+'</div>'
    + sizes + '</div>'
    + (round.mode==='daily'?'':topicChoices(round.topic))
    + (round.mode==='daily'?'<p class="option-hint">เลือกไพ่ตั้งตรง 1 ใบสำหรับวันนี้ตามวันที่ของเครื่อง บันทึกได้เมื่อคุณยืนยัน</p>':'<div id="round-options"></div>')
    + '<p id="pick-help">แตะไพ่เพื่อเลือก แตะซ้ำเพื่อยกเลิก<span class="sr-only"> ใช้ลูกศรเลื่อนตำแหน่ง Home ไปใบแรก End ไปใบสุดท้าย เมื่อเลือกครบ กด Shift และ Tab เพื่อไปที่ปุ่มยืนยัน</span></p>'
    + '<div class="picker-bar"><div class="pick-summary"><strong id="pick-count"></strong><span id="pick-order"></span></div>'
    + button('สับสำรับใหม่','reshuffle','class="shuffle"')
    + button('ยืนยันและพลิกใบแรก','reveal','id="confirm" class="primary" disabled')+'</div>'
    + '<div class="deck-stage"><div class="deck-grid" role="group" aria-label="ไพ่คว่ำทั้ง '+size+' ใบ" aria-describedby="pick-help">'+picks.join('')+'</div></div></section>';
}

function refreshPicks() {
  const {picks,count} = round;
  if(round.mode!=='daily'){
    main.querySelector('#page-title').setAttribute('aria-describedby','options-title');
    refreshOptions();
  }
  main.querySelector('#page-title').textContent = 'เลือกไพ่ '+count+' ใบ';
  main.querySelector('#pick-count').textContent = 'เลือกแล้ว '+picks.length+' / '+count+' ใบ';
  main.querySelector('#pick-order').textContent = picks.map(n=>n+1).join(' · ');
  main.querySelector('#confirm').disabled = picks.length!==count;
  for (const card of main.querySelectorAll('.card-pick')) {
    const rank = picks.indexOf(Number(card.dataset.slot));
    card.setAttribute('aria-pressed',String(rank>=0));
    if (rank>=0) card.setAttribute('aria-description','เลือกเป็นใบที่ '+(rank+1));
    else card.removeAttribute('aria-description');
  }
}

function cardNotes(item,index) {
  const source = item.card.group==='ออราเคิล'?'ภาพเปรียบเทียบของออราเคิล':'สัญลักษณ์ตามตำราไรเดอร์–เวต–สมิท';
  return '<details class="card-notes"><summary>อ่านที่มาและข้อควรระวัง</summary>'
    + '<strong>'+source+'</strong><p>'+item.symbol+'</p>'
    + (item.reversed?'<strong>ที่มาของคำอ่านกลับหัว</strong><p>'+reversalNote(item)+'</p>':'')
    + '<strong>ข้อควรระวัง</strong><p>'+item.caution+'</p>'
    + (index===round.count-1||item.roleText?'':'<strong>แม่หมออยากชวนคุณคิดต่อ</strong><p>'+item.question+'?</p>')+'</details>';
}

function reversalNote(item) {
  return item.card.id==='cups-2'?item.source:'แนวเดิมในตำราเวต · '+item.source+' ส่วนคำอ่านตามหัวข้อเป็นการตีความร่วมสมัย';
}
function faceClass(item){
  return item.reversed?' class="reversed"':'';
}
function resultCard(item, index, animate) {
  return '<article id="result-'+index+'" tabindex="-1" class="result-card'+(animate?' revealed':'')+'">'
    + '<div class="card-intro"><span class="card-turn"><img'+faceClass(item)+' src="'+item.card.image+'" alt="" width="160" height="240"></span>'
    + '<div><p class="gold">'+item.position+'</p><h3>'+cardName(item)+'</h3><p class="en" lang="en">'+item.card.en+'</p></div></div>'
    + (item.roleText?'<p class="role-copy">'+item.roleText+'</p>':'')
    + '<p>'+item.core+'</p><p class="card-lens"><strong>'+topics[round.topic]+'</strong> '+item.perspective
    + (item.angle?' '+item.angle:'')+'</p>'
    + '<p class="case"><strong>ตัวอย่างสมมติ</strong> '+item.scene+'</p>'
    + '<p class="card-topic"><strong>คำแนะนำจากแม่หมอ</strong> '+item.meaning+'</p>'+cardNotes(item,index)+'</article>';
}

function summaryText(entry) {
  const paragraphs=synthesis(entry);
  return paragraphs.map((text,i)=>{
    const label = i===0?'คำตอบสั้น ๆ จากแม่หมอ':i===paragraphs.length-1?'แนวโน้มที่ควรสังเกต':i===paragraphs.length-2?'ตัวอย่างสมมติและสิ่งที่ลองทำได้':'';
    return (label?'<strong class="summary-label">'+label+'</strong>':'')+'<p>'+text.replace(/^ตัวอย่างเช่น /,'').replace(/^(.*?นะคะ) (?=ไพ่|พออ่าน)/,'$1<br><br> ')+'</p>';
  }).join('');
}

function summaryPanel(items, animate) {
  const links=items.map((item,index)=>button('<img'+faceClass(item)+' src="'+item.card.image+'" alt="" width="80" height="120">'
    +(round.layout?'<span aria-hidden="true">'+(index+1)+'</span>':''),
    'focus-card','data-index="'+index+'" aria-label="อ่านใบที่ '+(index+1)+' '+cardName(item)+(round.layout?' '+item.position:'')+'"')).join('');
  return '<section class="panel synthesis'+(animate?' reveal-line':'')+'" aria-labelledby="summary-title"><h2 id="summary-title">คำทำนายรวม</h2>'
    + '<div class="draw-strip">'+links+'</div><p class="jump-hint">แตะภาพเพื่ออ่านความหมายรายใบ</p>'
    + (round.layout?'<p class="role-list">'+roleLine(round)+'</p>':'')
    + '<div class="story">'+summaryText(round)+'</div>'
    + '<p class="fineprint">คำอ่านร่วมสมัยเพื่อทบทวนตัวเอง '+(round.mode==='oracle'?'จากข้อความออราเคิลต้นฉบับ ':'')+'ไม่รับประกันอนาคต</p>'
    + '<p id="storage-note" hidden></p>'
    + '<div class="actions">'+button(round.mode==='daily'?'บันทึกไพ่วันนี้':'บันทึกผล','save','data-write')
    + button('ดูรูปสำหรับแชร์','preview')+button('คัดลอกลิงก์หน้าหลัก','copy')
    + (round.mode==='daily'?'':button('เริ่มรอบใหม่','restart'))+'</div>'
    + '<label for="link-field" hidden id="link-label">ลิงก์หน้าหลักสำหรับคัดลอกด้วยตนเอง</label>'
    + '<input id="link-field" type="url" readonly hidden><p id="feedback"></p>'
    + '<section id="share-panel" hidden></section></section>';
}

function roundLabel() {
  if (round.mode === 'daily') return 'ไพ่ประจำวัน · '+round.day;
  return (round.mode==='oracle'?'ออราเคิล':'ทาโรต์')+' · '+topics[round.topic];
}

function resultMarkup(animate) {
  const items = reading(round);
  const complete = round.revealed === round.count;
  return '<div class="reading-top">'+title(complete?'ผลการเปิดไพ่':'พลิกไพ่ทีละใบ')
    + '<p class="gold">'+roundLabel()+' · '+(complete?round.count:round.revealed+' / '+round.count)+' ใบ</p></div>'
    + (labelFor(round)?'<p class="round-context">'+labelFor(round)+'</p>':'')
    + '<p id="private-echo" hidden></p>'
    + '<div class="'+(complete?'reading-complete':'reading-progress')+'">'+(complete?summaryPanel(items,animate):'')
    + '<section class="results"><h2>ความหมายรายใบ</h2>'
    + items.map((item,i)=>resultCard(item,i,animate && i===items.length-1)).join('')+'</section>'
    + (complete?'':'<div class="confirm">'+button('พลิกใบที่ '+(round.revealed+1),'reveal','id="confirm" class="primary"')+'</div>')+'</div>';
}

function roundMarkup(animate) {
  return round.revealed ? resultMarkup(animate) : deckMarkup();
}

function sourceHelp() {
  return '<details class="source-help"><summary>วิธีอ่านไพ่และแหล่งที่มา</summary>'
    + '<p>อ่านตามลำดับที่เลือก ตำแหน่งแรกบอกประเด็นที่กำลังมอง ตำแหน่งสุดท้ายของชุดหลายใบชวนคิดว่าจะทำอะไรต่อ ดูหัวข้อเหนือชื่อไพ่เพื่อเข้าใจบทบาทของใบกลาง</p>'
    + '<p>ไพ่ทาโรต์ 78 ใบใช้แนวไรเดอร์–เวต–สมิท อ่านตั้งตรงเป็นค่าเริ่มต้น เมื่อเปิดไพ่กลับหัว แต่ละใบสุ่มทิศเท่า ๆ กันหนึ่งครั้งและคงทิศนั้นจนสับใหม่ คำอธิบายสัญลักษณ์อ้างถึงภาพดั้งเดิมที่ Pamela Colman Smith ออกแบบ ภาพย่อในแอปวาดขึ้นใหม่จึงอาจแสดงรายละเอียดต่างกัน</p>'
    + '<p><strong>ต้นฉบับ</strong> เอ. อี. เวต (A. E. Waite), <cite lang="en">The Pictorial Key to the Tarot</cite> พิมพ์ครั้งแรก ค.ศ. 1910 ฉบับพิมพ์ซ้ำ ค.ศ. 1922 บน Wikisource ภาค II §2 อธิบายไพ่ชุดใหญ่ ภาค III §2–3 รวบรวมภาพและแนวอ่านของไพ่ชุดเล็กกับคำพยากรณ์ดั้งเดิม</p>'
    + '<a href="https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">เปิดต้นฉบับภาษาอังกฤษบน Wikisource (เว็บไซต์ภายนอก)</a>'
    + '<p><strong>ไพ่กลับหัว</strong> อิงคำอ่านในภาค III §2–3 ของเวต บางใบยังมีด้านที่ดี เช่น สี่ไม้เท้า คำอ่านสองถ้วยกลับหัวเป็นการขยายความจากภาพเพราะตอนนี้ไม่มีคำกลับหัวแยก ไพ่ประจำวันและออราเคิลอ่านตั้งตรง</p>'
    + '<p><strong>คำถามและตำแหน่ง</strong> คำอ่านใช้คำถามจากรายการกับผังที่คุณเลือก ข้อความที่คุณจดเองมีไว้ดูส่วนตัว ไม่มีระบบอ่านหรือตีความข้อความอิสระ</p>'
    + '<p><strong>การอ่านร่วมสมัย</strong> ความหมายที่นำมาใช้ในสี่หัวข้อ ตำแหน่ง ตัวอย่าง และคำทำนายรวมเขียนขึ้นเพื่อการสะท้อนตนเอง บางใบในตำรามีหลายความหมาย เราเลือกอธิบายส่วนที่สัมพันธ์กับภาพ ไพ่ชุดดาบไม่ใช่หลักฐานว่าใครคิดร้าย และภาพความตายไม่ทำนายการเสียชีวิต</p>'
    + '<p><strong>ออราเคิล 12 ใบ</strong> เป็นข้อความและภาพเปรียบเทียบที่แต่งขึ้นสำหรับแอปนี้ แยกจากทาโรต์ดั้งเดิม ไพ่ประจำวันใช้ทาโรต์หนึ่งใบในหัวข้อภาพรวม</p>'
    + '<p>คำอ่านเป็นการตีความตามความเชื่อเพื่อความบันเทิง ไม่มีหลักฐานทางวิทยาศาสตร์ยืนยันอนาคต ควรใช้ข้อมูลจริงและคำปรึกษาที่เหมาะสมในการตัดสินใจสำคัญ</p></details>';
}

function library() {
  const groups = ['ทั้งหมด','ไพ่ชุดใหญ่','ไม้เท้า','ถ้วย','ดาบ','เหรียญ','ออราเคิล'];
  const cards = [...tarot,...oracle].filter(card=>libraryGroup==='ทั้งหมด' || card.group===libraryGroup);
  return title('คลังไพ่')+'<p class="compact">ทาโรต์ 78 ใบและออราเคิล 12 ใบ เลือกไพ่เพื่ออ่านความหมาย</p>'+sourceHelp()
    + '<div class="controls"><label>ชุดไพ่<select id="library-group">'
    + groups.map(group=>'<option'+(group===libraryGroup?' selected':'')+'>'+group+'</option>').join('')
    + '</select></label></div><div id="card-detail"></div><div class="library-grid">'
    + cards.map(card=>button('<img src="'+card.image+'" alt="" loading="lazy" width="160" height="240">'
      + '<span>'+card.th+'</span><small lang="en">'+card.en+'</small>','library-card',
      'class="library-card" data-card="'+card.id+'"')).join('')+'</div>';
}

function detail(id) {
  const card = [...tarot,...oracle].find(item=>item.id===id);
  if (!card) return;
  const entry=guide.get(id);
  const source = card.group==='ออราเคิล'?'ออราเคิลต้นฉบับของแอป':'ภาพในตำราไรเดอร์–เวต–สมิท';
  const descriptions=topicOrder.map(key=>'<section><h3>'+topics[key]+'</h3><p>'+entry.lenses[key].perspective+'</p>'
    + '<p class="card-topic"><strong>คำแนะนำจากแม่หมอ</strong> '+card.meanings[key]+'</p>'
    + '<p class="case"><strong>ตัวอย่างสมมติ</strong> '+entry.lenses[key].scene+'</p></section>').join('');
  main.querySelector('#card-detail').innerHTML = '<article class="panel guide-entry">'
    + '<div class="card-intro"><img src="'+card.image+'" width="100" height="150" alt="">'
    + '<div><p class="gold">'+card.group+'</p><h2 id="detail-title" tabindex="-1">'+card.th+'</h2>'
    + '<p lang="en">'+card.en+'</p></div></div><h3>'+source+'</h3><p>'+entry.symbol+'</p>'
    + '<h3>ความหมายร่วมสมัย</h3><p>'+entry.core+'</p><p><strong>ข้อควรระวัง</strong> '+entry.caution+'</p>'
    + descriptions+(reversedGuide.has(id)?reversedDetail(card):'')+'<p class="gold">'+entry.question+'?</p>'+button('ปิดรายละเอียด','close-detail','data-card="'+id+'"')+'</article>';
  focus('#detail-title');
}

function reversedDetail(card) {
  const entry=reversedGuide.get(card.id);
  return '<details class="reverse-detail"><summary>อ่านเมื่อไพ่กลับหัว</summary><p>'+reversalNote({...entry,card})+'</p><p>'+entry.core+'</p>'
    +topicOrder.map(k=>'<p><strong>'+topics[k]+'</strong> · '+entry.lenses[k].perspective+' ลอง'+entry.lenses[k].focus+'</p>').join('')
    +'<p><strong>ข้อควรระวัง</strong> '+entry.caution+'</p></details>';
}
function signs() {
  const detail = selectedSign===null?'':'<section class="panel" id="sign-detail"><h2 tabindex="-1" id="sign-title">'
    + zodiac[selectedSign][1]+'</h2><p>'+zodiac[selectedSign][3]+'</p></section>';
  return title('โหราศาสตร์')+zodiacIntro()+'<h2>เลือกอ่าน 12 ราศี</h2><p class="compact">หากอยากดูภาพรวมโดยไม่กรอกข้อมูลเกิด คุณเลือกราศีที่สนใจได้เลยค่ะ</p>'
    + '<div class="sign-grid">'+zodiac.map(([symbol,th,en],index)=>button('<span aria-hidden="true">'+symbol+'</span><strong>'+th
      + '</strong><small lang="en">'+en+'</small>','sign','class="sign" data-sign="'+index+'" aria-pressed="'+(selectedSign===index)+'"')).join('')
    + '</div>'+detail;
}

function historyItems(saved) {
  return Array.isArray(saved) ? saved.filter(entry=>validRound(entry?.round) && entry.round.revealed===entry.round.count
    && entry.round.mode!=='daily' && typeof entry.time==='number' && Number.isFinite(entry.time)) : [];
}

function newRecordId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)),part=>part.toString(16).padStart(8,'0')).join('');
}

// Derive a stable key for pre-0.4.2 records without rewriting stored readings.
function roundIdentity(entry) {
  const parts=[entry.mode,entry.topic,entry.day,entry.count,entry.order,entry.picks,entry.revealed];
  if(entry.layout||entry.intent||entry.useReversals)parts.push(entry.layout??null,entry.intent??null,entry.useReversals?entry.faces:null);
  return parts;
}

function recordKey(id, legacy) {
  return encodeURIComponent(JSON.stringify(typeof id==='string' ? ['id',id] : ['legacy',...legacy]));
}

function historyIdentity(entry) {
  return recordKey(entry.id,[entry.time,...roundIdentity(entry.round)]);
}

function dailyIdentity(entry) {
  return recordKey(entry.id,[...roundIdentity(entry)])+'-'+entry.day+'-'+entry.order[entry.picks[0]];
}

function validDaily(saved) {
  return validRound(saved) && saved.mode==='daily' && saved.revealed===1;
}

function storedDaily() {
  const saved = local.read(dailyKey);
  return validDaily(saved) ? saved : null;
}

function lockManager() {
  try {
    const locks = navigator.locks;
    return typeof locks?.request==='function' ? locks : null;
  } catch { return null; }
}

function showReadOnlyState() {
  const note = main.querySelector('#storage-note');
  if (!readOnly || !note) return;
  note.hidden = false;
  note.textContent = 'ประวัติอ่านได้อย่างเดียว เบราว์เซอร์นี้ป้องกันการเขียนทับกันระหว่างแท็บไม่ได้ '
    + 'จึงบันทึกหรือลบประวัติและไพ่ประจำวันไม่ได้ การตั้งค่าที่เปลี่ยนจะใช้ในหน้านี้เท่านั้น';
  if (view==='history' || view==='settings') {
    note.textContent += ' หากต้องการล้างข้อมูลทั้งหมดของเว็บไซต์ ให้เปิดการตั้งค่าเบราว์เซอร์ เลือกข้อมูลเว็บไซต์ แล้วล้างข้อมูลของเว็บไซต์นี้ รวมถึงการตั้งค่าและไฟล์ออฟไลน์';
  } else if (round.mode==='daily') {
    note.textContent += ' ไพ่ประจำวันใบใหม่จะอยู่ในหน้านี้จนกว่าจะโหลดหน้าใหม่หรือปิดแท็บ';
  }
  for (const control of main.querySelectorAll('[data-write]')) control.disabled = true;
}

async function changeSaved(callback) {
  if (readOnly) return;
  let status;
  try {
    // Match the origin-wide storage keys, regardless of the URL used to open the app.
    const locks = lockManager();
    if (locks) {
      await locks.request(historyKey,lock=>{
        if (lock?.mode==='exclusive' && lock.name===historyKey) status = callback();
      });
    }
  } catch {
    // A denied lock must never lead to a second, unlocked attempt.
    status = undefined;
  }
  if (status===undefined) {
    readOnly = true;
    showReadOnlyState();
  }
  return status;
}

function history() {
  const records = local.read(historyKey);
  const saved = historyItems(records);
  const daily = storedDaily();
  shownHistory = [[historyKey,records===null ? null : saved],[dailyKey,daily]];
  const list = saved.map(item=>{
    const {round:entry,time} = item;
    return '<article class="history-row"><h3>'
      + reading(entry).map(cardName).join(' · ')+'</h3><p>'
      + new Date(time).toLocaleDateString('th-TH')+'</p>'+(labelFor(entry)?'<p>'+labelFor(entry)+'</p>':'')+reading(entry).map(item=>'<p><strong class="gold">'
      + item.position+'</strong> · '+item.meaning+'</p>').join('')
      + '<details class="saved-reading"><summary>คำทำนายรวม · '+topics[entry.topic]+'</summary>'+summaryText(entry)+'</details>'
      + button('ลบรายการนี้','remove-one','data-write data-entry="'+historyIdentity(item)+'"')+'</article>';
  }).join('');
  return title('ประวัติในเบราว์เซอร์นี้')+'<p class="compact">แสดงผลที่คุณเลือกบันทึกบนเบราว์เซอร์นี้</p>'
    + '<p id="storage-note" hidden></p>'
    + (daily?'<article class="history-row"><h3>ไพ่ประจำวัน · '+daily.day+'</h3><p>'+reading(daily)[0].card.th
      + ' · '+reading(daily)[0].meaning+'</p>'+button('ลบไพ่ประจำวันที่บันทึก','remove-daily','data-write data-entry="'+dailyIdentity(daily)+'"')+'</article>':'')
    + list+(list||daily?button('ลบประวัติทั้งหมด','clear-history','data-write'):'<p class="panel">ยังไม่มีผลที่บันทึก</p>')+'<p id="feedback"></p>';
}

function settingsMarkup() {
  const switches = [['reduce','ลดการเคลื่อนไหว'],['sound','เสียงสั้นเมื่อพลิกไพ่'],['large','เพิ่มขนาดข้อความ']];
  return title('ตั้งค่า')+'<p id="storage-note" hidden></p><fieldset><legend>การแสดงผลและเสียง</legend>'+switches.map(([key,label])=>
    '<label class="setting"><input type="checkbox" name="'+key+'"'+(settings[key]?' checked':'')+'>'+label+'</label>').join('')
    + '<label for="motion-level" class="motion-setting">ภาพเคลื่อนไหว<select name="motion" id="motion-level" aria-describedby="motion-hint">'
    + Object.entries(motionLabels).map(([key,label])=>'<option value="'+key+'"'+(motionLevel()===key?' selected':'')+'>'+label+'</option>').join('')
    + '</select></label><p class="motion-hint" id="motion-hint">โหมดเต็มเปิดฉากดาวและการสับไพ่แบบเต็ม โหมดเบาสลับไพ่เร็วขึ้นและไม่มีดาวเคลื่อนที่ ฉากจะหยุดเมื่อซ่อนแท็บ</p><p id="motion-state" class="motion-state" role="status"></p>'
    + '</fieldset><section class="panel"><h2>ความเป็นส่วนตัว</h2>'
    + '<p>เมื่อเบราว์เซอร์รองรับการบันทึก ผลที่เลือกเก็บรวมถึงไพ่ประจำวันจะอยู่ในเบราว์เซอร์นี้และลบได้จากหน้าประวัติ รอบที่เปิดค้างของทาโรต์และออราเคิลอยู่ในเซสชันของแท็บเพื่อรองรับการโหลดซ้ำ</p>'
    + '<p>คำถามจากรายการและผังที่เลือกจะอยู่กับรอบไพ่ ข้อความที่จดเองอยู่ในหน้านี้ชั่วคราว ไม่รวมในประวัติ ลิงก์ หรือรูปแชร์</p>'
    + '<p>ชื่อเล่นและข้อมูลเกิดใช้เฉพาะหน้าอ่านดวง ไม่มีการส่งออกหรือบันทึกลงประวัติ รูปแชร์ หรือลิงก์ เมื่อออกจากหน้านี้หรือกดล้าง ข้อมูลจะถูกนำออกจากหน้า</p><p>แอปสร้างรูปแชร์บนเครื่องของคุณและคัดลอกเฉพาะลิงก์หน้าหลัก</p>'
    + '</section><p id="feedback"></p>';
}

const screens = {home,period:()=>periodMarkup(periodKind,periodTopic,title,topicChoices),tarot:tarotSetup,round:roundMarkup,library,zodiac:signs,natal:birthMarkup,history,settings:settingsMarkup};

function render({moveFocus=true,animate=false,arrive=false}={}) {
  settleDeckMotion();
  disposeShare();
  document.documentElement.dataset.scene = view==='round' ? round.mode : view;
  main.innerHTML = screens[view](animate);
  if(arrive) {
    // A fresh decorative layer can enter while the view is already usable.
    main.insertAdjacentHTML('beforeend','<div class="view-light" aria-hidden="true"></div>');
  }
  if(view==='settings')applySettings();
  if(view==='natal')bindBirth(main);
  syncOptions();updatePeriod();
  if (view==='round' && !round.revealed) refreshPicks();
  showReadOnlyState();
  for (const control of nav.querySelectorAll('[data-view]')) {
    if (control.dataset.view === (view==='round'?'tarot':view)) control.setAttribute('aria-current','page');
    else control.removeAttribute('aria-current');
  }
  notice.textContent = '';
  if (moveFocus) focus('#page-title');
}

function go(target, options) {
  if(target!=='round')clearNote();
  const arrive = view !== target;
  view = target;
  render({arrive,...options});
}

function updateRound(next) {
  round = next;
  if (next.mode === 'daily') dailyRound = next;
  else {
    suspendedRound = next;
    session.save(roundKey,next);
  }
}

// Keep the suspended non-daily session while visiting the daily screen.
function resume() {
  if (!suspendedRound) return;
  round = suspendedRound;
  go('round');
}

function begin(mode,topic='overview',count=1,options={}) {
  if (mode === 'daily') {
    const today = localDay();
    const saved = storedDaily();
    const existing = saved?.day===today ? saved : dailyRound?.day===today ? dailyRound : null;
    updateRound(existing ?? newRound('daily','overview',1,today));
  } else updateRound(freshRound({...options,mode,topic,count,day:null}));
  const level = effectiveMotion();
  const deal = !round.revealed && (level==='full' || level==='light')
    && !document.hidden && typeof Element.prototype.animate==='function';
  go('round',{moveFocus:!deal});
  if (deal) {
    // WebKit can complete the heading's default focus scroll after the deal begins.
    main.querySelector('#page-title').focus({preventScroll:true});
    dealDeck(main.querySelector('.deck-grid'),level,main.querySelector('.picker-bar'));
  }
}

function ping() {
  if (!settings.sound) return;
  try {
    audioContext ??= new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.frequency.setValueAtTime(590,now);
    gain.gain.setValueAtTime(.07,now);
    gain.gain.exponentialRampToValueAtTime(.001,now+.17);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(now+.18);
  } catch { /* Sound availability varies by browser. */ }
}

async function save() {
  const current = round;
  const daily = current.mode === 'daily';
  const key = daily ? dailyKey : historyKey;
  const saved = await changeSaved(()=>local.change(key,stored=>{
    if (daily) {
      if (stored!==null && !validDaily(stored)) return;
      if (current.day!==localDay() || stored?.day>current.day) return;
      if (stored?.day===current.day) {
        if (stored.order[stored.picks[0]]!==current.order[current.picks[0]]) return;
        return stored;
      }
      return {...current,id:newRecordId()};
    }
    const entries = historyItems(stored);
    if (stored!==null && (!Array.isArray(stored) || entries.length!==stored.length)) return;
    const currentIdentity = JSON.stringify(roundIdentity(current));
    if (entries.some(item=>JSON.stringify(roundIdentity(item.round))===currentIdentity)) return entries;
    return [{id:newRecordId(),round:current,time:Date.now()},...entries].slice(0,50);
  }));
  if (view!=='round' || round!==current) return;
  if (saved===undefined) {
    announce('บันทึกไม่ได้ ประวัติอ่านได้อย่างเดียว คุณยังบันทึกผลเป็นรูปได้');
    return;
  }
  const unavailable = 'เบราว์เซอร์บล็อกการบันทึก ผลยังดูได้ในหน้าที่เปิดอยู่';
  if (saved===null) {
    announce(daily?'วันที่หรือไพ่ประจำวันเปลี่ยนแล้ว เปิดไพ่ประจำวันจากหน้าหลักอีกครั้ง'
      :'บันทึกไม่ได้ โปรดตรวจประวัติในเบราว์เซอร์นี้อีกครั้ง');
    return;
  }
  announce(saved?'บันทึกในเบราว์เซอร์นี้แล้ว':unavailable);
}

async function preview() {
  const current = round;
  const panel = main.querySelector('#share-panel');
  const trigger = main.querySelector('[data-action="preview"]');
  if (!trigger || trigger.disabled) return;
  trigger.disabled = true;
  trigger.setAttribute('aria-busy','true');
  announce('กำลังเตรียมรูป…');
  try {
    const blob = await makePng(current);
    if (!panel.isConnected || round!==current) return;
    disposeShare();
    shareBlob = blob;
    shareObjectUrl = URL.createObjectURL(blob);
    const file = new File([blob],'astral-tarot.png',{type:'image/png'});
    const nativeShare = navigator.canShare?.({files:[file]}) && typeof navigator.share==='function';
    panel.hidden = false;
    panel.innerHTML = '<h2 id="share-title" tabindex="-1">ตรวจรูปก่อนแชร์</h2>'
      + '<img src="'+shareObjectUrl+'" alt="ภาพสรุปไพ่พร้อมตำแหน่ง คำแนะนำ และคำทำนายรวม">'
      + '<div class="actions"><a class="action" href="'+shareObjectUrl+'" download="astral-tarot.png">บันทึกรูป PNG</a>'
      + (nativeShare?button('แชร์รูป','share'):'')+'</div>';
    announce('รูปพร้อมแล้ว',false);
    main.querySelector('#feedback')?.replaceChildren();
    focus('#share-title');
  } catch {
    if(panel.isConnected && round===current) announce('เบราว์เซอร์นี้สร้างรูป PNG ไม่ได้');
  } finally {
    trigger.removeAttribute('aria-busy');
    trigger.disabled = false;
  }
}

async function share() {
  if (!shareBlob) return;
  const file = new File([shareBlob],'astral-tarot.png',{type:'image/png'});
  if (!navigator.canShare?.({files:[file]})) return;
  try { await navigator.share({files:[file],title:'ASTRAL TAROT'}); }
  catch (error) {
    if (error.name!=='AbortError') announce('แชร์รูปไม่ได้ คุณสามารถบันทึกรูป PNG ได้');
  }
}

async function copy() {
  const input = main.querySelector('#link-field');
  const url = publicUrl(location.href);
  try {
    await navigator.clipboard.writeText(url);
    announce('คัดลอกลิงก์หน้าหลักแล้ว');
  } catch {
    if (!input?.isConnected) return;
    main.querySelector('#link-label').hidden = false;
    input.value = url;
    input.hidden = false;
    input.focus();
    input.select();
    announce('เลือกลิงก์แล้ว คัดลอกด้วยเมนูของเบราว์เซอร์ได้');
  }
}

async function removeHistory(action, identity) {
  const snapshot = shownHistory;
  const status = await changeSaved(()=>{
    if (action==='clear-history') return local.clearIfUnchanged(snapshot);
    if (action==='remove-daily') {
      return local.change(dailyKey,current=>validDaily(current) && dailyIdentity(current)===identity ? null : undefined);
    }
    return local.change(historyKey,current=>{
      const matches = historyItems(current).filter(item=>historyIdentity(item)===identity);
      if (matches.length!==1) return;
      return current.filter(item=>item!==matches[0]);
    });
  });
  if (view!=='history') return;
  render();
  if (status===undefined) {
    announce('ลบไม่ได้ ประวัติอ่านได้อย่างเดียว ดูวิธีล้างข้อมูลเว็บไซต์ด้านบน');
    return;
  }
  const stale = 'รายการที่แสดงเปลี่ยนแล้วหรือถูกลบไปแล้ว';
  announce(status===null?stale:status?'ลบผลที่บันทึกแล้ว':'เบราว์เซอร์บล็อกการลบข้อมูลจากพื้นที่จัดเก็บ');
}

main.addEventListener('submit',event=>{
  if (event.target.id !== 'tarot-form') return;
  event.preventDefault();
  const form = new FormData(event.target);
  begin('tarot',form.get('topic'),Number(form.get('count')),{intent:form.get('intent'),layout:form.get('layout'),useReversals:form.has('turn')});
});

main.addEventListener('change',async event=>{
  const control = event.target;
  if (view==='period'&&control.name==='topic'&&topicOrder.includes(control.value)) {
    periodTopic=control.value;
    updatePeriod(true);
    return;
  }
  if(chooseOption(control))return;
  if (control.name==='pick-size' && view==='round' && round.mode!=='daily' && !round.revealed) {
    const next = changeCount(round,Number(control.value));
    if (next===round) return;
    if (next.count<round.picks.length && !window.confirm('เก็บไพ่ '+next.count+' ใบแรกที่เลือกและยกเลิกอีก '+(round.picks.length-next.count)+' ใบหรือไม่?')) {
      const original = main.querySelector('[name="pick-size"][value="'+round.count+'"]');
      original.checked = true;
      original.focus();
      return;
    }
    updateRound(next);
    refreshPicks();
    announce('เลือกแล้ว '+round.picks.length+' จาก '+round.count+' ใบ');
    return;
  }
  if (control.id==='library-group') {
    libraryGroup = control.value;
    render({moveFocus:false});
    focus('#library-group');
  }
  if (view==='settings' && Object.prototype.hasOwnProperty.call(defaults,control.name)) {
    const field = control.name;
    const value = field==='motion' ? control.value : control.checked;
    if (field==='motion' && !validMotion(value)) return;
    settings = {...settings,[field]:value};
    applySettings();
    const saved = await changeSaved(()=>local.change(settingsKey,stored=>{
      if (stored!==null && (typeof stored!=='object' || Array.isArray(stored))) return;
      return {...stored,[field]:value};
    }));
    if (!saved && control.isConnected) announce('ใช้ค่านี้ได้ในหน้าที่เปิดอยู่ เบราว์เซอร์บล็อกการบันทึก');
  }
});

// One Tab stop for the entire deck. Recompute the row width after any resize.
main.addEventListener('focusin',event=>{
  const card = event.target.closest('.card-pick');
  if (!card) return;
  settleDeckMotion();
  if (card.tabIndex===0) return;
  card.parentElement.querySelector('[tabindex="0"]').tabIndex = -1;
  card.tabIndex = 0;
});

main.addEventListener('keydown',event=>{
  const card = event.target.closest('.card-pick');
  if (!card || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const grid = card.parentElement;
  const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const slot = Number(card.dataset.slot);
  const last = grid.children.length-1;
  let next;
  switch (event.key) {
    case 'ArrowLeft': next = slot-1; break;
    case 'ArrowRight': next = slot+1; break;
    case 'ArrowUp': next = slot-columns; break;
    case 'ArrowDown': next = slot+columns; break;
    case 'Home': next = 0; break;
    case 'End': next = last; break;
    default: return;
  }
  event.preventDefault();
  settleDeckMotion();
  const target = grid.children[Math.max(0,Math.min(next,last))];
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'nearest'});
});

main.addEventListener('click',event=>{
  const control = event.target.closest('button[data-action]');
  if (!control) {
    if(event.target.closest('.deck-grid') && settleDeckMotion()==='shuffle')announce('สับสำรับแล้ว · เลือกไพ่ได้เลย');
    return;
  }
  switch (control.dataset.action) {
    case 'period':
      periodKind=control.dataset.kind;
      if(view==='period')updatePeriod(true);
      else {periodTopic='overview';go('period');}
      break;
    case 'tarot': go('tarot'); break;
    case 'quick': begin('tarot'); break;
    case 'focus-card': {
      const target = main.querySelector('#result-'+Number(control.dataset.index));
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
      break;
    }
    case 'daily': begin('daily'); break;
    case 'oracle': begin('oracle'); break;
    case 'zodiac': go('zodiac'); break;
    case 'natal': go('natal'); break;
    case 'resume': resume(); break;
    case 'pick': {
      if(settleDeckMotion()==='shuffle') {
        announce('สับสำรับแล้ว · เลือกไพ่ได้เลย');
        break;
      }
      const slot = Number(control.dataset.slot);
      const next = togglePick(round,slot);
      if (next===round) { announce('เลือกครบแล้ว แตะใบที่เลือกเพื่อยกเลิกหรือกดยืนยัน'); break; }
      updateRound(next);
      refreshPicks();
      control.focus({preventScroll:true});
      const rank = round.picks.indexOf(slot);
      control.classList.toggle('is-picked',rank>=0);
      announce((rank<0?'ยกเลิกไพ่ตำแหน่ง ':'เลือกไพ่ตำแหน่ง ')+(slot+1)+' · เลือกแล้ว '+round.picks.length+' จาก '+round.count+' ใบ');
      break;
    }
    case 'reshuffle': {
      if (round.picks.length && !window.confirm('สับใหม่และล้างไพ่ที่เลือกไว้หรือไม่?')) break;
      const previous = round.order, next = freshRound(round);
      updateRound(next);
      moveDeck(main.querySelector('.deck-grid'),previous,next.order,effectiveMotion(),main.querySelector('.picker-bar'));
      refreshPicks();
      announce('สับสำรับแล้ว');
      break;
    }
    case 'reveal': {
      if (round.mode === 'daily') {
        const today = localDay();
        const existing = storedDaily();
        if (round.day !== today || existing?.day === today) {
          begin('daily');
          break;
        }
      }
      const next = revealNext(round);
      if (next===round) break;
      updateRound(next);
      ping();
      render({animate:true});
      if (round.revealed<round.count && round.revealed>1) {
        const latest = main.querySelector('.result-card:last-child');
        if (latest.getBoundingClientRect().bottom>innerHeight) {
          latest.tabIndex = -1;
          latest.focus({preventScroll:true});
          latest.scrollIntoView({block:'start'});
        }
      }
      announce('เปิดใบที่ '+round.revealed+' · '+cardName(reading(round)[round.revealed-1]),false);
      break;
    }
    case 'restart': clearNote();begin(round.mode,round.topic,round.count,round); break;
    case 'library-card': detail(control.dataset.card); break;
    case 'close-detail':
      main.querySelector('#card-detail').replaceChildren();
      focus('[data-card="'+control.dataset.card+'"]');
      break;
    case 'sign':
      selectedSign = Number(control.dataset.sign);
      render({moveFocus:false});
      focus('#sign-title');
      break;
    case 'save': save(); break;
    case 'preview': void preview(); break;
    case 'share': void share(); break;
    case 'copy': void copy(); break;
    case 'remove-one':
    case 'remove-daily':
      void removeHistory(control.dataset.action,control.dataset.entry);
      break;
    case 'clear-history':
      if (window.confirm('ลบผลที่บันทึกทั้งหมดในเบราว์เซอร์นี้หรือไม่?')) void removeHistory('clear-history');
      break;
  }
});

nav.addEventListener('click',event=>{
  const target = event.target.closest('[data-view]')?.dataset.view;
  if (target) go(target);
});

document.querySelector('.brand').addEventListener('click',event=>{
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  go('home');
});

// Drop form nodes even when the browser keeps this document in its back/forward cache.
window.addEventListener('pagehide',()=>{
  settleDeckMotion();
  clearNote();clearTimeout(periodTimer);
  if(view==='natal') {
    view='home';
    render({moveFocus:false});
  }
});
render({moveFocus:false,arrive:true});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
