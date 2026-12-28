// Stable keys used by the map format and the public matchmaking whitelist.
// Landmark sizes are half extents, just like the original city objects.
export const places=[
  {id:'port',name:'Порт «Маяк»',size:3,floor:'pier',tint:'#a4e0e7',tip:'Обойди ряды контейнеров по краю причала.',kit:[
    ['beacon','Маяк',67,65,194],['freight','Контейнер',112,43,86],['gantry','Портовый кран',96,75,179]]},
  {id:'rail',name:'Станция 13',size:2,floor:'rails',tint:'#ffd994',tip:'Стреляй вдоль путей и меняй платформу через разрывы.',kit:[
    ['engine','Тепловоз',133,49,97],['wagon','Вагон',125,46,89],['signal','Семафор',39,35,135]]},
  {id:'polar',name:'Полюс-9',size:3,floor:'snow',tint:'#c2e6ff',tip:'Держись у куполов. Между базами мало укрытий.',kit:[
    ['dome','Полярный купол',98,93,125],['spruce','Ель',39,39,132],['radar','Радар',72,65,169]]},
  {id:'canyon',name:'Красный каньон',size:3,floor:'clay',tint:'#ffba8d',tip:'Уводи орду по извилистым проходам между скалами.',kit:[
    ['mesa','Скала',97,68,124],['cactus','Кактус',34,30,95],['derrick','Нефтяная вышка',83,70,181]]},
  {id:'garden',name:'Нулевой сад',size:2,floor:'moss',tint:'#ceee90',tip:'Прорывайся из теплиц к широким дорожкам по краям.',kit:[
    ['glasshouse','Теплица',119,77,115],['spores','Грибы',43,40,89],['trapplant','Мухоловка',52,48,121]]},
  {id:'fair',name:'Парк «Орбита»',size:2,floor:'mosaic',tint:'#ffc5cf',tip:'Беги по кругу и срезай путь между шатрами.',kit:[
    ['wheel','Колесо обозрения',112,61,202],['circus','Шапито',85,84,151],['popcorn','Попкорн',56,38,95]]}
];
export const landmarks=places.flatMap(p=>p.kit);
export const floors=places.map(p=>p.floor);
export const pigments={pier:'#d3ae80',rails:'#aaa49a',snow:'#deeff3',clay:'#e69b70',moss:'#a3c573',mosaic:'#f2dcba'};
export function place(id){return places.find(p=>p.id===id)}
