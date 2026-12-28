// Display-only impulses. Bits detach head, near/far arm, near/far leg.
// Three takes: stagger, sweep, tumble. Each weapon has its own impulses and timing.
function style(title,kind,travel,lift,delay,scatter,masks){
  return {title,kind,travel,lift,delay,scatter,masks};
}
export const finishes={
  0:style('Подкос','drop',35,6,.06,33,[0,2,1]),
  1:style('Навылет','burst',72,23,.06,70,[2,5,12]),
  2:style('Разнос','buck',138,59,.015,117,[7,25,31]),
  3:style('Очередь','burst',50,9,.12,59,[4,10,7]),
  4:style('Прошивка','rail',132,27,.02,155,[1,7,5]),
  5:style('Тяжёлая очередь','burst',108,39,.09,100,[6,21,15]),
  6:style('Подброс','boom',92,122,.01,151,[31,23,29]),
  7:style('В клочья','burst',145,52,.14,138,[15,27,31]),
  8:style('В пепел','fire',18,2,.29,31,[0,4,1]),
  9:style('Распил','saw',38,35,.055,96,[24,14,31]),
  10:style('На болте','bolt',162,15,.01,73,[0,2,1]),
  11:style('Короткое замыкание','tesla',22,48,.25,65,[0,6,25]),
  12:style('Двойной удар','pair',63,17,.08,77,[6,9,5]),
  13:style('Ударная волна','boom',165,92,.012,195,[31,27,31]),
  barrel:style('Осколки','boom',113,84,.02,140,[15,31,23]),
  bomber:style('Детонация','boom',84,62,.02,127,[31,29,31]),
  contact:style('Укус','bite',26,3,.14,42,[0,2,4]),
  heavy:style('Снос','buck',111,56,.03,89,[2,9,20]),
  jump:style('Наскок','pounce',77,19,.025,67,[0,3,6]),
  slam:style('Удар босса','slam',98,78,.065,112,[24,7,31]),
  acid:style('Растворение','acid',12,0,.18,35,[1,11,31])
};
export const finaleDuration=1.16;
