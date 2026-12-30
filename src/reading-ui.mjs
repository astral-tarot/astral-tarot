import {intents,layouts,layoutFor,labelFor} from './choices.mjs';
import {periods,periodNames,periodReading} from './periods.mjs';
import {topics} from './decks.mjs';

const selected=(a,b)=>a===b?' selected':'';
export function questionOptions(topic,intent) {
  return '<option value="">อ่านตามหัวข้อทั่วไป</option>'+intents.filter(q=>q.topic===topic)
    .map(q=>'<option value="'+q.id+'"'+selected(q.id,intent)+'>'+q.label+'</option>').join('');
}
export function optionsTitle(mode){
  return mode==='tarot'?'ตั้งคำถาม · ผังไพ่ · ไพ่กลับหัว':'ตั้งคำถาม · ผังไพ่';
}
export function roleLine(r){
  const layout=layoutFor(r);
  return layout?layout.roles.map(([name],i)=>'<span class="role-part">'+(i+1)+'. '+name+'</span>').join(' '):'เรียงความหมายตามลำดับที่คุณเลือก';
}
export function optionsMarkup(r,setup=false){
  if(r.mode==='daily')return '';
  const layoutChoices=layouts.map(l=>'<option value="'+l.id+'"'+selected(l.id,r.layout)+'>'+l.name+' · '+l.roles.length+' ใบ</option>').join('');
  return '<details class="read-options"'+(setup?' open':'')+'><summary id="options-title">'+optionsTitle(r.mode)+'</summary>'
    +'<div class="option-body"><div class="read-fields"><label><span>คำถามที่อยากถาม</span><select aria-label="คำถามที่อยากถาม" id="intent" name="intent">'+questionOptions(r.topic,r.intent)+'</select><small id="full-intent" class="option-hint" hidden></small></label>'
    +'<label>รูปแบบการวางไพ่<select id="layout" name="layout" aria-describedby="layout-guide"><option value="">ทั่วไป · เลือก 1–5 ใบ</option>'+layoutChoices+'</select></label></div>'
    +'<p class="layout-guide" id="layout-guide">'+roleLine(r)+'</p>'
    +(r.mode==='tarot'?'<label class="turn-option"><input type="checkbox" name="turn" id="turn" aria-describedby="turn-hint"'+(r.useReversals?' checked':'')+'>อ่านไพ่กลับหัวด้วย</label>'
      +'<p id="turn-hint" class="option-hint">เปิดเพื่อสุ่มตั้งตรงหรือกลับหัวเท่า ๆ กันทุกใบ เปลี่ยนได้ก่อนเลือกไพ่</p>'
      :'<p class="option-hint">ออราเคิลเป็นข้อความต้นฉบับ อ่านตั้งตรงเท่านั้น</p>')
    +'<details class="private-entry"><summary>จดคำถามส่วนตัวไว้ดูเอง</summary>'
    +'<label for="private-question">คำถามของคุณ (ไม่บังคับ)</label>'
    +'<input id="private-question" type="text" maxlength="120" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-describedby="private-info">'
    +'<p class="option-hint" id="private-info">ไม่เกิน 120 ตัวอักษร หลีกเลี่ยงข้อมูลส่วนตัว แอปไม่วิเคราะห์ข้อความที่พิมพ์ กรุณาเลือกคำถามด้านบนให้ใกล้เรื่องของคุณ หากไม่เลือกจะอ่านตามหัวข้อ ข้อความนี้หายเมื่อออกจากหน้าอ่านไพ่หรือโหลดใหม่ และไม่ติดไปกับประวัติ รูป หรือลิงก์</p>'
    +'</details></div></details>';
}
export function optionStatus(r){
  const label=labelFor(r);
  return label?'<span>'+label+'</span>'+(r.layout?'<span class="role-list">'+roleLine(r)+'</span>':''):'';
}

export function periodNav(current){
  return '<div class="period-nav" role="group" aria-label="ช่วงเวลาที่อ่าน">'+periods.map(k=>
    '<button type="button" data-action="period" data-kind="'+k+'"'+(current?' aria-pressed="'+(current===k)+'"':'')+'>'+periodNames[k]+'</button>').join('')+'</div>';
}
export function periodPortal(){
  return '<section class="period-portal" aria-labelledby="period-title"><div><h2 id="period-title">แนวโน้มจากไพ่</h2>'
    +'<p>ไพ่ 3 ใบประจำช่วงเวลา เลือกเรื่องที่อยากทบทวน</p></div>'+periodNav()+'</section>';
}
export function periodResult(kind,topic,now){
  const data=periodReading(kind,topic,now);
  return '<div class="period-dates" data-period-key="'+data.key+'">'+data.label+'</div>'
    +'<h2>'+topics[topic]+' '+periodNames[kind]+'</h2><p>'+data.intro+'</p>'
    +'<ol class="period-cards">'+data.items.map(({card,position,line})=>
      '<li><img width="112" height="168" src="'+card.image+'" alt=""><div><h3>'+position+' · '+card.th+'</h3><p>'+line+'</p></div></li>').join('')+'</ol>'
    +'<div class="period-end"><h3>สิ่งที่อยากชวนคุณทบทวน</h3><p>'+data.wrap+'</p></div>';
}
export function periodMarkup(kind,topic,title,topicChoices){
  return '<section class="period-page">'+title('แนวโน้มจากไพ่')+periodNav(kind)
    +topicChoices(topic).replace('วันนี้คุณอยากถามเรื่องไหนคะ','อยากทบทวนเรื่องไหนคะ')+'<article class="period-result" aria-live="polite" aria-atomic="true">'+periodResult(kind,topic)+'</article>'
    +'<details class="period-info"><summary>ไพ่ประจำช่วงเวลามาจากไหน</summary><p>ไพ่ตั้งตรง 3 ใบเรียงตามปฏิทินร่วมกันสำหรับทุกคน เปลี่ยนหัวข้อได้โดยไพ่ยังเหมือนเดิม ไม่ใช้ชื่อ วันเกิด หรือประวัติของคุณ และไม่เปลี่ยนไพ่ประจำวันที่คุณเลือกเอง</p>'
    +'<p>เริ่มวันเวลาเที่ยงคืนในกรุงเทพฯ (UTC+7) สัปดาห์เริ่มวันจันทร์ถึงวันอาทิตย์ เดือนเริ่มวันที่ 1 ถึงวันสุดท้ายของเดือน ช่วงเวลาอิงนาฬิกาเครื่องของคุณ</p></details>'
    +'<p class="fineprint">ไพ่ทาโรต์เพื่อทบทวนตัวเองตามเวลาไทย · สัปดาห์เริ่มวันจันทร์ ไม่มีการคำนวณดาวจรหรือรับประกันเหตุการณ์</p></section>';
}
