'use strict';
const byId = id => document.getElementById(id);
const ranks = ['A','2','3','4','5','6','7','8','9','10'];
const weights = [-1,1,1,1,1,1,0,0,0,-1];
const ten = ranks.length - 1;
const capacity = (i, decks) => decks * (i === ten ? 16 : 4);
const selector = byId('decks');
const dialog = document.querySelector('dialog');
const key = 'shoeCount.v3';
let decks = 6;
let historyIds = [];
const viewer = new URLSearchParams(location.search).has('room');
let publish = () => {};

for (let n = 1; n <= 8; n++) {
  selector.add(new Option(n + (n === 1 ? ' deck' : ' decks'), n));
}
if (!viewer) try {
  const current = localStorage.getItem(key);
  const oldRanks = localStorage.getItem('shoeCount.v2');
  const saved = JSON.parse(current ?? oldRanks ?? localStorage.getItem('shoeCount.v1'));
  const slots = current !== null ? ranks.length : oldRanks !== null ? 13 : 52;
  if (saved && Number.isInteger(saved.decks) && saved.decks >= 1 && saved.decks <= 8 &&
      Array.isArray(saved.cards) && saved.cards.length <= saved.decks * 52) {
    const counts = Array(slots).fill(0);
    const limit = i => slots === 52 ? saved.decks : slots === 13 ? saved.decks * 4 : capacity(i, saved.decks);
    if (saved.cards.every(i => Number.isInteger(i) && i >= 0 && i < slots && ++counts[i] <= limit(i))) {
      decks = saved.decks;
      // Older shoes stored one block of 13 ranks per suit.
      historyIds = saved.cards.map(id => Math.min(id % 13, ten));
    }
  }
} catch { byId('warning').hidden = false; }

const cards = ranks.map((rank, i) => {
  const button = document.createElement('button');
  button.className = 'card';
  button.innerHTML = '<small></small><b>' + (i + 1) + '</b><output aria-live="off"></output>';
  if (i === ten) {
    const faces = document.createElement('span');
    faces.textContent = 'J Q K';
    button.querySelector('b').append(faces);
  }
  button.onclick = () => {
    historyIds.push(i);
    render();
  };
  byId('table').append(button);
  return {button, name:i === 0 ? '1, Ace' : i === ten ? '10, J, Q, K' : rank};
});

const breakdown = ranks.map(rank => {
  const item = document.createElement('div');
  item.innerHTML = '<b>' + rank + '</b>';
  const meters = ['Value', 'Lower than', 'Higher than'].map(label => {
    const output = document.createElement('output');
    output.setAttribute('aria-live', 'off');
    output.setAttribute('aria-label', label + ' ' + rank);
    const track = document.createElement('div');
    track.className = 'track';
    const fill = document.createElement('div');
    track.append(fill);
    item.append(output, track);
    return {output, fill};
  });
  byId('values').append(item);
  return meters;
});

function showCount(id, count, decimals) {
  const node = byId(id);
  node.textContent = count === null ? '—' : (count > 0 ? '+' : '') + count.toFixed(decimals);
  node.className = count > 0 ? 'positive' : count < 0 ? 'negative' : '';
}

function render() {
  const total = decks * 52;
  const left = total - historyIds.length;
  const copies = ranks.map((_, i) => capacity(i, decks));
  let running = 0;
  for (const i of historyIds) {
    copies[i]--;
    running += weights[i];
  }
  selector.value = decks;
  byId('left').innerHTML = left + '<small> / ' + total + '</small>';
  byId('played').textContent = historyIds.length;
  const historyList = byId('cardHistory');
  historyList.replaceChildren(...historyIds.slice().reverse().map(i => {
    const entry = document.createElement('li');
    entry.textContent = ranks[i];
    return entry;
  }));
  historyList.scrollTop = 0;
  showCount('running', running, 0);
  showCount('trueCount', left ? running * 52 / left : null, 1);
  byId('undoButton').disabled = viewer || historyIds.length === 0;
  byId('hint').textContent = viewer ? 'Read-only · Updates automatically' :
    left ? 'Tap a value to record a card.' : 'Shoe empty. Reset or undo to continue.';
  const percent = n => (left ? 100*n/left : 0).toFixed(2) + '%';

  cards.forEach(({button,name}, i) => {
    const n = copies[i];
    button.disabled = viewer || !n;
    button.classList.toggle('used', n < capacity(i, decks));
    button.querySelector('small').textContent = '×' + n;
    button.querySelector('output').textContent = percent(n);
    button.setAttribute('aria-label', name + ', ' + n + ' left, ' + percent(n));
  });
  const low = percent(left - copies[ten]);
  byId('under').textContent = left ? low : '\u2014';
  byId('tenOdds').textContent = left ? percent(copies[ten]) : '\u2014';
  byId('bar').style.width = low;
  breakdown.forEach((meters, i) => {
    const lower = copies.slice(0, i).reduce((sum, n) => sum + n, 0);
    const higher = left - lower - copies[i];
    const counts = [copies[i], lower, higher];
    meters.forEach(({output, fill}, index) => {
      const odds = percent(counts[index]);
      output.textContent = left ? odds : '—';
      fill.style.width = odds;
    });
  });
  if (viewer) return;
  publish();
  try {
    localStorage.setItem(key, JSON.stringify({decks,cards:historyIds}));
  } catch { byId('warning').hidden = false; }
}

function reset(next) {
  decks = next;
  historyIds = [];
  render();
}
function requestReset(next) {
  if (!historyIds.length) return reset(next);
  selector.value = decks;
  dialog.querySelector('p').textContent = 'Clear all played cards and start with ' + next +
    (next === 1 ? ' deck?' : ' decks?');
  dialog.returnValue = 'cancel';
  dialog.onclose = () => {
    if (dialog.returnValue === 'confirm') reset(next);
  };
  dialog.showModal();
}
selector.onchange = () => requestReset(Number(selector.value));
byId('resetButton').onclick = () => requestReset(decks);
byId('undoButton').onclick = () => {
  historyIds.pop();
  render();
};
if (viewer) {
  document.body.classList.add('watching');
  selector.disabled = true;
  byId('resetButton').hidden = byId('undoButton').hidden = true;
  document.querySelector('.toolbar h2').textContent = 'Cards remaining';
} else render();
publish = setupLive(() => ({decks, cards: historyIds.join('')}), state => {
  if (!state || !Number.isInteger(state.decks) || state.decks < 1 || state.decks > 8 ||
      typeof state.cards !== 'string' || !/^[0-9]{0,416}$/.test(state.cards)) return false;
  const counts = ranks.map(() => 0);
  const ids = Array.from(state.cards, Number);
  if (ids.some(i => ++counts[i] > capacity(i, state.decks))) return false;
  decks = state.decks;
  historyIds = ids;
  render();
  return true;
});
if (location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    byId('warning').textContent = 'Offline caching unavailable. Open index.html locally for offline use.';
    byId('warning').hidden = false;
  });
}
