const keys='stage atk crit hp xp level max shards up entering safe pvp live camera close previous next sort preview green blue red second'.split(' ');
const rows={
 en:'Stage|ATK|CRIT|HP|XP|Lv.|MAX|Shards|Level up|Entering|Safe zone|PvP zone|Live|Reset camera|Close|Previous champion|Next champion|Sort by attack|3D preview|Green key|Blue key|Red key|s',
 it:'Fase|ATT|CRIT|PV|PE|Liv.|MAX|Frammenti|Livello raggiunto|Ingresso in zona|Zona sicura|Zona PvP|Online|Ripristina visuale|Chiudi|Campione precedente|Campione successivo|Ordina per attacco|Anteprima 3D|Chiave verde|Chiave blu|Chiave rossa|s',
 es:'Etapa|ATQ|CRÍT|PV|EXP|Nv.|MÁX|Fragmentos|Subida de nivel|Entrando en|Zona segura|Zona JcJ|En línea|Restablecer cámara|Cerrar|Campeón anterior|Siguiente campeón|Ordenar por ataque|Vista 3D|Llave verde|Llave azul|Llave roja|s',
 de:'Stufe|ANG|KRIT|LP|EP|St.|MAX|Splitter|Stufenaufstieg|Betreten|Sichere Zone|PvP-Zone|Online|Kamera zurücksetzen|Schließen|Voriger Held|Nächster Held|Nach Angriff sortieren|3D-Vorschau|Grüner Schlüssel|Blauer Schlüssel|Roter Schlüssel|s',
 ja:'段階|攻撃|会心|HP|経験値|Lv.|最大|かけら|レベルアップ|エリア進入|安全地帯|対人戦エリア|オンライン|カメラを戻す|閉じる|前の英雄|次の英雄|攻撃力順|3Dプレビュー|緑の鍵|青の鍵|赤の鍵|秒',
 ko:'단계|공격|치명|체력|경험치|레벨|최대|조각|레벨 업|지역 진입|안전 지역|대전 지역|온라인|카메라 초기화|닫기|이전 영웅|다음 영웅|공격력순|3D 미리보기|녹색 열쇠|파란 열쇠|빨간 열쇠|초',
 zh:'阶段|攻击|暴击|生命|经验|等级|满级|碎片|等级提升|进入区域|安全区|对战区|在线|重置视角|关闭|上一位英雄|下一位英雄|按攻击力排序|3D 预览|绿色钥匙|蓝色钥匙|红色钥匙|秒'
};
const gods={
 zeus:['Zeus','Zeus','Zeus','Zeus','ゼウス','제우스','宙斯'],
 poseidon:['Poseidon','Poseidone','Poseidón','Poseidon','ポセイドン','포세이돈','波塞冬'],
 hades:['Hades','Ade','Hades','Hades','ハデス','하데스','哈迪斯'],
 athena:['Athena','Atena','Atenea','Athene','アテナ','아테나','雅典娜'],
 ares:['Ares','Ares','Ares','Ares','アレス','아레스','阿瑞斯'],
 apollo:['Apollo','Apollo','Apolo','Apollon','アポロン','아폴론','阿波罗']
};
export function adventureLanguage(code){
 const lang=Object.hasOwn(rows,code)?code:'en',index=Object.keys(rows).indexOf(lang);
 const values=rows[lang].split('|');
 const t=Object.fromEntries(keys.map((key,i)=>[key,values[i]]));
 t.hero=id=>gods[id]?.[index]||id.charAt(0).toUpperCase()+id.slice(1);
 t.decimal=(n,d=1)=>n.toFixed(d).replace('.', ['it','es','de'].includes(lang)?',':'.');
 return t;
}
