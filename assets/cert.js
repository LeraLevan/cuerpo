/* ============================================================
   CUERPO — отрисовка подарочного сертификата
   ------------------------------------------------------------
   Один файл на две страницы: служебный генератор
   (sertifikaty/generator/) рисует им файл для отправки гостю,
   а страница сертификата (sertifikaty/) — предпросмотр.

   Макет повторяет бумажный бланк салона: слева зелёное поле с
   листовым узором, посередине белая полоса с заполняемыми
   строками, справа фотография с логотипом и подписями.
   Электронный отличается только тем, что строки уже заполнены —
   бумажный администратор дописывает от руки.

   Кегли заданы крупно намеренно: сертификат смотрят с телефона
   и чаще всего в пересланном сообщении, уменьшенным.
   ============================================================ */
window.CuerpoCert = (function(){
'use strict';

var W = 1600, H = 1128;
var SPLIT = 940;                     /* граница зелёного поля и фотографии */
var PAD   = 70;

var GREEN='#434F2D', GREEN_D='#3B4627', INK='#1F2A19', INK2='#4F463A',
    WHITE='#FFFFFF', CREAM='#F7F2E9';

var BAND_T = 400, BAND_B = 681;      /* белая полоса */

var MONTHS = ['января','февраля','марта','апреля','мая','июня',
              'июля','августа','сентября','октября','ноября','декабря'];

function money(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

function dateRu(iso){
  if(!iso){ return ''; }
  var p = String(iso).split('-');
  if(p.length !== 3){ return ''; }
  return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0];
}

/* Срок по умолчанию — три месяца от сегодняшнего дня. setMonth сам
   переносит год и подтягивает 31-е число к концу короткого месяца. */
function defaultTill(){
  var d = new Date();
  d.setMonth(d.getMonth() + 3);
  return d.getFullYear() + '-' + ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2);
}

/* ---------- фотография справа ----------
   Путь считаем от адреса самого cert.js: файл лежит в assets/, значит
   фотография — assets/img/. Иначе из generator/ и из sertifikaty/
   пришлось бы держать разные относительные пути. */
var photo = null, photoOK = false;
(function(){
  var src = '';
  var cur = document.currentScript;
  if (cur && cur.src) { src = cur.src; }
  else {
    var list = document.getElementsByTagName('script');
    for (var i = 0; i < list.length; i++) {
      if (list[i].src && list[i].src.indexOf('cert.js') > -1) { src = list[i].src; break; }
    }
  }
  photo = new Image();
  photo.onload = function(){ photoOK = true; };
  try { photo.src = new URL('img/s-back-daylight.webp', src).href; }
  catch(e){ photo.src = '../assets/img/s-back-daylight.webp'; }
})();

/* ---------- мелкая графика ---------- */

/* Разрядка вручную: ctx.letterSpacing поддерживают не все браузеры. */
function tracked(ctx, text, x, y, size, weight, color, track, font){
  ctx.font = weight + ' ' + size + 'px ' + (font || '"Jost"');
  ctx.fillStyle = color;
  var ch = text.split(''), i;
  for(i = 0; i < ch.length; i++){
    ctx.fillText(ch[i], x, y);
    x += ctx.measureText(ch[i]).width + track;
  }
  return x - track;
}

function trackedWidth(ctx, text, size, weight, track, font){
  ctx.font = weight + ' ' + size + 'px ' + (font || '"Jost"');
  var w = 0, ch = text.split('');
  for(var i = 0; i < ch.length; i++){ w += ctx.measureText(ch[i]).width + track; }
  return w - track;
}

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y,     x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x,     y + h, r);
  ctx.arcTo(x,     y + h, x,     y,     r);
  ctx.arcTo(x,     y,     x + w, y,     r);
  ctx.closePath();
}

/* Листовой узор бумажного бланка. Рисуем его сами: лист — две дуги,
   сходящиеся в кончиках, плюс прожилка. Контраст едва заметный,
   иначе узор начинает спорить с текстом. */
function leaf(ctx, x, y, h){
  var w = h * 0.42;
  ctx.beginPath();
  ctx.moveTo(x, y - h/2);
  ctx.bezierCurveTo(x + w, y - h/4, x + w, y + h/4, x, y + h/2);
  ctx.bezierCurveTo(x - w, y + h/4, x - w, y - h/4, x, y - h/2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - h/2 + 4);
  ctx.lineTo(x, y + h/2 - 4);
  ctx.stroke();
}

function pattern(ctx){
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, SPLIT, H); ctx.clip();
  ctx.strokeStyle = GREEN_D;
  ctx.lineWidth = 2.5;
  var stepX = 104, stepY = 128, row = 0;
  for(var y = -40; y < H + 80; y += stepY){
    for(var x = (row % 2 ? -30 : 20); x < SPLIT + 60; x += stepX){
      leaf(ctx, x, y, 96);
    }
    row++;
  }
  ctx.restore();
}

/* Фотография справа — вписываем по короткой стороне, лишнее обрезаем */
function cover(ctx, img, x, y, w, h){
  var k = Math.max(w / img.width, h / img.height);
  var dw = img.width * k, dh = img.height * k;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/* Иконки мессенджеров: белый кружок с зелёным знаком внутри, как на
   бумажном бланке. Рисуем сами, чтобы не тащить в холст внешние файлы.
   Трубку даём дугой с круглыми концами — на 54 пикселях это читается,
   а честная форма телефона превращается в кляксу. */
function msgIcon(ctx, kind, cx, cy, r){
  ctx.save();
  ctx.fillStyle = WHITE;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fill();

  if (kind === 'tg') {
    ctx.fillStyle = GREEN;
    ctx.beginPath();
    ctx.moveTo(cx - r*0.50, cy - r*0.02);
    ctx.lineTo(cx + r*0.52, cy - r*0.40);
    ctx.lineTo(cx + r*0.14, cy + r*0.48);
    ctx.lineTo(cx - r*0.02, cy + r*0.12);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 4);
    ctx.strokeStyle = GREEN; ctx.lineCap = 'round'; ctx.lineWidth = r*0.30;
    ctx.beginPath();
    ctx.arc(0, 0, r*0.42, Math.PI*0.16, Math.PI*0.84);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* Длинные значения ужимаем по кеглю, потом переносим */
function fit(ctx, text, max, size, weight, font, min){
  ctx.font = weight + ' ' + size + 'px ' + font;
  while(size > (min || 26) && ctx.measureText(text).width > max){
    size -= 2;
    ctx.font = weight + ' ' + size + 'px ' + font;
  }
  return size;
}

/* data: {mode:'sum'|'svc', sum, svc, num, to, from, till} */
function draw(cv, data){
  var ctx = cv.getContext('2d');
  cv.width = W; cv.height = H;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  /* ---------- левое поле ---------- */
  ctx.fillStyle = GREEN; ctx.fillRect(0, 0, SPLIT, H);
  pattern(ctx);

  ctx.fillStyle = WHITE;
  ctx.font = '600 118px "Cormorant Garamond"';
  ctx.fillText('Подарочный', PAD, 182);
  tracked(ctx, 'СЕРТИФИКАТ', PAD, 302, 94, '300', WHITE, 12);

  /* ---------- белая полоса ---------- */
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, BAND_T, SPLIT, BAND_B - BAND_T);

  var LBL = 30, lineX;
  function row(label, value, y){
    ctx.fillStyle = INK;
    ctx.font = '500 ' + LBL + 'px "Jost"';
    ctx.fillText(label, PAD, y);
    lineX = PAD + ctx.measureText(label).width + 16;
    /* линия бланка остаётся и в электронном — по ней узнаётся сертификат */
    ctx.strokeStyle = 'rgba(31,42,25,.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(lineX, y + 10); ctx.lineTo(SPLIT - PAD, y + 10); ctx.stroke();
    if (value) {
      var max = SPLIT - PAD - lineX - 10;
      var sz = fit(ctx, value, max, 34, '400', '"Jost"', 22);
      ctx.fillStyle = INK2;
      ctx.font = '400 ' + sz + 'px "Jost"';
      ctx.fillText(value, lineX + 8, y);
    }
  }

  var isSum = data.mode !== 'svc';
  var what;
  if (isSum) {
    what = money(String(data.sum || '').replace(/\D/g, '')) + ' ₽';
  } else {
    what = data.svc || '';
    if (what.charAt(0) !== '«') { what = '«' + what + '»'; }
  }

  row('Для кого:',      data.to || '',      470);
  row('На посещение:',  what,               560);
  row('Срок действия:', dateRu(data.till),  650);

  /* ---------- низ зелёного поля ---------- */
  if (data.num) {
    tracked(ctx, 'СЕРТИФИКАТ № ' + data.num, PAD, 730, 22, '400', 'rgba(255,255,255,.72)', 4);
  }
  if (data.from) {
    var ft = 'от ' + data.from;
    ctx.font = 'italic 400 30px "Cormorant Garamond"';
    ctx.fillStyle = 'rgba(255,255,255,.82)';
    ctx.fillText(ft, SPLIT - PAD - ctx.measureText(ft).width, 732);
  }

  var cxc = SPLIT / 2;
  msgIcon(ctx, 'wa', cxc - 92, 812, 26);
  msgIcon(ctx, 'vb', cxc,      812, 26);
  msgIcon(ctx, 'tg', cxc + 92, 812, 26);

  var phone = '+7 927 892 30 13';
  var pw = trackedWidth(ctx, phone, 46, '400', 5);
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
  roundRect(ctx, cxc - pw/2 - 44, 862, pw + 88, 92, 46); ctx.stroke();
  tracked(ctx, phone, cxc - pw/2, 922, 46, '400', WHITE, 5);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,.78)';
  ctx.font = '300 26px "Jost"';
  ctx.fillText('*по предварительной записи', cxc, 992);
  ctx.font = '300 28px "Jost"';
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.fillText('Режим работы: с 9.00 до 21.00', cxc, 1052);
  ctx.fillText('Тольятти, Приморский бульвар, 57', cxc, 1096);
  ctx.textAlign = 'left';

  /* ---------- правое поле: фотография ---------- */
  var rx = SPLIT, rw = W - SPLIT;
  ctx.fillStyle = '#2C2622'; ctx.fillRect(rx, 0, rw, H);
  if (photoOK) { cover(ctx, photo, rx, 0, rw, H); }

  var g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0,    'rgba(20,16,12,.52)');
  g.addColorStop(0.42, 'rgba(20,16,12,.16)');
  g.addColorStop(1,    'rgba(20,16,12,.62)');
  ctx.fillStyle = g; ctx.fillRect(rx, 0, rw, H);

  /* логотип */
  ctx.textAlign = 'right';
  tracked(ctx, 'МАСТЕРСКАЯ ПО ТЕЛУ',
          rx + rw - 62 - trackedWidth(ctx, 'МАСТЕРСКАЯ ПО ТЕЛУ', 17, '400', 6),
          132, 17, '400', 'rgba(255,255,255,.9)', 6);
  ctx.fillStyle = WHITE;
  ctx.font = 'italic 500 92px "Cormorant Garamond"';
  ctx.fillText('Cuerpo', rx + rw - 58, 212);
  ctx.textAlign = 'left';

  /* полупрозрачная плашка с напоминанием */
  ctx.fillStyle = 'rgba(255,255,255,.17)';
  roundRect(ctx, rx + 46, 486, rw - 92, 132, 6); ctx.fill();
  ctx.textAlign = 'center';
  var mid = rx + rw / 2;
  tracked(ctx, 'НАПОМИНАНИЕ',
          mid - trackedWidth(ctx, 'НАПОМИНАНИЕ', 38, '400', 7) / 2,
          546, 38, '400', WHITE, 7);
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  ctx.font = 'italic 400 34px "Cormorant Garamond"';
  ctx.fillText('найти время для себя', mid, 596);

  /* подпись внизу */
  function centreTracked(text, y, size, track){
    tracked(ctx, text, mid - trackedWidth(ctx, text, size, '400', track) / 2,
            y, size, '400', WHITE, track);
  }
  centreTracked('СТАНЕМ СКУЛЬПТОРАМИ', 962, 33, 1.5);
  centreTracked('ВАШЕГО ТЕЛА',         1012, 33, 1.5);
  ctx.textAlign = 'left';
}

/* Шрифты грузятся из Google Fonts, фотография — своя. Без ожидания
   холст успевает отрисоваться системным шрифтом и без снимка. */
function ready(cb){
  function again(){ try { cb(); } catch(e){} }
  if (photo && !photoOK) {
    photo.addEventListener('load', again);
    photo.addEventListener('error', again);
  }
  if (!document.fonts || !document.fonts.load){ setTimeout(again, 400); return; }
  Promise.all([
    document.fonts.load('600 118px "Cormorant Garamond"'),
    document.fonts.load('italic 500 92px "Cormorant Garamond"'),
    document.fonts.load('300 94px "Jost"'),
    document.fonts.load('400 46px "Jost"')
  ]).then(again).catch(again);
  document.fonts.ready.then(again);
}

return { draw: draw, ready: ready, money: money, dateRu: dateRu,
         defaultTill: defaultTill, W: W, H: H };
})();
