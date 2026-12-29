import {oracle, tarot, topics, zodiac} from './decks.mjs';
import {browserStore, dailyKey, historyKey, localDay, newRound, publicUrl, reading, reflection,
  revealNext, roundKey, settingsKey, togglePick, validRound, version} from './reading.mjs';
import {makePng} from './share.mjs';

const main = document.querySelector('#main');
const notice = document.querySelector('#notice');
const nav = document.querySelector('#nav');
const local = browserStore();
// The suspended round belongs to this tab. Only localStorage is shared across tabs.
const session = browserStore(() => window.sessionStorage);
const back = 'assets/cards/back.svg';
const defaults = {reduce:false,sound:false,large:false};
let settings = {...defaults,...local.read(settingsKey)};
let round = session.read(roundKey);
if (!validRound(round) || round.mode === 'daily') round = null;
let dailyRound = null;
let suspendedRound = round;
let view = round ? 'round' : 'home';
let page = 0;
let libraryGroup = 'ทั้งหมด';
let selectedSign = null;
let shareObjectUrl;
let shareBlob;
let audioContext;
let shownHistory;
let readOnly = !lockManager();

function applySettings() {
  document.documentElement.dataset.motion = settings.reduce ? 'reduce' : 'system';
  document.documentElement.dataset.text = settings.large ? 'large' : 'normal';
}
applySettings();

function focus(selector) {
  main.querySelector(selector)?.focus();
}

function announce(message, visible=true) {
  notice.textContent = message;
  const feedback = main.querySelector('#feedback');
  if (feedback && visible) feedback.textContent = message;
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
    ['♢','ไพ่ทาโรต์ / ยิปซี','เลือกหัวข้อแล้วเปิด 1 หรือ 3 ใบ','tarot'],
    ['✧','ไพ่ออราเคิล','เลือกข้อความชวนทบทวนจาก 12 ใบ','oracle'],
    ['☾','ไพ่ประจำวัน','หนึ่งมุมมองสำหรับวันนี้','daily'],
    ['☉','โหราศาสตร์ / ราศี','เลือกอ่านธีมจาก 12 ราศี','zodiac']
  ];
  return '<section class="hero"><div class="hero-copy"><div aria-hidden="true" class="phases">☾ ◐ ● ◑ ☽</div>'
    + '<h1 id="page-title" tabindex="-1"><span class="wordmark" lang="en">ASTRAL TAROT</span></h1>'
    + '<p>ไม่เคยดูไพ่ก็เริ่มได้ นึกถึงเรื่องที่อยากทบทวน แล้วแตะไพ่คว่ำ 1 ใบเพื่อเปิดอ่าน ไม่ต้องกรอกข้อมูลส่วนตัว</p>'
    + button('✦ เปิดไพ่ 1 ใบ','quick','class="primary"') + '</div>'
    + '<div class="hero-art" aria-hidden="true">'+Array.from({length:5},()=>'<img src="'+back+'" alt="" width="160" height="240">').join('')+'</div></section>'
    + '<div class="portal-grid">'+portals.map(([icon,label,detail,action])=>button(
      '<span aria-hidden="true">'+icon+'</span><strong>'+label+'</strong><small>'+detail+'</small>',action,'class="portal"'
    )).join('')+'</div>'
    + (suspendedRound ? button('กลับไปยังรอบที่เปิดค้าง','resume') : '');
}

function tarotSetup() {
  return title('ไพ่ทาโรต์ / ยิปซี')+'<p class="compact">เลือกหัวข้อที่อยากทบทวน แล้วหยิบไพ่จากสำรับที่สับไว้แล้ว 78 ใบ</p>'
    + '<form class="controls panel" id="tarot-form"><label>หัวข้อ<select name="topic">'
    + Object.entries(topics).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('')
    + '</select></label><label>จำนวนไพ่<select name="count"><option value="1">1 ใบ · มุมมองหลัก</option>'
    + '<option value="3">3 ใบ · สถานการณ์ / พิจารณา / เดินต่อ</option></select></label>'
    + '<button type="submit" class="primary">สับไพ่และเลือก</button></form>'
    + (suspendedRound?.mode === 'tarot' ? button('กลับไปยังรอบที่เปิดค้าง','resume') : '');
}

function deckMarkup() {
  const ready = round.picks.length === round.count;
  const pageSize = 13;
  const pages = Math.ceil(round.order.length/pageSize);
  const start = page * pageSize;
  const end = Math.min(start+pageSize,round.order.length);
  const picks = Array.from({length:end-start},(_,index)=>{
    const slot = start+index;
    return button('<img src="'+back+'" alt="" width="160" height="240"><span aria-hidden="true">'+(slot+1)+'</span>',
      'pick','class="card-pick" data-slot="'+slot+'" aria-label="ไพ่ตำแหน่ง '+(slot+1)+'" aria-pressed="'+round.picks.includes(slot)+'"');
  });
  return '<div class="panel"><div class="pager">'+button('‹ ก่อนหน้า','page-prev',page===0?'disabled':'')
    + '<span>ตำแหน่ง '+(start+1)+'–'+end+' จาก '+round.order.length+'</span>'
    + button('ถัดไป ›','page-next',page===pages-1?'disabled':'')+'</div>'
    + '<div class="deck-track" role="group" aria-label="ไพ่คว่ำในสำรับ">'+picks.join('')+'</div>'
    + '<div class="actions">'+button('ยืนยันและพลิกใบแรก','reveal','id="confirm" class="primary"'+(ready?'':' disabled'))
    + button('สับสำรับใหม่','reshuffle')+'</div></div>';
}

function resultCard(item, animate) {
  return '<article class="result-card'+(animate?' revealed':'')+'"><img src="'+item.card.image+'" alt="" width="160" height="240">'
    + '<p class="gold">'+item.position+'</p><h3>'+item.card.th+'</h3><p class="en" lang="en">'+item.card.en+'</p>'
    + '<p>'+item.meaning+'</p>'+(item.prompt?'<p class="position-prompt">'+item.prompt+'</p>':'')+'</article>';
}

function resultMarkup(animate) {
  const items = reading(round);
  const complete = round.revealed === round.count;
  return '<div class="reading-top">'+title(complete?'ผลการเปิดไพ่':'พลิกไพ่ทีละใบ')
    + '<p class="gold">'+roundLabel()+'</p></div><div class="results">'
    + items.map((item,i)=>resultCard(item,animate && i===items.length-1)).join('')+'</div>'
    + (complete
      ? '<section class="panel"><h2>คำแนะนำชวนทบทวน</h2><p>'+reflection(round)+'</p>'
        + '<p id="storage-note" hidden></p>'
        + '<div class="actions">'+button(round.mode==='daily'?'บันทึกไพ่วันนี้':'บันทึกผล','save','data-write')
        + button('ดูรูปสำหรับแชร์','preview')+button('คัดลอกลิงก์หน้าหลัก','copy')
        + (round.mode==='daily'?'':button('เริ่มรอบใหม่','restart'))+'</div>'
        + '<label for="link-field" hidden id="link-label">ลิงก์หน้าหลักสำหรับคัดลอกด้วยตนเอง</label>'
        + '<input id="link-field" type="url" readonly hidden><p id="feedback"></p></section><section class="panel" id="share-panel" hidden></section>'
      : '<div class="confirm">'+button('พลิกใบที่ '+(round.revealed+1),'reveal',
        'id="confirm" class="primary"')+'</div>');
}

function roundLabel() {
  if (round.mode === 'tarot') return topics[round.topic];
  if (round.mode === 'oracle') return 'ไพ่ออราเคิล';
  return 'ไพ่ประจำวัน · '+round.day;
}

function roundMarkup(animate) {
  if (round.revealed) return resultMarkup(animate);
  const slots = Array.from({length:round.count},(_,i)=>{
    const pick = round.picks[i];
    return '<div class="slot" aria-hidden="true">'+(pick===undefined?'✦':'<img src="'+back+'" alt=""><span>'+(pick+1)+'</span>')+'</div>';
  });
  return '<div class="reading-top"><p class="phases" aria-hidden="true">☾ ◐ ● ◑ ☽</p>'+title('เลือกไพ่ '+round.count+' ใบ')
    + '<p class="gold">'+roundLabel()+'</p><p>แตะไพ่คว่ำเพื่อเลือก แตะซ้ำเพื่อยกเลิก แล้วกดยืนยันเพื่อเปิดใบแรก</p>'
    + '<div class="slots">'+slots.join('')+'</div><p>เลือกแล้ว '+round.picks.length+' / '+round.count+' ใบ</p></div>'+deckMarkup();
}

function library() {
  const groups = ['ทั้งหมด','ไพ่ชุดใหญ่','ไม้เท้า','ถ้วย','ดาบ','เหรียญ','ออราเคิล'];
  const cards = [...tarot,...oracle].filter(card=>libraryGroup==='ทั้งหมด' || card.group===libraryGroup);
  return title('คลังไพ่')+'<p class="compact">ทาโรต์ 78 ใบและออราเคิล 12 ใบ เลือกไพ่เพื่ออ่านความหมาย</p>'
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
  const descriptions = card.group==='ออราเคิล' ? '<p>'+card.meanings.overview+'</p>'
    : Object.entries(topics).map(([key,label])=>'<p><strong class="gold">'+label+'</strong> · '+card.meanings[key]+'</p>').join('');
  main.querySelector('#card-detail').innerHTML = '<article class="panel"><h2 id="detail-title" tabindex="-1">'+card.th+'</h2>'
    + '<p lang="en">'+card.en+'</p>'+descriptions+button('ปิดรายละเอียด','close-detail','data-card="'+id+'"')+'</article>';
  focus('#detail-title');
}

function signs() {
  const detail = selectedSign===null?'':'<section class="panel" id="sign-detail"><h2 tabindex="-1" id="sign-title">'
    + zodiac[selectedSign][1]+'</h2><p>'+zodiac[selectedSign][3]+'</p></section>';
  return title('โหราศาสตร์ / 12 ราศี')+'<p class="compact">เลือกราศีที่อยากอ่านตามที่คุณรู้จัก คำอ่านเป็นธีมทั่วไปสำหรับทบทวนตนเอง</p>'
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
  return [entry.mode,entry.topic,entry.day,entry.count,entry.order,entry.picks,entry.revealed];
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
      + reading(entry).map(({card})=>card.th).join(' · ')+'</h3><p>'
      + new Date(time).toLocaleDateString('th-TH')+'</p>'+reading(entry).map(item=>'<p><strong class="gold">'
      + item.position+'</strong> · '+item.meaning+'</p>').join('')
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
    + '</fieldset><section class="panel"><h2>ความเป็นส่วนตัว</h2>'
    + '<p>เมื่อเบราว์เซอร์รองรับการบันทึก ผลที่เลือกเก็บรวมถึงไพ่ประจำวันจะอยู่ในเบราว์เซอร์นี้และลบได้จากหน้าประวัติ รอบที่เปิดค้างของทาโรต์และออราเคิลอยู่ในเซสชันของแท็บเพื่อรองรับการโหลดซ้ำ</p>'
    + '<p>แอปสร้างรูปแชร์บนเครื่องของคุณและคัดลอกเฉพาะลิงก์หน้าหลัก</p>'
    + '<p>เวอร์ชัน '+version+'</p></section><p id="feedback"></p>';
}

const screens = {home,tarot:tarotSetup,round:roundMarkup,library,zodiac:signs,history,settings:settingsMarkup};

function render({moveFocus=true,animate=false}={}) {
  disposeShare();
  main.innerHTML = screens[view](animate);
  showReadOnlyState();
  for (const control of nav.querySelectorAll('[data-view]')) {
    if (control.dataset.view === (view==='round'?'tarot':view)) control.setAttribute('aria-current','page');
    else control.removeAttribute('aria-current');
  }
  notice.textContent = '';
  if (moveFocus) focus('#page-title');
}

function go(target) {
  view = target;
  render();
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
  page = 0;
  go('round');
}

function begin(mode,topic='overview',count=1) {
  if (mode === 'daily') {
    const today = localDay();
    const saved = storedDaily();
    const existing = saved?.day===today ? saved : dailyRound?.day===today ? dailyRound : null;
    updateRound(existing ?? newRound('daily','overview',1,today));
  } else updateRound(newRound(mode,topic,count));
  page = 0;
  go('round');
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
      + '<img src="'+shareObjectUrl+'" alt="ภาพผลไพ่ มีชื่อไพ่ ตำแหน่ง และคำอ่านตามที่แสดงบนหน้านี้">'
      + '<div class="actions"><a class="action" href="'+shareObjectUrl+'" download="astral-tarot.png">บันทึกรูป PNG</a>'
      + (nativeShare?button('แชร์รูป','share'):'')+'</div>';
    focus('#share-title');
  } catch { announce('เบราว์เซอร์นี้สร้างรูป PNG ไม่ได้'); }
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
  begin('tarot',form.get('topic'),Number(form.get('count')));
});

main.addEventListener('change',async event=>{
  const control = event.target;
  if (control.id==='library-group') {
    libraryGroup = control.value;
    render({moveFocus:false});
    focus('#library-group');
  }
  if (view==='settings' && Object.prototype.hasOwnProperty.call(defaults,control.name)) {
    const field = control.name;
    const value = control.checked;
    settings = {...settings,[field]:value};
    applySettings();
    const saved = await changeSaved(()=>local.change(settingsKey,stored=>{
      if (stored!==null && (typeof stored!=='object' || Array.isArray(stored))) return;
      return {...stored,[field]:value};
    }));
    if (!saved && control.isConnected) announce('ใช้ค่านี้ได้ในหน้าที่เปิดอยู่ เบราว์เซอร์บล็อกการบันทึก');
  }
});

main.addEventListener('click',event=>{
  const control = event.target.closest('button[data-action]');
  if (!control) return;
  switch (control.dataset.action) {
    case 'tarot': go('tarot'); break;
    case 'quick': begin('tarot'); break;
    case 'daily': begin('daily'); break;
    case 'oracle': begin('oracle'); break;
    case 'zodiac': go('zodiac'); break;
    case 'resume': resume(); break;
    case 'pick': {
      const slot = Number(control.dataset.slot);
      const next = togglePick(round,slot);
      if (next===round) { announce('เลือกครบแล้ว แตะใบที่เลือกเพื่อยกเลิกหรือกดยืนยัน'); break; }
      const track = main.querySelector('.deck-track');
      const scroll = track.scrollLeft;
      updateRound(next);
      render({moveFocus:false});
      main.querySelector('.deck-track').scrollLeft = scroll;
      const newControl = main.querySelector('[data-slot="'+slot+'"]');
      newControl.focus({preventScroll:true});
      announce('เลือกแล้ว '+round.picks.length+' จาก '+round.count+' ใบ');
      break;
    }
    case 'page-prev':
    case 'page-next':
      page += control.dataset.action==='page-next'?1:-1;
      render({moveFocus:false});
      focus('.card-pick');
      announce('แสดงไพ่ตำแหน่ง '+(page*13+1)+' ถึง '+Math.min(round.order.length,(page+1)*13));
      break;
    case 'reshuffle':
      if (round.picks.length && !window.confirm('สับใหม่และล้างไพ่ที่เลือกไว้หรือไม่?')) break;
      updateRound(newRound(round.mode,round.topic,round.count,round.day));
      page = 0;
      render();
      announce('สับสำรับแล้ว');
      break;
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
      announce('เปิดใบที่ '+round.revealed+' · '+reading(round)[round.revealed-1].card.th,false);
      break;
    }
    case 'restart': begin(round.mode,round.topic,round.count); break;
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

render({moveFocus:false});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
