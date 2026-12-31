import {guide} from './guide.mjs';
import {oracle, tarot, topics} from './decks.mjs';

import {intentFor,layoutFor,cardName,validOptions,setIntent,setLayout,setFaces,answerFor} from './choices.mjs';
import {reversedGuide} from './reversed.mjs';

export const version = '0.4.9';
export const counts = [1,2,3,4,5];
export const positions = ['สถานการณ์', 'สิ่งที่ควรพิจารณา', 'แนวทางเดินต่อ', 'สิ่งที่ช่วยได้', 'อีกมุมที่น่าลอง'];
// All multi-card spreads open with the situation and end with a possible next step.
const spreads = {2:[0,2],3:[0,1,2],4:[0,1,3,2],5:[0,1,3,4,2]};
const positionPrompts = [
  'นึกถึงเหตุการณ์ล่าสุดที่คำอ่านนี้ช่วยให้มองชัดขึ้น',
  'ถามตัวเองว่ามีมุมไหนจากคำอ่านนี้ที่ยังไม่ได้พิจารณา',
  'เลือกหนึ่งอย่างจากคำอ่านที่ทำได้จริง แล้วกำหนดว่าจะเริ่มเมื่อไร',
  'คำอ่านนี้ทำให้คุณนึกถึงคนหรือสิ่งใดที่อาจช่วยได้บ้าง',
  'ลองใช้มุมมองของไพ่ใบนี้คิดถึงทางเลือกอีกสักทาง'
];
export const roundKey = 'astral-tarot.round.v1';
export const historyKey = 'astral-tarot.history.v1';
export const dailyKey = 'astral-tarot.daily.v1';
export const settingsKey = 'astral-tarot.settings.v1';
export const deckFor = (mode) => mode === 'oracle' ? oracle : tarot;
export const limitFor = (mode, count) =>
  (mode==='tarot' || mode==='oracle') && counts.includes(count) ? count : 1;

export function randomBelow(limit, fill = (buf) => globalThis.crypto.getRandomValues(buf)) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 2 ** 32) throw new RangeError('Invalid limit');
  const sample = new Uint32Array(1);
  const ceiling = 2 ** 32 - (2 ** 32 % limit);
  do { fill(sample); } while (sample[0] >= ceiling);
  return sample[0] % limit;
}

export function shuffled(deck, pick = randomBelow) {
  const indices = deck.map((_, index) => index);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

export function newRound(mode, topic, count, day = null, pick = randomBelow) {
  return {mode, topic, day, count:limitFor(mode,count), order:shuffled(deckFor(mode),pick), picks:[], revealed:0};
}

export function changeCount(round,count) {
  if (round.revealed || round.mode==='daily' || count===round.count || count!==limitFor(round.mode,count)) return round;
  const {layout,...base}=round;
  return {...base,count,picks:round.picks.slice(0,count)};
}

export function togglePick(round, slot) {
  if (round.revealed || !Number.isInteger(slot) || slot < 0 || slot >= round.order.length) return round;
  if (round.picks.includes(slot)) return {...round,picks:round.picks.filter(pick=>pick!==slot)};
  if (round.picks.length >= round.count) return round;
  return {...round,picks:[...round.picks,slot]};
}

export function revealNext(round) {
  if (round.picks.length !== round.count || round.revealed >= round.count) return round;
  return {...round,revealed:round.revealed+1};
}

export function validRound(round) {
  if (!round || !['tarot','oracle','daily'].includes(round.mode) || !Object.prototype.hasOwnProperty.call(topics,round.topic)
    || round.count !== limitFor(round.mode,round.count)
    || (round.mode === 'daily' ? !/^\d{4}-\d{2}-\d{2}$/.test(round.day) : round.day !== null)
    || !Array.isArray(round.order) || !Array.isArray(round.picks)) return false;
  const length = deckFor(round.mode).length;
  const validSlots = (slots) => new Set(slots).size === slots.length
    && slots.every(slot => Number.isInteger(slot) && slot >= 0 && slot < length);
  return validOptions(round,length) && round.order.length === length && validSlots(round.order) && validSlots(round.picks)
    && round.picks.length <= round.count && Number.isInteger(round.revealed) && round.revealed >= 0
    && round.revealed <= round.count && (!round.revealed || round.picks.length === round.count);
}

export function localDay(date = new Date()) {
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
}

export function browserStore(getStorage = () => globalThis.localStorage) {
  const pending = new Map();
  return {
    read(key, fallback = null) {
      if (pending.has(key)) return pending.get(key) ?? fallback;
      try { return JSON.parse(getStorage().getItem(key)) ?? fallback; } catch { return fallback; }
    },
    save(key,value) {
      try {
        getStorage().setItem(key,JSON.stringify(value));
        pending.delete(key);
        return true;
      } catch {
        pending.set(key,value);
        return false;
      }
    },
    change(key, transform) {
      try {
        const storage = getStorage();
        const current = JSON.parse(storage.getItem(key));
        const next = transform(current);
        if (next === undefined) return null;
        if (next === null) storage.removeItem(key);
        else storage.setItem(key,JSON.stringify(next));
        pending.delete(key);
        return true;
      } catch { return false; }
    },
    clearIfUnchanged(entries) {
      try {
        const storage = getStorage();
        // Check every displayed value under the same lock before removing either key.
        for (const [key,expected] of entries) {
          const current = JSON.parse(storage.getItem(key));
          if (JSON.stringify(current)!==JSON.stringify(expected)) return null;
        }
        for (const [key,expected] of entries) {
          if (expected !== null) storage.removeItem(key);
          pending.delete(key);
        }
        return true;
      } catch { return false; }
    },
    remove(key) {
      try {
        getStorage().removeItem(key);
        pending.delete(key);
        return true;
      } catch {
        pending.set(key,null);
        return false;
      }
    }
  };
}

export function freshRound(options,pick=randomBelow) {
  const {mode,topic,count,day}=options;
  let r=newRound(mode,topic,count,day??null,pick);
  r=setIntent(setLayout(r,options.layout),options.intent);
  return setFaces(r,options.useReversals,pick);
}

export function reading(round) {
  const layout=layoutFor(round);
  return round.picks.slice(0,round.revealed).map((slot,index)=>{
    const id=round.order[slot],card=deckFor(round.mode)[id];
    const role=spreads[round.count]?.[index];
    const original=guide.get(card.id);
    // Face bits are indexed by immutable card ID within this deck permutation.
    const reversed=!!round.useReversals && round.faces[id]==='1';
    const note=reversed?reversedGuide.get(card.id):original;
    const {core,caution,theme,question,lenses}=note;
    const lens=lenses[round.topic];
    const meaning=reversed?lens.focus:card.meanings[round.topic];
    const position=layout?layout.roles[index][0]:round.count===1?'มุมมองหลัก':positions[role];
    const prompt=layout?layout.roles[index][1]:round.count===1?null:positionPrompts[role];
    const item={card,position,meaning,symbol:original.symbol,core,caution,theme,question,...lens,prompt};
    if (round.useReversals)Object.assign(item,{reversed,facesOn:true,source:note.source});
    if (layout) item.roleText=prompt+' ลองถามตัวเองว่า “'+question+'?”';
    const q=intentFor(round);
    if (q) {
      const angle=q.angle;
      const lead=layout?.id==='path'
        ? ['เมื่อมองย้อนกลับไป คุณเคยให้ความสำคัญกับ','วันนี้คุณเห็นอะไรชัดขึ้นเกี่ยวกับ','ก่อนก้าวต่อ คุณอยากตรวจอะไรอีกเกี่ยวกับ'][index]
        : index===0?'จุดที่ควรพิจารณาคือ':index===round.count-1?'ก่อนตัดสินใจ ลองทบทวน'
        : index===1?'มีอะไรทำให้คุณยังไม่เห็นภาพชัดเรื่อง'
        : index===2?'ใครพอจะช่วยให้คุณมองเห็น':'มีข้อจำกัดอะไรที่อาจทำให้คุณประเมินพลาดเรื่อง';
      item.angle=lead+angle+(index===2&&round.count===5?'ได้ชัดขึ้นบ้าง':'');
    }
    return item;
  });
}

// The direction of a transition matters. Acting after reflection and pausing
// after action pose different questions. These links are contemporary readings.
const themes = ['go','look','build','care','bound','shift','end','enjoy'];
const links = {
  go:[
    'ไพ่ทั้งสองใบให้ความสำคัญกับการเริ่มต้น แต่การเริ่มทีละเรื่องจะทำให้เห็นว่าอะไรได้ผล',
    'ความอยากลงมือกำลังเจอกับข้อมูลที่ยังขาด เลือกส่วนที่ย้อนกลับได้ไว้ลองก่อน',
    'ความกระตือรือร้นพาให้เริ่มได้ ส่วนที่จะพาไปไกลคือวิธีที่ทำซ้ำไหว',
    'ความเร็วที่เหมาะกับคุณอาจเร็วไปสำหรับคนข้าง ๆ เว้นช่องให้เขาได้เลือกด้วย',
    'แรงผลักมีอยู่แล้ว กติกาที่ชัดจะช่วยกันไม่ให้แรงนั้นกลายเป็นภาระ',
    'โอกาสกำลังชวนให้ออกตัวทั้งที่เงื่อนไขยังเคลื่อน ควรมีทางเปลี่ยนทิศไว้ด้วย',
    'ใจอยากเปิดเรื่องใหม่ แต่เรื่องเก่าอาจยังกินแรงอยู่ การสะสางเรื่องค้างสักเรื่องจะช่วยให้เริ่มได้เบาขึ้น',
    'การลงมือจะมีความหมายขึ้นเมื่อรู้ว่าอยากได้ความสุขแบบใดจากผลที่ตามมา'],
  look:[
    'เมื่อคิดมาพอสมควรแล้ว การลองในขนาดเล็กอาจให้คำตอบมากกว่าการคิดต่ออีกหลายรอบ',
    'ภาพรวมเน้นการสังเกตเป็นพิเศษ ตั้งจุดว่าจะหยุดหาข้อมูลเมื่อไรเพื่อไม่ให้ความรอบคอบกลายเป็นความลังเล',
    'สิ่งที่สังเกตพบจะมีประโยชน์ขึ้นเมื่อเปลี่ยนเป็นขั้นตอนที่ลองทำได้จริง',
    'คำอธิบายที่สมเหตุผลอาจยังไม่ตอบความรู้สึก ลองให้พื้นที่กับทั้งสองอย่าง',
    'เมื่อเห็นสิ่งที่ติดขัดชัดขึ้น คุณจะบอกได้ว่าส่วนไหนต้องตั้งขอบเขต',
    'คำตอบที่ได้วันนี้อาจเปลี่ยนตามเงื่อนไข จึงควรวางแผนที่ปรับได้',
    'สิ่งที่เพิ่งเข้าใจอาจอธิบายได้ว่าทำไมวิธีเก่าจึงควรวางลง',
    'เมื่อถอยมามอง คุณอาจพบว่าสิ่งที่ตามหามีบางส่วนอยู่ในชีวิตแล้ว'],
  build:[
    'ฐานที่ค่อย ๆ เตรียมไว้เปิดทางให้ลองก้าวที่เคยคิดว่าเร็วเกินไป',
    'ก่อนเติมแรงอีกครั้ง ลองหยุดดูว่าความพยายามที่ผ่านมาเปลี่ยนผลตรงไหน',
    'สองใบนี้เน้นความต่อเนื่อง ผลอาจชัดขึ้นเมื่อรักษาวิธีที่ดีไว้ให้นานพอ',
    'แผนที่ดีต้องเหลือแรงให้คนทำด้วย ดูว่าขั้นตอนไหนลดความเหนื่อยลงได้',
    'สิ่งที่สร้างไว้ต้องมีขอบเขตดูแล มิฉะนั้นความรับผิดชอบอาจโตเร็วกว่ากำลัง',
    'ระบบที่เคยใช้ได้อาจต้องยืดหยุ่นขึ้น เก็บจุดที่ยังดีไว้แล้วปรับเฉพาะส่วนที่ติด',
    'แรงที่ลงไปมีคุณค่าแม้ต้องหยุดบางส่วน แยกบทเรียนที่เก็บไว้ได้จากงานที่ไม่จำเป็นต้องทำต่อ',
    'สิ่งที่สะสมมาควรมีช่วงให้ชื่นชมผล การมองเห็นความก้าวหน้าช่วยบอกว่าควรรักษานิสัยไหนไว้'],
  care:[
    'ความเข้าใจที่มีอยู่จะเห็นผลเมื่อเปลี่ยนเป็นการกระทำเล็ก ๆ ที่ผู้เกี่ยวข้องตอบรับได้',
    'ความใส่ใจอาจทำให้รีบตีความแทนคนอื่น ลองถามก่อนว่าสิ่งที่เข้าใจตรงกับความต้องการจริงไหม',
    'ความตั้งใจดีจะพึ่งพาได้มากขึ้นเมื่อมีเวลาและวิธีดูแลที่ชัดเจน',
    'เมื่อเรื่องการดูแลปรากฏซ้ำ ลองดูทั้งคนที่ได้รับและคนที่ต้องออกแรง',
    'การช่วยเหลือกับการรักษาขอบเขตทำไปด้วยกันได้เมื่อพูดให้ชัดว่าไหวแค่ไหน',
    'สิ่งที่เคยช่วยได้อาจไม่ตรงความต้องการในวันนี้ ควรเปิดให้เปลี่ยนวิธีดูแลกัน',
    'คุณยังให้ความสำคัญกับสิ่งหนึ่งได้แม้ต้องวางบทบาทที่ทำให้เหนื่อยเกินไป',
    'ความสุขอาจอยู่ใกล้กว่าที่คิด ลองมองช่วงที่ความใส่ใจเล็ก ๆ ได้รับการตอบรับ'],
  bound:[
    'เมื่อรู้ว่าอะไรเสี่ยงเกินรับ คุณจะเห็นพื้นที่ที่ยังกล้าลองได้ชัดขึ้น',
    'กติกาที่ตั้งไว้อาจมีทั้งส่วนที่จำเป็นกับส่วนที่เกิดจากความกลัว ควรแยกสองส่วนนี้ออกจากกัน',
    'เมื่อขีดเส้นไว้ชัดแล้ว ขั้นต่อไปคือทำให้เส้นนั้นใช้ได้จริงในวันธรรมดา',
    'ความหนักแน่นจะไปกับความอ่อนโยนได้ถ้าพูดถึงสิ่งที่รับไหวและฟังสิ่งที่อีกคนต้องการ',
    'ความจำเป็นต้องปกป้องตัวเองเด่นมาก ลองดูว่ามีขอบเขตไหนทับกันจนขยับลำบาก',
    'หลักสำคัญยังเก็บไว้ได้แม้ต้องเปลี่ยนวิธีทำ แยกสิ่งที่ยอมไม่ได้ออกจากสิ่งที่ยืดหยุ่นได้',
    'สิ่งที่พยายามรักษาไว้อาจต้องแลกด้วยการยุติภาระบางส่วน',
    'เมื่อมีขอบเขตพอให้วางใจแล้ว ลองใช้พื้นที่ที่เหลือกับสิ่งที่ทำให้รู้สึกอิ่มใจ'],
  shift:[
    'จังหวะที่เปลี่ยนเปิดทางให้ลองสิ่งใหม่ เริ่มจากส่วนที่พร้อมที่สุดก่อน',
    'ยิ่งเงื่อนไขขยับเร็ว ยิ่งต้องมีช่วงหยุดดูว่าข้อมูลไหนยังใช้ได้',
    'สิ่งที่ช่วยให้ผ่านช่วงเปลี่ยนได้คือหลักเล็ก ๆ ที่ยังทำได้ทุกวัน',
    'ช่วงปรับตัวต้องใช้พลัง การขอแรงหรือผ่อนจังหวะอาจช่วยได้มากกว่าการเร่งให้ชิน',
    'เมื่อสิ่งรอบตัวไม่แน่นอน คุณยังเลือกกรอบของสิ่งที่ยอมรับได้',
    'หลายเงื่อนไขกำลังเปลี่ยนไปพร้อมกัน ควรเปลี่ยนทีละเรื่องเพื่อเห็นผลของแต่ละการตัดสินใจ',
    'การปรับตัวบางครั้งเริ่มจากยอมรับว่าส่วนหนึ่งของแผนเดิมใช้ต่อไม่ได้แล้ว',
    'ท่ามกลางความเปลี่ยนแปลง ลองดูว่าความสำเร็จส่วนไหนยังอยู่และควรรักษาไว้'],
  end:[
    'หลังวางบางอย่างลงอาจมีที่ให้เริ่มใหม่ คุณเลือกขนาดก้าวแรกให้พอดีกับแรงที่เหลือได้',
    'ก่อนรีบหาอะไรมาทดแทน ให้เวลากับการทำความเข้าใจว่าสิ่งที่เสียไปสำคัญกับคุณอย่างไร',
    'จุดจบของวิธีหนึ่งอาจเป็นโอกาสสร้างฐานใหม่จากส่วนที่ยังใช้ได้',
    'สิ่งที่เพิ่งจบต้องการช่วงฟื้นตัว ความช่วยเหลือที่พอดีอาจมีค่ากว่าคำตอบที่รวดเร็ว',
    'สิ่งที่จบไปช่วยให้รู้ว่าเงื่อนไขใดไม่ควรถูกละเลยอีก',
    'เมื่อยอมรับสิ่งที่ย้อนกลับไปไม่ได้ คุณอาจเห็นทางปรับแผนข้างหน้าได้ง่ายขึ้น',
    'เมื่อเรื่องการปล่อยวางเด่นซ้ำ คุณอาจต้องแยกสิ่งที่จบแล้วออกจากความรู้สึกที่ยังต้องการเวลา',
    'ความเสียดายกับความยินดีอยู่ด้วยกันได้ คุณยังชื่นชมสิ่งที่เหลือโดยไม่ต้องเร่งให้หายเศร้า'],
  enjoy:[
    'ความมั่นใจจากสิ่งที่ทำได้แล้วอาจเป็นแรงให้เริ่มก้าวที่อยากลองมานาน',
    'ก่อนขยายความสำเร็จ ให้เวลาตัวเองดูว่าอะไรทำให้รู้สึกพอใจจริง',
    'ถ้าอยากให้ช่วงที่ดีเกิดขึ้นอีก ลองหาวิธีทำส่วนที่ช่วยให้มันเกิดขึ้นซ้ำได้',
    'ผลที่น่าชื่นใจเปิดโอกาสให้เห็นว่าใครช่วยอยู่เบื้องหลังและเขาต้องการอะไรกลับไป',
    'การรักษาสิ่งที่มีความหมายอาจต้องปฏิเสธบางอย่างที่กำลังเบียดพื้นที่ของมัน',
    'สิ่งที่เคยให้ความสุขอาจเปลี่ยนรูปได้เมื่อชีวิตเปลี่ยน ลองรักษาคุณค่าหลักไว้แทนรูปแบบเดิม',
    'การยอมรับว่างานหนึ่งสมบูรณ์พอแล้วอาจช่วยให้คุณวางมันลงได้อย่างสบายใจ',
    'ความพอใจเป็นแกนสำคัญของชุดนี้ ลองดูว่าคุณกำลังชื่นชมผลที่ได้หรือยังรอให้ใครรับรอง']
};
// Observable signs for checking a reading, chosen from the topic AND closing role.
const outcomes = {
  overview:[
    'ถ้าลองเพียงหนึ่งก้าว คุณอาจได้ข้อมูลจริงมาช่วยเลือกว่าจะเดินหน้าหรือเปลี่ยนทาง',
    'ถ้าตอบได้ว่าส่วนไหนเป็นข้อเท็จจริง ความลังเลอาจลดลงแม้ยังไม่มีคำตอบครบ',
    'หากรักษาจังหวะที่เลือกได้แม้ในวันที่ยุ่ง เป้าหมายอาจเริ่มพึ่งแรงฮึดน้อยลง',
    'ถ้าเผื่อพื้นที่ให้ทั้งการให้และการรับ คุณอาจมีแรงกลับไปดูแลเรื่องที่ค้างอยู่',
    'หากกำหนดจุดที่พอได้ชัด คุณอาจเหลือเวลาให้เรื่องสำคัญมากขึ้นโดยไม่ต้องรับเพิ่ม',
    'ถ้าแผนของคุณมีทางสำรอง การเปลี่ยนแปลงครั้งต่อไปอาจทำให้เสียหลักน้อยลง',
    'เมื่อยอมรับได้ว่าเรื่องใดพอแล้ว คุณอาจเริ่มเห็นสิ่งที่ยังทำต่อได้โดยไม่ต้องฝืน',
    'ถ้ารู้ว่าส่วนไหนทำให้วันนี้มีความหมาย คุณอาจจัดชีวิตให้มีช่วงแบบนั้นบ่อยขึ้นได้'],
  work:[
    'ถ้าได้ทดสอบกับงานจริงสักส่วน ทีมอาจเห็นทั้งประโยชน์และจุดที่ต้องแก้ก่อนลงแรงเต็มที่',
    'ถ้าระบุสิ่งที่ยังไม่รู้และคนที่ตอบได้ตรงจุด งานอาจเดินต่อโดยย้อนกลับมาแก้น้อยลง',
    'หากคนอื่นทำตามขั้นตอนได้โดยไม่ต้องถามทุกครั้ง งานอาจเดินสม่ำเสมอขึ้นแม้ผู้รับผิดชอบหลักไม่อยู่',
    'ถ้าคนทำงานบอกได้ว่าติดอะไรและขอแรงตรงไหน ความเสี่ยงอาจปรากฏเร็วกว่าเดิม',
    'เมื่อผู้เกี่ยวข้องรู้ว่าใครรับเรื่องใด งานนอกขอบเขตอาจลดลงและคุยเรื่องกำหนดส่งได้ง่ายขึ้น',
    'ถ้าทบทวนแผนเมื่อเงื่อนไขเปลี่ยน ทีมอาจรักษาเป้าหมายหลักไว้ได้แม้วิธีส่งมอบจะต่างไป',
    'หากตกลงจุดหยุดและสิ่งที่จะส่งต่อได้ชัด งานเก่าอาจเบียดเวลาของงานใหม่ลดลง',
    'ถ้าบอกได้ว่าผลงานที่ดีเกิดจากอะไร ทีมอาจใช้บทเรียนนั้นกับงานถัดไปได้โดยไม่ต้องเริ่มจากศูนย์'],
  love:[
    'ถ้าลองเปิดบทสนทนาและให้เวลาอีกฝ่ายตอบ คุณอาจเห็นความเต็มใจของทั้งสองคนชัดกว่าการคาดเดา',
    'หากฟังให้จบแล้วทวนความเข้าใจ คุณอาจพบว่าประเด็นที่ติดกันอยู่คนละเรื่องกับที่เคยคิด',
    'ถ้าสิ่งที่พูดไว้เกิดขึ้นซ้ำได้ในชีวิตจริง ความไว้ใจอาจค่อย ๆ เพิ่มจากประสบการณ์ร่วม',
    'เมื่อแต่ละคนบอกได้ว่าต้องการการดูแลแบบใด ความใกล้ชิดอาจเกิดขึ้นโดยไม่ต้องคอยเดาใจกัน',
    'ถ้าทั้งคู่มีสิทธิ์บอกว่ายังไม่พร้อม คุณอาจเห็นชัดขึ้นว่าความสัมพันธ์นี้เคารพพื้นที่ของกันและกันแค่ไหน',
    'หากทั้งสองคนปรับความคาดหวังตามชีวิตจริง การเปลี่ยนจังหวะอาจไม่ต้องแปลว่าความผูกพันลดลง',
    'ถ้าหยุดรูปแบบเดิมที่ทำให้เจ็บซ้ำ คุณอาจเห็นว่าเรื่องใดยังซ่อมแซมได้เมื่อทั้งคู่สมัครใจ',
    'เมื่อความสุขเล็ก ๆ ได้รับการพูดถึง คุณอาจเข้าใจชัดขึ้นว่าต่างฝ่ายอยากรักษาอะไรในความสัมพันธ์'],
  money:[
    'ถ้าเห็นต้นทุนของการลองก่อนผูกพันระยะยาว คุณอาจประเมินได้ดีขึ้นว่าอะไรอยู่ในกำลังของคุณ',
    'หากเช็กที่มาของยอดและวันครบกำหนดได้ครบ คุณอาจแยกภาระจริงออกจากตัวเลขที่เข้าใจคลาดเคลื่อน',
    'ถ้ามีบันทึกต่อเนื่องสักรอบรายรับ คุณอาจมองเห็นรายจ่ายประจำที่เคยหลุดจากแผน',
    'หากพูดถึงความจำเป็นและกำลังของแต่ละคนได้ตรง ๆ การช่วยเหลืออาจกดดันทั้งสองฝ่ายน้อยลง',
    'ถ้าเห็นขอบเขตงบหลังหักของจำเป็น คุณอาจตอบคำชวนให้ใช้เงินได้โดยไม่ต้องกังวลภายหลัง',
    'ถ้าจำลองเดือนที่รายรับช้าหรือรายจ่ายสูง คุณอาจเห็นช่วงที่ต้องเผื่อเวลาไว้ก่อน',
    'เมื่อแยกเงินที่จ่ายไปแล้วจากภาระที่จะเกิดเพิ่ม คุณอาจเห็นทางเลือกจากวันนี้ชัดขึ้น',
    'ถ้ารู้ว่าค่าใช้จ่ายใดให้ความสุขคุ้มกับกำลังของคุณ การวางงบครั้งหน้าอาจสอดคล้องกับชีวิตจริงขึ้น']
};

const bridge = (left,right)=>links[left.theme][themes.indexOf(right.theme)];
const named = item=>'ไพ่'+cardName(item);
const introductions = {
  overview:'เมื่อมองภาพรวม', work:'ในเรื่องงาน', love:'ในความสัมพันธ์', money:'เมื่อมองเรื่องเงิน'
};

// These examples belong to the whole spread. Individual scenes are in guide.mjs.
const situations={
  overview:[
    'คุณอยากลองเรียนอะไรใหม่ ๆ ลองไปครั้งเดียวก่อนตกลงเรียนทั้งคอร์ส',
    'ได้ยินข่าวที่ทำให้กังวล จดแยกสิ่งที่เห็นเองกับสิ่งที่ได้ยินมา',
    'อยากมีเวลาอ่านหนังสือ ลองวางเล่มที่ชอบไว้ข้างแก้วกาแฟแล้วอ่านวันละหน้า',
    'มีคนขอความช่วยเหลือในวันที่คุณเหนื่อย ลองถามว่าเขาอยากให้ฟังหรือช่วยทำอะไร',
    'วันหยุดเริ่มเต็มไปด้วยนัด ลองกันเวลาให้ตัวเองไว้ก่อนตอบรับนัดใหม่',
    'นัดสำคัญเลื่อนกะทันหัน ลองถามตัวเองว่าวันนี้ยังทำอะไรตามแผนได้บ้าง',
    'กิจกรรมที่เคยชอบกลายเป็นภาระ คุณอาจพักหนึ่งรอบแล้วดูว่าคิดถึงส่วนไหน',
    'วันนี้มีช่วงที่ทำให้คุณยิ้ม ลองนึกว่าใครหรืออะไรทำให้ช่วงนั้นพิเศษ'
  ],
  work:[
    'คุณมีไอเดียใหม่ ลองทำตัวอย่างหนึ่งชิ้นให้คนที่จะใช้จริงได้ลองก่อน',
    'ได้รับคำสั่งว่าให้แก้งานให้ดีขึ้น ลองขอดูตัวอย่างงานที่ตรงใจคนสั่งสักชิ้น',
    'ต้องตามแก้เรื่องเดิมบ่อย ๆ ลองทำรายการสั้น ๆ ไว้ตรวจก่อนส่งงาน',
    'เพื่อนร่วมทีมเงียบไป ลองถามเป็นการส่วนตัวว่ามีส่วนไหนที่อยากให้ช่วย',
    'มีงานด่วนแทรกเข้ามา ถามผู้มอบหมายว่างานไหนเลื่อนได้ก่อนรับปาก',
    'โจทย์เปลี่ยนกลางทาง ลองนัดทีมดูว่าส่วนไหนเก็บไว้ใช้ได้และส่วนไหนต้องทำใหม่',
    'งานเก่าค้างเพราะทุกคนรอคำตอบ ลองระบุว่าใครตัดสินใจปิดงานได้',
    'ลูกค้าชมงาน ลองถามว่าอะไรช่วยเขาได้มากที่สุดแล้วบอกต่อคนที่ทำส่วนนั้น'
  ],
  love:[
    'คุณอยากรู้จักใครสักคนมากขึ้น ลองชวนไปทำสิ่งที่ทั้งคู่สนใจและให้เขาเลือกได้',
    'เขาตอบข้อความช้าลง ถ้าคุณไม่สบายใจ ลองถามตรง ๆ ว่าช่วงนี้สะดวกคุยตอนไหน',
    'ต่างคนต่างยุ่ง ลองนัดช่วงสั้น ๆ ที่ทั้งคู่มั่นใจว่าจะให้เวลากันได้',
    'อีกฝ่ายเล่าเรื่องหนักใจ ลองถามก่อนว่าเขาอยากให้คุณช่วยคิดหรือแค่อยู่ฟัง',
    'คุณยังไม่พร้อมคุยบางเรื่อง บอกได้ว่าขอพักและอยากกลับมาคุยเมื่อไร',
    'ตารางชีวิตเริ่มไม่ตรงกัน ลองเสนอวิธีติดต่อที่สบายใจทั้งสองฝ่ายสักหนึ่งสัปดาห์',
    'เรื่องเก่ากลับมาทุกครั้งที่ขัดใจกัน ลองคุยทีละเรื่องเมื่อทั้งคู่พร้อม',
    'คุณรู้สึกดีที่อีกคนจำเรื่องเล็ก ๆ ได้ ลองบอกเขาว่าช่วงไหนที่ทำให้คุณยิ้ม'
  ],
  money:[
    'อยากลองขายของ ลองจดค่าใช้จ่ายของการทำชิ้นแรกให้ครบก่อนตัดสินใจ',
    'เห็นข้อเสนอราคาพิเศษ ลองตรวจยอดรวมหลังหมดช่วงโปรโมชั่นก่อนตอบรับ',
    'เงินเหลือแต่ละเดือนไม่เท่ากัน ลองย้อนดูว่ารายการไหนเกิดซ้ำเป็นประจำ',
    'มีคนขอให้ช่วยออกค่าใช้จ่าย ลองถามว่าเขาต้องการอะไรแล้วดูว่าคุณช่วยได้แค่ไหน',
    'เพื่อนชวนไปเที่ยวเกินงบ คุณอาจบอกจำนวนที่รับไหวและเสนอทางเลือกอื่น',
    'วันรับเงินเลื่อนออกไป ลองทำปฏิทินวันครบกำหนดเพื่อดูว่าช่วงไหนต้องระวัง',
    'เจอค่าสมาชิกที่ไม่ได้ใช้ ลองตรวจเงื่อนไขต่ออายุก่อนถึงรอบถัดไป',
    'คุณอยากให้รางวัลตัวเอง ลองดูว่าหลังหักรายจ่ายจำเป็นแล้วยังเหลือเท่าไร'
  ]
};

function opening(card,closing) {
  const lead={
    go:'แม่หมออยากให้คุณ',look:'แม่หมอมองว่าคุณน่าจะ',build:'แม่หมอแนะนำให้คุณ',
    care:'แม่หมออยากชวนคุณ',bound:'แม่หมอว่าคุณควร',shift:'แม่หมออยากให้คุณ',
    end:'แม่หมอมองว่าถึงเวลาที่คุณจะ',enjoy:'แม่หมออยากชวนคุณ'
  };
  if (!closing) return lead[card.theme]+card.focus+'นะคะ';
  const direction={
    go:'แล้วลองลงมือทีละนิด', look:'แล้วดูให้ชัดว่ายังขาดข้อมูลตรงไหน',
    build:'แล้วเลือกวิธีที่ทำต่อเนื่องไหว', care:'โดยเผื่อเวลาให้ใจคุณเองด้วย',
    bound:'และบอกขอบเขตที่คุณรับไหวให้ชัด', shift:'โดยเผื่อทางไว้หากมีอะไรเปลี่ยน',
    end:'และยอมวางส่วนที่คุณฝืนมานานลงบ้าง', enjoy:'แล้วสังเกตด้วยว่าอะไรทำให้คุณรู้สึกดีขึ้น'
  };
  return lead[card.theme]+card.focus+' '+direction[closing.theme]+'นะคะ';
}

function tailored(round,cards) {
  const [a,b,c,d]=cards,end=cards[cards.length-1];
  const q=intentFor(round),layout=layoutFor(round);
  const present=layout?.id==='path'?b:a;
  const lead=q?'“'+q.label+'” '+(answerFor(q,present).startsWith('ให้')?'แม่หมออยาก':'')+answerFor(q,present)
    :introductions[round.topic]+' '+opening(present,cards.length>1?end:null);
  const parts=[lead];
  const linked=new Set();
  function connect(x,y){
    const line=bridge(x,y);
    if(linked.has(line))return '';
    linked.add(line);return line;
  }
  const pair=(x,y)=>named(x)+' กับ'+named(y)+' '+connect(x,y);
  if(layout?.id==='path'){
    parts.push('เมื่อมองย้อนกลับไป '+named(a)+' ชวนคุณทบทวนว่าเคยมีจังหวะที่ต้อง'+a.focus+'หรือเปล่า พอกลับมาที่ปัจจุบัน '+named(b)+' ชี้ให้ดูสิ่งที่เกิดขึ้นตอนนี้ '+connect(a,b));
    parts.push('ถ้าจังหวะนี้ดำเนินต่อ '+named(c)+' ชวนให้คุณ'+c.focus+'ค่ะ '+connect(b,c));
  }else if(layout?.id==='resolve'){
    parts.push('ต้นเรื่องอยู่ที่'+named(a)+' ลองดูว่าคุณมีโอกาส'+a.focus+'แค่ไหน จุดติดขัดจาก'+named(b)+' คือ '+b.caution+' '+connect(a,b));
    parts.push('คำแนะนำของ'+named(c)+' คือให้คุณ'+c.focus+'ค่ะ '+connect(b,c));
  }else if(layout?.id==='deep'){
    parts.push('ประเด็นหลักจาก'+named(a)+' อยู่ที่การ'+a.focus+' สิ่งที่'+named(b)+'ชวนให้กลับมาดูคือ “'+b.question+'?” '+connect(a,b));
    parts.push('แรงช่วยจาก'+named(c)+' คือคุณอาจ'+c.focus+' ส่วน'+named(d)+'เตือนว่า '+d.caution+' '+connect(c,d));
    parts.push('เมื่อนำทั้งสองด้านมาเทียบกัน '+named(end)+' เสนอให้คุณ'+end.focus+'ค่ะ '+connect(d,end));
  }else{
    if(cards.length===1)parts.push(named(a)+' ชวนคุณ'+a.focus+' ลองถามตัวเองดูนะคะว่า “'+a.question+'?”');
    else{
      parts.push(pair(a,b)+' ลองเริ่มจากการ'+a.focus+' แล้วค่อยดูว่าคุณพร้อมจะ'+b.focus+'หรือยัง');
      if(cards.length>=4)parts.push('สิ่งที่ช่วยได้จาก'+named(c)+' คือการ'+c.focus+(cards.length===5?' อีกมุมจาก'+named(d)+' คือการ'+d.focus:'')+' '+connect(b,c));
      if(cards.length>=3)parts.push('ก้าวถัดไปจาก'+named(end)+' คือการ'+end.focus+' '+connect(cards[cards.length-2],end));
    }
  }
  const scene=q?q.scene:situations[round.topic][themes.indexOf(end.theme)];
  const action=q?q.step.replace(/^ลอง/,'')+'ค่ะ':'ถามตัวเองว่า “'+end.question+'?”';
  parts.push('ตัวอย่างเช่น '+scene+' หากใกล้เคียงกับเรื่องของคุณ ลอง'+action);
  parts.push(outcomes[round.topic][themes.indexOf(end.theme)]);
  return parts;
}

// Compose only after the last reveal. No question text, saved history or network input.
export function synthesis(round) {
  const cards=reading(round);
  if (cards.length!==round.count) return [];
  if (round.intent||round.layout||round.useReversals)return tailored(round,cards);
  const [start,check,support,other]=cards;
  const last=cards[cards.length-1];
  const outlook=outcomes[round.topic][themes.indexOf(last.theme)];
  const intro=round.mode==='daily'?'สำหรับวันนี้':introductions[round.topic];
  const used=new Set();
  function connect(a,b) {
    const phrase=bridge(a,b);
    if (used.has(phrase)) return '';
    used.add(phrase);
    return ' '+phrase;
  }
  const scene='ตัวอย่างเช่น '+situations[round.topic][themes.indexOf(last.theme)];
  const example=scene+' ถ้าเรื่องของคุณคล้ายกัน คุณอาจ'+last.focus+'ค่ะ';
  if (cards.length===1) {
    const emphasis={
      go:'การเริ่มต้นจะให้คำตอบได้มากเมื่อคุณเลือกสิ่งที่จะลองให้ชัด',
      look:'จังหวะนี้เหมาะกับการสังเกตสิ่งที่อาจมองข้ามตอนรีบหาคำตอบ',
      build:'สิ่งที่ทำซ้ำได้ในชีวิตประจำวันอาจสำคัญกว่าความพยายามครั้งใหญ่',
      care:'ความรู้สึกให้ข้อมูลอีกด้านหนึ่ง ลองฟังโดยยังไม่ต้องรีบแก้ทุกอย่าง',
      bound:'สิ่งที่คุณยอมรับได้มีขอบเขต การบอกให้ชัดช่วยให้เลือกรับภาระได้พอดี',
      shift:'ระหว่างที่เงื่อนไขกำลังเปลี่ยน การเผื่อทางเลือกไว้ช่วยให้ตั้งหลักได้',
      end:'คุณอาจต้องให้เวลากับการปิดเรื่องหนึ่ง ก่อนจะมีแรงให้สิ่งที่ตามมา',
      enjoy:'สิ่งที่กำลังไปได้ดีอาจบอกคุณได้ว่าอะไรควรค่าแก่การรักษาไว้'
    };
    return [intro+' '+opening(start)+' '+named(start)+' บอกอะไรได้บ้าง? '+emphasis[start.theme],
      scene+' แล้วสำหรับคุณเอง ลองถามใจดูนะคะว่า “'+start.question+'?”', outlook];
  }
  const first=intro+' '+opening(start,last)+' พออ่าน'+named(start)+' คู่กับ'+named(check);
  const paragraphs=[];
  if (cards.length===2) {
    paragraphs.push(first+connect(start,last)+' ลองถามตัวเองดูค่ะว่า “'+last.question+'?”');
  } else {
    paragraphs.push(first+connect(start,check)+' ถ้าคุณอยาก'+check.focus+' จะเริ่มตรงไหนก่อนดีคะ?');
    if (cards.length>=4) {
      const help='สำหรับ'+named(support)+' วิธีที่อาจช่วยคุณได้คือ'+support.focus;
      paragraphs.push(cards.length===5 ? help+connect(check,support)+' อีกทางที่'+named(other)+'ชวนให้ลองคือ'+other.focus+connect(support,other) : help+connect(check,support));
    }
    const before=cards[cards.length-2];
    paragraphs.push('สุดท้ายคือ'+named(last)+connect(before,last)+' แม่หมออยากให้คุณถามตัวเองก่อนตัดสินใจว่า “'+last.question+'?”');
  }
  paragraphs.push(example, outlook);
  return paragraphs;
}

export function reflection(round) {
  return synthesis(round).join('\n\n');
}

export function shareText(round) {
  const deck=round.mode==='oracle'?'ไพ่ออราเคิล':round.mode==='daily'?'ไพ่ประจำวัน':'ไพ่ทาโรต์';
  const layout=layoutFor(round);
  const heading = deck+' · '+topics[round.topic]+' · '+round.count+' ใบ'+(layout?' · '+layout.name:'');
  const summary=synthesis(round);
  return [heading,...reading(round).flatMap(item=>[item.position+' · '+cardName(item),item.meaning]),
    ...(summary.length?['คำทำนายรวม',summary.join('\n')]:[]),'เพื่อความบันเทิงและทบทวนตนเอง'];
}

export function publicUrl(url) {
  return new URL('./',url).href;
}
