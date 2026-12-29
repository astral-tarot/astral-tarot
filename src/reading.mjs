import {oracle, tarot, topics} from './decks.mjs';

export const version = '0.4.3';
export const positions = ['สถานการณ์', 'สิ่งที่ควรพิจารณา', 'แนวทางเดินต่อ'];
const positionPrompts = [
  'นึกถึงเหตุการณ์ล่าสุดที่คำอ่านนี้ช่วยให้มองชัดขึ้น',
  'ถามตัวเองว่ามีมุมไหนจากคำอ่านนี้ที่ยังไม่ได้พิจารณา',
  'เลือกหนึ่งอย่างจากคำอ่านที่ทำได้จริง แล้วกำหนดว่าจะเริ่มเมื่อไร'
];
export const roundKey = 'astral-tarot.round.v1';
export const historyKey = 'astral-tarot.history.v1';
export const dailyKey = 'astral-tarot.daily.v1';
export const settingsKey = 'astral-tarot.settings.v1';
export const deckFor = (mode) => mode === 'oracle' ? oracle : tarot;
export const limitFor = (mode, count) => mode === 'tarot' && count === 3 ? 3 : 1;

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

export function togglePick(round, slot) {
  if (round.revealed || !Number.isInteger(slot) || slot < 0 || slot >= round.order.length) return round;
  if (round.picks.includes(slot)) return {...round,picks:round.picks.filter(pick=>pick!==slot)};
  if (round.picks.length === round.count) return round;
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
  return round.order.length === length && validSlots(round.order) && validSlots(round.picks)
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

export function reading(round) {
  return round.picks.slice(0,round.revealed).map((slot, index) => {
    const card = deckFor(round.mode)[round.order[slot]];
    const position = round.count === 1 ? 'มุมมองหลัก' : positions[index];
    const meaning = card.meanings[round.topic];
    return {card, position, meaning, prompt:round.count===3?positionPrompts[index]:null};
  });
}

export function reflection(round) {
  const parts = reading(round);
  if (parts.length !== round.count) return '';
  if (parts.length === 1) return 'นึกถึงเรื่องที่คุณตั้งใจมาทบทวน จากมุมของไพ่'+parts[0].card.th+' มีก้าวเล็กอะไรที่คุณอยากลองในวันนี้?';
  return 'เริ่มจากสังเกตสิ่งที่ '+parts[0].card.th+' ชวนมอง แล้วใช้มุมจาก '+parts[1].card.th+' พิจารณาทางเลือก ก่อนลองลงมือด้วยแนวทางจาก '+parts[2].card.th+' สิ่งแรกที่คุณพร้อมทำคืออะไร?';
}

export function shareText(round) {
  const heading = round.mode === 'oracle' ? 'ไพ่ออราเคิล' : round.mode === 'daily' ? 'ไพ่ประจำวัน' : topics[round.topic];
  return [heading, ...reading(round).flatMap(item => [item.position+' · '+item.card.th,[item.meaning,item.prompt].filter(Boolean).join(' ')]), 'เพื่อความบันเทิงและทบทวนตนเอง'];
}

export function publicUrl(url) {
  return new URL('./',url).href;
}
