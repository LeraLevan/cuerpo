/* ============================================================
   CUERPO — отрисовка подарочного сертификата
   ------------------------------------------------------------
   Подложка — настоящий бланк салона (assets/img/cert-blank.webp),
   тот же, что печатают на бумаге. Рисовать его заново смысла нет:
   шрифт заголовка, рукописный логотип и фотография у салона свои,
   повторить их один в один всё равно не вышло бы.

   Поэтому холст равен бланку пиксель в пиксель (1200×857), а код
   только вписывает значения в три строки — ровно туда, где
   администратор заполняет бумажный от руки. Координаты линий
   сняты с самого файла, не на глаз.

   Один файл на две страницы: генератор (sertifikaty/generator/)
   рисует им файл для гостя, страница сертификата — предпросмотр.
   ============================================================ */
window.CuerpoCert = (function(){
'use strict';

var W = 1200, H = 857;

/* Координаты линий бланка. Если салон пришлёт новую версию бланка —
   пересчитать их заново, вручную не подгонять: линии ищутся как самые
   длинные тёмные отрезки внутри белой полосы. */
var ROW_TO   = { x: 202, y: 349, right: 631 };   /* «Для кого:»      линия y=356 */
var ROW_WHAT = { x: 262, y: 391, right: 631 };   /* «На посещение:»  линия y=398 */
var ROW_MORE = { x:  94, y: 431, right: 631 };   /* вторая строка    линия y=438 */
var ROW_TILL = { x: 266, y: 471, right: 631 };   /* «Срок действия:» линия y=478 */
var PANEL_CX = 358;                              /* центр зелёного поля */

var INK = '#2A2A26';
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

/* ---------- подложка ----------
   Путь считаем от адреса самого cert.js: файл лежит в assets/, значит
   бланк — в assets/img/. Иначе из generator/ и из sertifikaty/
   пришлось бы держать разные относительные пути. */
var blank = null, blankOK = false;
(function(){
  var src = '', cur = document.currentScript;
  if (cur && cur.src) { src = cur.src; }
  else {
    var list = document.getElementsByTagName('script');
    for (var i = 0; i < list.length; i++) {
      if (list[i].src && list[i].src.indexOf('cert.js') > -1) { src = list[i].src; break; }
    }
  }
  blank = new Image();
  blank.onload = function(){ blankOK = true; };
  try { blank.src = new URL('img/cert-blank.webp', src).href; }
  catch(e){ blank.src = '../assets/img/cert-blank.webp'; }
})();

/* ---------- вписывание значений ---------- */

function setFont(ctx, size){ ctx.font = '400 ' + size + 'px "Jost"'; }

/* Длинное значение сначала ужимаем по кеглю и только потом переносим:
   строка в 18 пунктов читается хуже, чем две по 26. */
function shrink(ctx, text, max, size, min){
  setFont(ctx, size);
  while(size > min && ctx.measureText(text).width > max){
    size -= 1;
    setFont(ctx, size);
  }
  return size;
}

function put(ctx, text, row, size){
  if(!text){ return; }
  setFont(ctx, size);
  ctx.fillStyle = INK;
  ctx.fillText(text, row.x, row.y);
}

/* «На посещение» — единственное поле, куда попадают длинные названия
   программ. Под него на бланке есть вторая линия, ей и пользуемся. */
function putVisit(ctx, text){
  if(!text){ return; }
  var w1 = ROW_WHAT.right - ROW_WHAT.x;
  var size = shrink(ctx, text, w1, 27, 23);
  setFont(ctx, size);
  if (ctx.measureText(text).width <= w1){
    put(ctx, text, ROW_WHAT, size);
    return;
  }
  /* не влезло — делим по словам между первой и второй строкой */
  var words = text.split(' '), first = '', i = 0;
  setFont(ctx, 27);
  while(i < words.length){
    var test = first ? first + ' ' + words[i] : words[i];
    if(ctx.measureText(test).width > w1){ break; }
    first = test; i++;
  }
  var rest = words.slice(i).join(' ');
  if(!first){ first = words[0]; rest = words.slice(1).join(' '); }
  put(ctx, first, ROW_WHAT, 27);
  var w2 = ROW_MORE.right - ROW_MORE.x;
  put(ctx, rest, ROW_MORE, shrink(ctx, rest, w2, 27, 20));
}

/* data: {mode:'sum'|'svc', sum, svc, num, to, from, till} */
function draw(cv, data){
  var ctx = cv.getContext('2d');
  cv.width = W; cv.height = H;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  if (blankOK) {
    ctx.drawImage(blank, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#434F2D'; ctx.fillRect(0, 0, W, H);
  }

  /* «Для кого» и «от кого» — одной строкой: отдельного поля на бланке нет */
  var who = data.to || '';
  if (data.from) { who = who ? who + ' от ' + data.from : 'от ' + data.from; }
  put(ctx, who, ROW_TO, shrink(ctx, who, ROW_TO.right - ROW_TO.x, 27, 20));

  var isSum = data.mode !== 'svc';
  var what;
  if (isSum) {
    what = money(String(data.sum || '').replace(/\D/g, '')) + ' ₽';
  } else {
    what = data.svc || '';
    /* «SPA для двоих «Девичник»» — кавычки в кавычках. Обрамляем только
       те названия, где своих кавычек нет вовсе. */
    if (what && what.indexOf('«') < 0) { what = '«' + what + '»'; }
  }
  putVisit(ctx, what);

  put(ctx, dateRu(data.till), ROW_TILL, 27);

  /* Номера на бланке нет — ставим мелко внизу зелёного поля, чтобы
     администратор и гость могли найти сертификат в YCLIENTS. */
  if (data.num) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.font = '400 15px "Jost"';
    ctx.fillText('№ ' + data.num, PANEL_CX, 840);
    ctx.textAlign = 'left';
  }
}

/* Подложка и шрифт грузятся сетью: без ожидания холст успевает
   отрисоваться пустым и таким и остаётся. */
function ready(cb){
  function again(){ try { cb(); } catch(e){} }
  if (blank && !blankOK) {
    blank.addEventListener('load', again);
    blank.addEventListener('error', again);
  }
  if (!document.fonts || !document.fonts.load){ setTimeout(again, 400); return; }
  document.fonts.load('400 27px "Jost"').then(again).catch(again);
  document.fonts.ready.then(again);
}

return { draw: draw, ready: ready, money: money, dateRu: dateRu,
         defaultTill: defaultTill, W: W, H: H };
})();
