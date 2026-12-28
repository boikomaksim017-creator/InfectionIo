import { landmarks } from './places.js';

// Only numeric indices from the local atlas may be stored in a layout.
export const textureSets=[
  ['home','Жилые дома',24],['shop','Магазины',24],['depot','Промзона',24],
  ['car0','Седаны',16],['car1','Пикапы',16],['car2','Фургоны',16],['car3','Патруль',16],
  ['wall','Бетон',8],['brick','Кирпич',8],['barricade','Баррикады',8],['crate','Ящики',8],
  ['lamp','Фонари',8],['prop42','Кусты',16],['prop40','Сухостой',8],
  ['kit','Малая архитектура',8],['hazard','Зона карантина',16],['scrap','Обломки',16],
  ['leaks','Разливы',16],['asphalt','Повреждения дорог',16],['growth','Зарастание',16],
  ['papers','Следы эвакуации',16],['tracks','Колея',16],['paving','Покрытия',24],
  ...landmarks.map(([key,label])=>[key,label,8]),['biomes','Ландшафты',24]
];

const sizes=Object.fromEntries(textureSets.map(([key,,count])=>[key,count]));
export function textureCount(key){return Object.hasOwn(sizes,key)?sizes[key]:0}
