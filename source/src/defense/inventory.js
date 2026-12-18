/** 3-slot item bar for the second level. */

export const ITEM_DEFS = {
  emp: { name: 'EMP 干扰器', short: 'EMP', color: '#66d9ff', icon: 'EMP' },
  dash: { name: '冲刺剂', short: 'DASH', color: '#ffd166', icon: '>>' },
  repair: { name: '维修包', short: 'FIX', color: '#8dffb0', icon: '+' },
};

export const ITEM_ORDER = ['emp', 'dash', 'repair'];

export class Inventory {
  constructor(size = 3, stack = 3) {
    this.size = size;
    this.stack = stack;
    this.slots = Array.from({ length: size }, () => null);
    this.selected = 0;
  }

  pickup(type) {
    if (!ITEM_DEFS[type]) return false;
    const existing = this.slots.find((slot) => slot?.type === type && slot.count < this.stack);
    if (existing) {
      existing.count += 1;
      return true;
    }
    const empty = this.slots.findIndex((slot) => slot == null);
    if (empty < 0) return false;
    this.slots[empty] = { type, count: 1 };
    if (empty < this.selected || this.slots[this.selected] == null) this.selected = empty;
    return true;
  }

  select(index) {
    if (index < 0 || index >= this.size) return false;
    this.selected = index;
    return true;
  }

  current() {
    return this.slots[this.selected] ?? null;
  }

  consume(type = null) {
    const slot = this.slots[this.selected];
    if (!slot || (type && slot.type !== type)) return null;
    slot.count -= 1;
    const result = slot.type;
    if (slot.count <= 0) this.slots[this.selected] = null;
    return result;
  }

  reset() {
    this.slots = Array.from({ length: this.size }, () => null);
    this.selected = 0;
  }

  debug() {
    return {
      selected: this.selected,
      slots: this.slots.map((slot) => (slot ? { ...slot } : null)),
    };
  }
}
