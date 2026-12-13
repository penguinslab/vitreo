/* The words in 8 languages. Dates, times and time differences are written by Intl, not here. */
export const LANGS = ['ja', 'en', 'zh', 'ko', 'es', 'fr', 'de', 'ar'];
const pick = (row, lang) => row[LANGS.indexOf(lang)];
export const tagOf = (lang) => (lang === 'zh' ? 'zh-Hans' : lang);
export const dirOf = (lang) => (lang === 'ar' ? 'rtl' : 'ltr');

const T = {
  title: ['世界の時間', 'World time', '世界时间', '세계 시간', 'Hora mundial', 'Heures du monde', 'Weltzeit', 'توقيت العالم'],
  find: ['都市を探す', 'Find a city', '查找城市', '도시 찾기', 'Buscar una ciudad', 'Chercher une ville', 'Stadt suchen', 'ابحث عن مدينة'],
  none: ['都市が見つかりません', 'No city found', '未找到城市', '도시를 찾을 수 없음', 'Ninguna ciudad encontrada', 'Aucune ville trouvée', 'Keine Stadt gefunden', 'لم يتم العثور على مدينة'],
  shift: ['時刻を動かす', 'Move the time', '调整时间', '시간 옮기기', 'Cambiar la hora', 'Décaler l’heure', 'Zeit verschieben', 'تغيير الوقت'],
  now: ['いまに戻す', 'Back to now', '回到现在', '지금으로 돌아가기', 'Volver a ahora', 'Revenir à maintenant', 'Zurück zu jetzt', 'العودة إلى الآن'],
  you: ['あなたの時刻', 'Your time', '你的时间', '내 시간', 'Tu hora', 'Votre heure', 'Ihre Zeit', 'توقيتك'],
  diff: ['時差', 'Time difference', '时差', '시차', 'Diferencia horaria', 'Décalage horaire', 'Zeitunterschied', 'فرق التوقيت'],
  same: ['あなたと同じ時刻', 'Same time as you', '与你同一时间', '나와 같은 시간', 'La misma hora que tú', 'Même heure que vous', 'Gleiche Zeit wie bei Ihnen', 'نفس توقيتك'],
  kinds: ['いろいろなガラス', 'More kinds of glass', '更多玻璃', '여러 가지 유리', 'Más tipos de vidrio', 'D’autres types de verre', 'Mehr Glasarten', 'أنواع أخرى من الزجاج'],
  back: ['地球の裏側', 'Far side of the globe', '地球的另一面', '지구 반대편', 'El otro lado del globo', 'L’autre côté du globe', 'Rückseite der Erde', 'الجانب الآخر من الأرض'],
  bubble: ['シャボン玉', 'Soap bubble', '肥皂泡', '비눗방울', 'Pompa de jabón', 'Bulle de savon', 'Seifenblase', 'فقاعة صابون'],
  xray: ['透視', 'X-ray', '透视', '투시', 'Rayos X', 'Rayons X', 'Röntgenblick', 'أشعة سينية'],
  heat: ['熱', 'Heat', '热', '열', 'Calor', 'Chaleur', 'Wärme', 'الحرارة'],
  swap: ['海と陸が逆', 'Land and sea swapped', '海陆互换', '바다와 육지가 반대', 'Tierra y mar al revés', 'Terre et mer inversées', 'Land und Meer vertauscht', 'تبادل اليابسة والبحر'],
  map: ['古地図', 'Old map', '古地图', '고지도', 'Mapa antiguo', 'Carte ancienne', 'Alte Karte', 'خريطة قديمة'],
  blocks: ['ブロック', 'Blocks', '积木', '블록', 'Bloques', 'Blocs', 'Bausteine', 'مكعبات'],
  zones: ['時刻の帯', 'Hours of the day', '时刻带', '시각 띠', 'Franjas horarias', 'Bandes horaires', 'Stundenstreifen', 'أشرطة الساعات'],
  gravity: ['重力', 'Gravity', '引力', '중력', 'Gravedad', 'Gravité', 'Schwerkraft', 'الجاذبية'],
  size: ['本当の大きさ', 'True size', '真实大小', '실제 크기', 'Tamaño real', 'Taille réelle', 'Wahre Größe', 'الحجم الحقيقي'],
  hole: ['ブラックホール', 'Black hole', '黑洞', '블랙홀', 'Agujero negro', 'Trou noir', 'Schwarzes Loch', 'ثقب أسود'],
  inner: ['地球の中身', 'Inside the Earth', '地球内部', '지구 속', 'El interior de la Tierra', 'L’intérieur de la Terre', 'Das Erdinnere', 'باطن الأرض'],
  core: ['星の中身', 'Inside a planet', '星球内部', '천체 내부', 'El interior del astro', 'L’intérieur de l’astre', 'Das Innere', 'باطن الكوكب'],
  sound: ['音', 'Sound', '声音', '소리', 'Sonido', 'Son', 'Ton', 'الصوت'],
  lens: ['拡大する', 'Magnify', '放大', '확대', 'Ampliar', 'Agrandir', 'Vergrößern', 'تكبير'],
  sky: ['太陽系', 'Solar system', '太阳系', '태양계', 'Sistema solar', 'Système solaire', 'Sonnensystem', 'النظام الشمسي'],
  day: ['1日の長さ', 'Length of a day', '一天的长度', '하루의 길이', 'Duración del día', 'Durée du jour', 'Länge eines Tages', 'طول اليوم'],
  year: ['1年の長さ', 'Length of a year', '一年的长度', '1년의 길이', 'Duración del año', 'Durée de l’année', 'Länge eines Jahres', 'طول السنة'],
  light: ['太陽の光が届くまで', 'Sunlight takes', '阳光到达需要', '햇빛이 닿기까지', 'La luz del Sol tarda', 'La lumière du Soleil met', 'Das Sonnenlicht braucht', 'يستغرق ضوء الشمس'],
  close: ['閉じる', 'Close', '关闭', '닫기', 'Cerrar', 'Fermer', 'Schließen', 'إغلاق'],
};
export const text = (key, lang) => pick(T[key], lang);

// cities: latitude, longitude, time zone, names in the order of LANGS, and a Japanese reading where the name is in kanji
export const CITIES = [
  ['tokyo', 35.7, 139.7, 'Asia/Tokyo', ['東京', 'Tokyo', '东京', '도쿄', 'Tokio', 'Tokyo', 'Tokio', 'طوكيو'], 'とうきょう'],
  ['seoul', 37.6, 127, 'Asia/Seoul', ['ソウル', 'Seoul', '首尔', '서울', 'Seúl', 'Séoul', 'Seoul', 'سول']],
  ['shanghai', 31.2, 121.5, 'Asia/Shanghai', ['上海', 'Shanghai', '上海', '상하이', 'Shanghái', 'Shanghai', 'Shanghai', 'شنغهاي'], 'しゃんはい'],
  ['singapore', 1.3, 103.8, 'Asia/Singapore', ['シンガポール', 'Singapore', '新加坡', '싱가포르', 'Singapur', 'Singapour', 'Singapur', 'سنغافورة']],
  ['sydney', -33.9, 151.2, 'Australia/Sydney', ['シドニー', 'Sydney', '悉尼', '시드니', 'Sídney', 'Sydney', 'Sydney', 'سيدني']],
  ['delhi', 28.6, 77.2, 'Asia/Kolkata', ['デリー', 'Delhi', '德里', '델리', 'Delhi', 'Delhi', 'Delhi', 'دلهي']],
  ['dubai', 25.2, 55.3, 'Asia/Dubai', ['ドバイ', 'Dubai', '迪拜', '두바이', 'Dubái', 'Dubaï', 'Dubai', 'دبي']],
  ['nairobi', -1.3, 36.8, 'Africa/Nairobi', ['ナイロビ', 'Nairobi', '内罗毕', '나이로비', 'Nairobi', 'Nairobi', 'Nairobi', 'نيروبي']],
  ['cairo', 30, 31.2, 'Africa/Cairo', ['カイロ', 'Cairo', '开罗', '카이로', 'El Cairo', 'Le Caire', 'Kairo', 'القاهرة']],
  ['paris', 48.9, 2.35, 'Europe/Paris', ['パリ', 'Paris', '巴黎', '파리', 'París', 'Paris', 'Paris', 'باريس']],
  ['london', 51.5, -0.1, 'Europe/London', ['ロンドン', 'London', '伦敦', '런던', 'Londres', 'Londres', 'London', 'لندن']],
  ['saopaulo', -23.6, -46.6, 'America/Sao_Paulo', ['サンパウロ', 'São Paulo', '圣保罗', '상파울루', 'São Paulo', 'São Paulo', 'São Paulo', 'ساو باولو']],
  ['newyork', 40.7, -74, 'America/New_York', ['ニューヨーク', 'New York', '纽约', '뉴욕', 'Nueva York', 'New York', 'New York', 'نيويورك']],
  ['losangeles', 34, -118.2, 'America/Los_Angeles', ['ロサンゼルス', 'Los Angeles', '洛杉矶', '로스앤젤레스', 'Los Ángeles', 'Los Angeles', 'Los Angeles', 'لوس أنجلوس']],
].map(([id, lat, lon, tz, names, kana]) => ({ id, lat, lon, tz, names, kana }));
export const cityName = (c, lang) => pick(c.names, lang);

// search ignores accents, case and hiragana/katakana, and matches the name in any language
export const norm = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const matches = (c, q) => [...c.names, c.kana || ''].some((n) => norm(n).includes(q));
